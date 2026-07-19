import asyncio
import json
import logging
import uuid

from fastapi import WebSocket

logger = logging.getLogger(__name__)

# Redis pub/sub channel names — ต้องตรงกันทุก instance ที่รันคู่กัน
_CONTROL_CENTER_CHANNEL = "driveguard:control-center"
_DRIVER_CHANNEL_PREFIX = "driveguard:driver:"
# presence key เก็บ instance ที่คนขับคนนั้นต่ออยู่ (Redis SET ของ instance_id) — ใช้เช็ค
# online ข้าม process ได้ ไม่ใช่แค่ local memory ของ instance ปัจจุบัน
_DRIVER_PRESENCE_KEY = "driveguard:driver-presence:"
_PRESENCE_TTL_SECONDS = 30  # heartbeat refresh ทุก 10 วิ กัน key ค้างถ้า process ตายกะทันหัน


class ControlCenterManager:
    """
    เก็บ connection ของ control-center clients ที่ subscribe อยู่ **ใน process นี้**
    เพื่อ broadcast event ใหม่แบบ real-time (แทนการ REST polling/refresh) — REQ-4.2

    ถ้าตั้ง REDIS_URL ไว้ จะ publish ไปยัง Redis ด้วย เพื่อให้ instance/worker อื่นที่มี
    client subscribe อยู่ก็ broadcast ต่อได้เช่นกัน (multi-worker/multi-instance scaling)
    ถ้าไม่ได้ตั้ง Redis จะทำงานแบบ local-only เหมือนเดิม (ใช้ได้กับ 1 worker/instance)
    """

    def __init__(self, redis_client=None) -> None:
        self._connections: set[WebSocket] = set()
        self._redis = redis_client
        self._pubsub_task: asyncio.Task | None = None

    async def start(self) -> None:
        """เริ่ม background listener รับ broadcast จาก instance อื่นผ่าน Redis (ถ้าตั้งค่าไว้)"""
        if self._redis is None:
            return
        self._pubsub_task = asyncio.create_task(self._listen())

    async def stop(self) -> None:
        if self._pubsub_task is not None:
            self._pubsub_task.cancel()

    async def _listen(self) -> None:
        pubsub = self._redis.pubsub()
        await pubsub.subscribe(_CONTROL_CENTER_CHANNEL)
        try:
            async for message in pubsub.listen():
                if message["type"] != "message":
                    continue
                try:
                    payload = json.loads(message["data"])
                except (json.JSONDecodeError, TypeError):
                    continue
                await self._broadcast_local(payload)
        except asyncio.CancelledError:
            pass
        finally:
            await pubsub.unsubscribe(_CONTROL_CENTER_CHANNEL)

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.add(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        self._connections.discard(websocket)

    async def broadcast(self, payload: dict) -> None:
        """ส่ง payload ไปยังทุก client ที่ subscribe อยู่ทั้งระบบ (ทุก instance ถ้ามี Redis)"""
        await self._broadcast_local(payload)
        if self._redis is not None:
            try:
                await self._redis.publish(_CONTROL_CENTER_CHANNEL, json.dumps(payload, default=str))
            except Exception:
                logger.exception("Redis publish failed for control-center broadcast")

    async def _broadcast_local(self, payload: dict) -> None:
        """ส่งไปยัง connection ที่ต่ออยู่ใน process นี้เท่านั้น — connection ที่ส่งไม่สำเร็จ
        (เช่น หลุดไปแล้วแต่ยังไม่ถูก disconnect) จะถูกตัดออกจาก set ทันที"""
        if not self._connections:
            return
        message = json.dumps(payload, default=str)
        dead: list[WebSocket] = []
        # iterate บน snapshot (list) ไม่ใช่ set ตัวจริง — เพราะ await send_text() yield control
        # ได้ ทำให้ connect()/disconnect() ของ handshake อื่นแทรกมาแก้ set ระหว่างวน loop
        # ("Set changed size during iteration") ซึ่งจะทำให้ broadcast ทั้งชุดล้ม
        for connection in list(self._connections):
            try:
                await connection.send_text(message)
            except Exception:
                dead.append(connection)
        for connection in dead:
            self._connections.discard(connection)


class DriverConnectionManager:
    """
    เก็บ connection ของ driver-client ที่ login อยู่ **ใน process นี้** keyed ด้วย driver_id
    เพื่อให้ operator ส่งข้อความ/เสียงเตือนกลับไปยังคนขับที่ระบุได้ (REQ-3.3)
    รองรับคนขับคนเดียวกัน login ได้หลาย tab/device พร้อมกัน

    ถ้าตั้ง Redis ไว้: ใช้ presence set เช็คว่าคนขับ online อยู่ที่ instance ไหนบ้าง (ข้าม
    process ได้) และ publish ข้อความผ่าน channel เฉพาะคนขับคนนั้น ให้ instance ที่ถือ
    connection จริงเป็นคนส่งต่อ — แก้ปัญหา "driver ต่อ worker A แต่ operator ส่งข้อความ
    จาก request ที่ตกที่ worker B" ซึ่งจะรายงาน delivered=False ผิดพลาดถ้าไม่มี Redis
    """

    def __init__(self, redis_client=None) -> None:
        self._connections: dict[str, set[WebSocket]] = {}
        self._redis = redis_client
        self._instance_id = uuid.uuid4().hex
        self._pubsub_task: asyncio.Task | None = None
        self._heartbeat_task: asyncio.Task | None = None

    async def start(self) -> None:
        if self._redis is None:
            return
        self._pubsub_task = asyncio.create_task(self._listen())
        self._heartbeat_task = asyncio.create_task(self._heartbeat_loop())

    async def stop(self) -> None:
        for task in (self._pubsub_task, self._heartbeat_task):
            if task is not None:
                task.cancel()

    async def _heartbeat_loop(self) -> None:
        """ต่ออายุ presence key ของคนขับที่ยังต่อ WS อยู่กับ instance นี้ทุก 10 วิ กัน TTL หมด
        ระหว่างที่ connection ยังใช้งานได้จริง (ถ้า process ตายกะทันหัน key จะหมดอายุเองใน
        30 วิ ไม่ต้องมี cleanup พิเศษ)"""
        try:
            while True:
                await asyncio.sleep(10)
                for driver_id in list(self._connections.keys()):
                    try:
                        await self._redis.sadd(f"{_DRIVER_PRESENCE_KEY}{driver_id}", self._instance_id)
                        await self._redis.expire(f"{_DRIVER_PRESENCE_KEY}{driver_id}", _PRESENCE_TTL_SECONDS)
                    except Exception:
                        logger.exception("Redis presence heartbeat failed for driver %s", driver_id)
        except asyncio.CancelledError:
            pass

    async def _listen(self) -> None:
        pubsub = self._redis.pubsub()
        await pubsub.psubscribe(f"{_DRIVER_CHANNEL_PREFIX}*")
        try:
            async for message in pubsub.listen():
                if message["type"] != "pmessage":
                    continue
                channel = message["channel"]
                if isinstance(channel, bytes):
                    channel = channel.decode()
                driver_id = channel.removeprefix(_DRIVER_CHANNEL_PREFIX)
                try:
                    payload = json.loads(message["data"])
                except (json.JSONDecodeError, TypeError):
                    continue
                await self._send_local(driver_id, payload)
        except asyncio.CancelledError:
            pass
        finally:
            await pubsub.punsubscribe(f"{_DRIVER_CHANNEL_PREFIX}*")

    async def connect(self, driver_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.setdefault(driver_id, set()).add(websocket)
        if self._redis is not None:
            try:
                await self._redis.sadd(f"{_DRIVER_PRESENCE_KEY}{driver_id}", self._instance_id)
                await self._redis.expire(f"{_DRIVER_PRESENCE_KEY}{driver_id}", _PRESENCE_TTL_SECONDS)
            except Exception:
                logger.exception("Redis presence registration failed for driver %s", driver_id)

    def disconnect(self, driver_id: str, websocket: WebSocket) -> None:
        sockets = self._connections.get(driver_id)
        if not sockets:
            return
        sockets.discard(websocket)
        if not sockets:
            self._connections.pop(driver_id, None)
            if self._redis is not None:
                asyncio.create_task(self._remove_presence(driver_id))

    async def _remove_presence(self, driver_id: str) -> None:
        try:
            await self._redis.srem(f"{_DRIVER_PRESENCE_KEY}{driver_id}", self._instance_id)
        except Exception:
            logger.exception("Redis presence removal failed for driver %s", driver_id)

    def is_online(self, driver_id: str) -> bool:
        """เช็ค online เฉพาะใน process นี้ — ถ้าต้องเช็คข้าม instance ใช้ is_online_anywhere()"""
        return bool(self._connections.get(driver_id))

    async def is_online_anywhere(self, driver_id: str) -> bool:
        """เช็คว่าคนขับ online อยู่ที่ instance ไหนก็ได้ในระบบ (ต้องมี Redis) — ถ้าไม่มี Redis
        fallback เป็นเช็ค local เท่านั้น (เหมือนพฤติกรรมเดิมก่อนมี Redis)"""
        if self._redis is None:
            return self.is_online(driver_id)
        try:
            count = await self._redis.scard(f"{_DRIVER_PRESENCE_KEY}{driver_id}")
            return count > 0
        except Exception:
            logger.exception("Redis presence check failed for driver %s", driver_id)
            return self.is_online(driver_id)

    async def send_to_driver(self, driver_id: str, payload: dict) -> bool:
        """ส่ง payload ไปยังคนขับคนนั้นไม่ว่าจะต่อ WS อยู่ที่ instance ไหน (ถ้ามี Redis)
        คืน True ถ้าส่งสำเร็จอย่างน้อย 1 connection ที่ใดก็ได้ในระบบ"""
        sent_local = await self._send_local(driver_id, payload)
        if self._redis is None:
            return sent_local

        # publish ให้ instance อื่น (ถ้ามี) ส่งต่อให้ connection ที่ตัวเองถืออยู่ด้วย
        try:
            await self._redis.publish(f"{_DRIVER_CHANNEL_PREFIX}{driver_id}", json.dumps(payload, default=str))
        except Exception:
            logger.exception("Redis publish failed for driver %s", driver_id)

        if sent_local:
            return True
        # ไม่มี connection local แต่คนขับอาจ online อยู่ที่ instance อื่น — เช็ค presence
        # ก่อนสรุปว่า delivered=False (กัน false negative ตอน operator เห็นว่า "ส่งไม่สำเร็จ"
        # ทั้งที่คนขับ online จริงแค่ต่ออยู่คนละ worker)
        return await self.is_online_anywhere(driver_id)

    async def _send_local(self, driver_id: str, payload: dict) -> bool:
        sockets = self._connections.get(driver_id)
        if not sockets:
            return False
        message = json.dumps(payload, default=str)
        dead: list[WebSocket] = []
        sent = False
        # iterate บน snapshot กัน "Set changed size during iteration" ระหว่าง await
        # (คนขับคนเดิมเปิด/ปิด tab ระหว่างส่งข้อความ) เหมือนกับ ControlCenterManager
        for connection in list(sockets):
            try:
                await connection.send_text(message)
                sent = True
            except Exception:
                dead.append(connection)
        for connection in dead:
            sockets.discard(connection)
        if not sockets:
            self._connections.pop(driver_id, None)
        return sent


def _create_redis_client():
    """สร้าง Redis client ถ้าตั้ง REDIS_URL ไว้ ไม่งั้นคืน None (ระบบทำงานแบบ local-only ต่อไป)"""
    from app.core.config import settings

    if not settings.redis_url:
        return None
    import redis.asyncio as redis

    return redis.from_url(settings.redis_url, decode_responses=True)


_redis_client = _create_redis_client()
control_center_manager = ControlCenterManager(_redis_client)
driver_connection_manager = DriverConnectionManager(_redis_client)
