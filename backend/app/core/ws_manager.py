import json

from fastapi import WebSocket


class ControlCenterManager:
    """
    เก็บ connection ของ control-center clients ที่ subscribe อยู่ทั้งหมด
    เพื่อ broadcast event ใหม่แบบ real-time (แทนการ REST polling/refresh) — REQ-4.2
    """

    def __init__(self) -> None:
        self._connections: set[WebSocket] = set()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.add(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        self._connections.discard(websocket)

    async def broadcast(self, payload: dict) -> None:
        """ส่ง payload ไปยังทุก client ที่ยัง connect อยู่ — connection ที่ส่งไม่สำเร็จ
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


control_center_manager = ControlCenterManager()


class DriverConnectionManager:
    """
    เก็บ connection ของ driver-client ที่ login อยู่ keyed ด้วย driver_id
    เพื่อให้ operator ส่งข้อความ/เสียงเตือนกลับไปยังคนขับที่ระบุได้ (REQ-3.3)
    รองรับคนขับคนเดียวกัน login ได้หลาย tab/device พร้อมกัน
    """

    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = {}

    async def connect(self, driver_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.setdefault(driver_id, set()).add(websocket)

    def disconnect(self, driver_id: str, websocket: WebSocket) -> None:
        sockets = self._connections.get(driver_id)
        if not sockets:
            return
        sockets.discard(websocket)
        if not sockets:
            self._connections.pop(driver_id, None)

    def is_online(self, driver_id: str) -> bool:
        return bool(self._connections.get(driver_id))

    async def send_to_driver(self, driver_id: str, payload: dict) -> bool:
        """ส่ง payload ไปยังทุก connection ของคนขับคนนั้น คืน True ถ้าส่งสำเร็จอย่างน้อย 1 connection"""
        sockets = self._connections.get(driver_id)
        if not sockets:
            return False
        message = json.dumps(payload, default=str)
        dead: list[WebSocket] = []
        sent = False
        # iterate บน snapshot กัน "Set changed size during iteration" ระหว่าง await
        # (คนขับคนเดิมเปิด/ปิด tab ระหว่างส่งข้อความ) เหมือนกับ broadcast() ด้านบน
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


driver_connection_manager = DriverConnectionManager()
