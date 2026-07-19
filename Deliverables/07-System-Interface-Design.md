# System Interface Design - DriveGuard

**เวอร์ชัน:** 1.0
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [README.md](../README.md), [06-Database-Design.md](./06-Database-Design.md), [SRS.md](../_Documents/SRS.md), [requirement.md](../_Documents/requirement.md)

เอกสารนี้อธิบายจุดเชื่อมต่อ (interface) ทั้งหมดของระบบ DriveGuard: REST API ระหว่าง frontend (`driver-client`, `control-center`) กับ `backend`, ช่องทาง WebSocket สำหรับข้อมูล real-time, และ external interface ฝั่งเบราว์เซอร์ (กล้อง, โมเดล ML ที่ self-host) เนื้อหาทั้งหมดอ้างอิงตรงจากโค้ดจริงใน `backend/app/api/*.py`, `backend/app/schemas/*.py` และ `*/src/lib/*.ts` — ถ้าเอกสารนี้ขัดกับโค้ด ให้ยึดโค้ดเป็นหลักเสมอ

### ประวัติการแก้ไข (Revision History)

| เวอร์ชัน | วันที่ | รายละเอียดการเปลี่ยนแปลง |
|---|---|---|
| 1.0 | 19 ก.ค. 2569 | ฉบับแรก สร้างจากการอ่านโค้ด API routes, Pydantic schemas, และ WebSocket hook ฝั่ง frontend ทั้งหมด |

---

## 1. ภาพรวมสถาปัตยกรรมการเชื่อมต่อ

ระบบมี 3 ส่วน สื่อสารกันผ่าน 2 ประเภท interface หลัก:

```
┌───────────────────┐                                    ┌──────────────────┐
│  driver-client    │──── REST (JSON, Bearer JWT) ──────▶│                  │
│  (Next.js 16)     │◀─── WS /api/ws/driver ─────────────│     backend      │
│                   │                                    │    (FastAPI)     │
│  - getUserMedia   │──── REST multipart (upload) ──────▶│                  │
│  - mediapipe WASM │                                    │  PostgreSQL      │
│  - face-api.js    │                                    │  + pgvector      │
└───────────────────┘                                    └──────────────────┘
┌───────────────────┐                                            ▲
│  control-center   │──── REST (JSON, Bearer JWT) ───────────────┤
│  (Next.js 16)     │◀─── WS /api/ws/control-center ─────────────┤
│                   │──── REST (binary: CSV/PDF download) ───────┘
└───────────────────┘
```

- **REST API** (หมวด 2): CRUD ข้อมูล, auth, ทริป, event, รายงาน, rule model — ใช้ JSON เป็นหลัก ยกเว้นบางจุดที่ระบุไว้ในหมวด 4
- **WebSocket** (หมวด 3): ส่งข้อมูล real-time สองทิศทางแยกกันตาม role — event ใหม่เข้า control-center, ข้อความจาก operator เข้าหาคนขับ
- **External interface ฝั่งเบราว์เซอร์** (หมวด 4): กล้อง (`getUserMedia`) และไฟล์โมเดล ML ที่ self-host ภายใต้ `/public/`

Base URL ของ backend กำหนดผ่าน `NEXT_PUBLIC_API_URL` (ทั้งสอง frontend) ค่า default ใน dev คือ `http://localhost:8000` ทุก REST endpoint อยู่ใต้ prefix `/api`

---

## 2. REST API Interface

### 2.1 หลักการ Auth ร่วม

ทุก endpoint (ยกเว้น `GET /api/health` และ `POST /api/auth/login`) ต้องแนบ header `Authorization: Bearer <JWT>` ตรวจผ่าน dependency `require_auth` (`backend/app/core/deps.py`) โดยมี 3 ระดับสิทธิ์:

| Dependency | เงื่อนไข | ใช้กับ | HTTP เมื่อไม่ผ่าน |
|---|---|---|---|
| `require_auth` | มี JWT ที่ยังไม่หมดอายุ (role ใดก็ได้) | endpoint ที่ล็อกอินแล้วเรียกได้ทุกคน | `401` ไม่มี/หมดอายุ token |
| `require_operator` | role เป็น `admin` หรือ `operator` | endpoint จัดการ/ดูข้อมูลคนขับคนอื่น, ส่งข้อความ, รายงาน | `403` ถ้า role ไม่ตรง |
| `require_admin` | role เป็น `admin` เท่านั้น | สร้าง/ลบคนขับ, ลงทะเบียนใบหน้า, อัปโหลด/toggle rule model | `403` ถ้า role ไม่ตรง |

Payload ของ JWT มีอย่างน้อย `sub` (user id), `role` (`admin` / `operator` / `driver`) และ `driver_id` (เฉพาะบัญชี role `driver`) — ใช้ตรวจ ownership เพิ่มเติมในหลาย endpoint (ดูคอลัมน์ "กฎ ownership เพิ่มเติม" ด้านล่าง)

### 2.2 ตาราง Endpoint แบบละเอียด

> Base path: `/api` — field name ในคอลัมน์ Request/Response อ้างอิงตรงจาก Pydantic schema ใน `backend/app/schemas/`

| # | Method & Path | คำอธิบาย | Auth | Request Body | Response Body | Status/Error |
|---|---|---|---|---|---|---|
| 1 | `GET /health` | ตรวจสถานะเชื่อมต่อฐานข้อมูล | ไม่ต้อง | – | `{"status": "ok"}` (หรือ error) | 200 |
| 2 | `POST /auth/login` | เข้าสู่ระบบ | ไม่ต้อง | `LoginRequest`: `email`, `password` | `LoginResponse`: `access_token`, `token_type="bearer"`, `role`, `email`, `driver_id: str\|null`, `driver_name: str\|null` | 200; **401** `"อีเมลหรือรหัสผ่านไม่ถูกต้อง"` (ข้อความเดียวกันไม่ว่าอีเมลผิดหรือรหัสผิด กันการ enumerate อีเมล) |
| 3 | `GET /drivers` | รายชื่อคนขับทั้งหมด | `require_operator` | – | `list[DriverOut]`: `id`, `name`, `license_no`, `consent_given_at`, `email`, `has_face_embedding` | 200 |
| 4 | `POST /drivers` | สร้างคนขับใหม่ + บัญชี login | `require_admin` | `DriverCreate`: `name`, `license_no`, `consent: bool`, `email`, `password` (min 6) | `DriverOut` | **201**; `400` ถ้าอีเมลซ้ำหรือข้อมูลไม่ผ่าน validation (`DriverError`) |
| 5 | `GET /drivers/{driver_id}` | ข้อมูลคนขับรายคน | `require_auth` | – | `DriverOut` | 200; **403** ถ้า driver พยายามดูของคนอื่น (`"ดูข้อมูลได้เฉพาะบัญชีของตัวเองเท่านั้น"`); **404** `"ไม่พบคนขับ"` |
| 6 | `DELETE /drivers/{driver_id}` | ลบคนขับ (cascade ลบบัญชี login) | `require_admin` | – | – | **204**; `404` `"ไม่พบคนขับ"` |
| 7 | `POST /drivers/{driver_id}/account` | ผูกบัญชี login ย้อนหลังให้คนขับที่ยังไม่มี | `require_admin` | `DriverAccountCreate`: `email`, `password` | `DriverOut` | **201**; `400` (`DriverError`) |
| 8 | `POST /drivers/{driver_id}/reset-password` | รีเซ็ตรหัสผ่านคนขับ | `require_admin` | `DriverPasswordReset`: `new_password` (min 6) | `DriverOut` | 200; `400` (`DriverError`) |
| 9 | `POST /drivers/{driver_id}/face` | ลงทะเบียน/แทนที่ face embedding | `require_admin` | `FaceEmbeddingCreate`: `embedding: float[128]` (ต้องยาวเท่ากับ `FACE_EMBEDDING_DIM` = 128 พอดี) | `{"ok": true}` | **201**; `400` (`FaceEmbeddingError`) |
| 10 | `DELETE /drivers/{driver_id}/face` | ลบข้อมูลใบหน้าของคนขับ | `require_admin` | – | – | **204**; `404` `"ไม่พบข้อมูลใบหน้าของคนขับรายนี้"` |
| 11 | `POST /drivers/{driver_id}/face/verify` | เทียบ descriptor ก่อนเริ่มทริป | `require_auth` (driver เจ้าของบัญชีเท่านั้น) | `FaceVerifyRequest`: `embedding: float[128]` | `FaceVerifyResult`: `matched: bool`, `distance: float\|null` | 200; **403** ถ้า driver พยายามยืนยันแทนคนอื่น (`"ยืนยันใบหน้าได้เฉพาะบัญชีของตัวเองเท่านั้น"`) |
| 12 | `POST /trips/start` | เริ่มทริปใหม่ (หรือ resume ทริปที่ยังไม่จบ) | `require_auth` | `TripStart`: `driver_id: uuid\|null` (จำเป็นเฉพาะกรณี admin/operator เริ่มแทน; caller เป็น driver เอง backend ใช้ `driver_id` จาก JWT เสมอ ไม่สนใจค่าที่ส่งมาใน body) | `TripOut`: `id`, `driver_id`, `started_at`, `ended_at` | **201**; `400` ถ้าเป็น admin/operator แต่ไม่ส่ง `driver_id` มา, หรือ `TripError` อื่น |
| 13 | `POST /trips/{trip_id}/end` | จบทริป | `require_auth` | – | `TripOut` | 200; `400` (`TripError`) |
| 14 | `POST /events` | บันทึกเหตุการณ์ความง่วง + broadcast ผ่าน WS ทันที | `require_auth` | `EventCreate`: `trip_id`, `severity` (`watch`/`warn`/`critical`), `ear_value: float\|null`, `mar_value: float\|null`, `head_pose_value: float\|null` | `EventOut`: `id`, `trip_id`, `severity`, `ear_value`, `mar_value`, `head_pose_value`, `created_at` | **201**; **403** ถ้า driver ไม่ได้ผูกกับคนขับ (`"บัญชีนี้ไม่ได้ผูกกับคนขับรายใด"`) หรือไม่ใช่เจ้าของทริป (ข้อความมีคำว่า `"ไม่มีสิทธิ์"` — กัน IDOR); `400` สำหรับ `EventError` อื่น |
| 15 | `GET /events` | ค้นหาเหตุการณ์ | `require_operator` | query: `driver_id?`, `trip_id?`, `severity?`, `date_from?`, `date_to?` | `list[EventOut]` | 200 |
| 16 | `POST /drivers/{driver_id}/message` | Operator ส่งข้อความ/ระดับความสำคัญถึงคนขับ | `require_operator` | `MessageCreate`: `text` (1–500 ตัวอักษร), `severity` (`info`/`warn`/`critical`, default `info`) | `MessageSendResult`: `delivered: bool` | 200; `404` `"ไม่พบคนขับ"` — **ไม่ error** ถ้าคนขับ offline แค่ตอบ `delivered: false` |
| 17 | `GET /reports/drivers/summary` | สรุปสถิติรายคนขับ | `require_operator` | query (optional): `date_from?`, `date_to?` (datetime — กรอง `Trip.started_at`/`Event.created_at`; ไม่ระบุ = สรุปทั้งหมดตั้งแต่ต้น) | `list[DriverSummary]`: `driver_id`, `driver_name`, `trip_count`, `event_count`, `watch_count`, `warn_count`, `critical_count` | 200 |
| 17b | `GET /reports/drivers/{driver_id}/history` | สรุปสถิติรายวันย้อนหลังของคนขับรายคน (เติมทุกวันในช่วง แม้ไม่มีข้อมูลก็ใส่ 0 ไม่ให้ขาดช่วง) | `require_operator` | path: `driver_id`; query: `days: int = 14` (ต้อง `1 ≤ days ≤ 90`) | `DriverHistory`: `driver_id`, `driver_name`, `days: DailyDriverStat[]` โดยแต่ละ `DailyDriverStat` มี `date`, `trip_count`, `event_count`, `watch_count`, `warn_count`, `critical_count` | 200; `400` `"days ต้องอยู่ระหว่าง 1-90"`; `404` `"ไม่พบคนขับรายนี้"` |
| 18 | `GET /reports/drivers/summary.pdf` | Export รายงานสรุปเป็น PDF | `require_operator` | query (optional): `date_from?`, `date_to?` (เดียวกับ #17) | binary stream, `Content-Type: application/pdf`, `Content-Disposition: attachment; filename=driveguard-driver-summary.pdf` | 200 |
| 19 | `GET /reports/events.csv` | Export เหตุการณ์เป็น CSV | `require_operator` | query เดียวกับ #15 | text stream, `Content-Type: text/csv`, `Content-Disposition: attachment; filename=driveguard-events.csv` | 200 |
| 20 | `GET /rule-models` | รายชื่อ rule model ที่อัปโหลดไว้ | `require_auth` | – | `list[RuleModelOut]`: `id`, `name`, `is_active`, `created_at` | 200 |
| 21 | `POST /rule-models` | อัปโหลด rule model ใหม่ | `require_admin` | **multipart/form-data**: `name` (Form), `model_json` (File — `model.json` ของ TFJS), `weights` (File — `.bin` weight shard) | `RuleModelOut` | **201**; `400` (`RuleModelError`) |
| 22 | `POST /rule-models/{id}/activate` | เปิดใช้งานโมเดลนี้ (ปิดตัวอื่นอัตโนมัติ) | `require_admin` | – | `RuleModelOut` | 200; `404` (`RuleModelError`) |
| 23 | `POST /rule-models/{id}/deactivate` | ปิดใช้งานโมเดลนี้ | `require_admin` | – | `RuleModelOut` | 200; `404` (`RuleModelError`) |
| 24 | `DELETE /rule-models/{id}` | ลบโมเดล | `require_admin` | – | – | **204**; `404` `"ไม่พบโมเดล"` |
| 25 | `GET /rule-models/active/model.json` | ให้ driver-client ดึง `model.json` ของโมเดล active | `require_auth` | – | raw JSON ของ TFJS model topology, `Content-Type: application/json` | 200; **404** `"ไม่มีโมเดลที่เปิดใช้งานอยู่"` (สถานะปกติ ไม่ใช่ error ระบบ — ดูหมวด 4.2) |
| 26 | `GET /rule-models/active/weights.bin` | ให้ driver-client ดึงไฟล์ weights ของโมเดล active | `require_auth` | – | binary stream, `Content-Type: application/octet-stream` | 200; `404` เหมือน #25 |

**หมายเหตุเรื่อง error shape:** endpoint ที่ error ด้วย `HTTPException` ทั้งหมดตอบ body รูปแบบมาตรฐานของ FastAPI คือ `{"detail": "<ข้อความภาษาไทย>"}` — ไม่มี custom error envelope แยกต่างหาก

### 2.3 กฎ Ownership/IDOR ที่ฝังอยู่ใน REST layer (สรุปจากคอลัมน์ Error ด้านบน)

จุดที่ต้องระวังเป็นพิเศษเพราะเป็น endpoint ที่รับ `{id}` จาก path/body แล้วต้องตรวจว่า caller มีสิทธิ์เข้าถึง resource นั้นจริงหรือไม่ (ไม่ใช่แค่เช็ค role อย่างเดียว):

- `GET /drivers/{driver_id}` และ `POST /drivers/{driver_id}/face/verify` — ถ้า role เป็น `driver` ต้อง `driver_id` ใน JWT ตรงกับ path เท่านั้น
- `POST /trips/start` — ถ้า role เป็น `driver` บังคับใช้ `driver_id` จาก JWT เท่านั้น ไม่เชื่อค่าที่ส่งมาใน body (กันแกล้ง/บันทึกผิดคน)
- `POST /events` — ถ้า role เป็น `driver` ต้องเป็นเจ้าของ `trip_id` ที่ระบุมาเท่านั้น ละเมิด → 403 (โค้ดเช็คจาก substring `"ไม่มีสิทธิ์"` ใน `EventError`)
- `GET /events` — บล็อค role `driver` ทั้งหมด (ต้อง operator/admin) เพราะ query param `driver_id` เปิดให้ enumerate ข้อมูลคนขับคนอื่นได้ถ้าไม่บล็อค

---

## 3. WebSocket Interface

ระบบมี WebSocket endpoint 2 ช่องทาง แยกตาม role ผู้ subscribe ไม่มี endpoint รวม ทั้งสองช่องเป็น **แบบทางเดียวจาก server ไปหา client เท่านั้น** — client ไม่ส่งข้อความใดๆ กลับ (โค้ด backend เรียก `websocket.receive_text()` เพียงเพื่อตรวจจับการ disconnect ไม่ได้ประมวลผลข้อความที่รับ)

### 3.1 โพรโทคอลการเชื่อมต่อร่วม

- **Auth ผ่าน query parameter `?token=<JWT>`** ไม่ใช่ header — เพราะ WebSocket handshake ของเบราว์เซอร์ (`new WebSocket(url)`) กำหนด custom header เองไม่ได้ (`backend/app/api/events.py:88-91, 115-116`)
- Scheme แปลงจาก `http(s)` เป็น `ws(s)` โดย frontend เอง (`wsUrl()` ใน `useControlCenterSocket.ts` / `useDriverMessageSocket.ts`)
- **Close code ที่ backend ใช้งาน:**

  | Close Code | ความหมาย | เงื่อนไข |
  |---|---|---|
  | `4401` | Unauthorized | JWT decode ไม่ผ่าน (หมดอายุ/ผิดรูปแบบ) — จับ `PyJWTError` |
  | `4403` | Forbidden | JWT ถูกต้องแต่ role ไม่ตรงเงื่อนไขของ endpoint นั้น |

  (ใช้ custom close code ในช่วง 4000–4999 ตามสเปก WebSocket ที่เปิดให้ application กำหนดเองได้ ไม่ชนกับ code มาตรฐานของ WS)

- **Reconnect behavior ฝั่ง client** (เหมือนกันทั้งสอง hook: `useControlCenterSocket.ts`, `useDriverMessageSocket.ts`): เมื่อ `onclose` ยิง (และไม่ใช่การปิดที่ client เองสั่ง unmount) จะ reconnect แบบ **exponential backoff**: `delay = min(1000 × 2^retryCount, 15000)` มิลลิวินาที กล่าวคือ **1s → 2s → 4s → 8s → 15s (cap)** และ retry ต่อไปเรื่อยๆ ไม่มี max attempt (ต่างจาก `useRuleModel.ts` ที่จำกัด retry แค่ 3 ครั้งสำหรับการโหลดโมเดล) เมื่อเชื่อมต่อสำเร็จ (`onopen`) จะ reset `retryCount` กลับเป็น 0 ทันที สถานะที่ UI แสดงมี 4 ค่า: `"connecting" | "connected" | "reconnecting" | "disabled"` (`"disabled"` = ไม่มี token ใน local storage เลย ไม่พยายามเชื่อมต่อ)
- ข้อความที่ parse JSON ไม่สำเร็จจะถูก "กลืน" เงียบๆ (catch แล้วไม่ทำอะไร) ไม่ทำให้ connection หลุด

### 3.2 `/api/ws/control-center` — Event Broadcast Channel

**ผู้ subscribe:** control-center เท่านั้น (role `admin` หรือ `operator`)
**ทิศทาง:** server → client (broadcast ให้ทุก connection ที่ subscribe อยู่พร้อมกัน)
**Trigger:** ทุกครั้งที่มีการเรียก `POST /api/events` สำเร็จ (broadcast แบบ fire-and-forget ผ่าน `asyncio.create_task`, ไม่ await เพื่อไม่ให้ driver ที่ยิง event ต้องรอ control-center ตอบ)

**Auth เพิ่มเติมนอกเหนือจากหมวด 3.1:** ต้อง `payload["role"]` เป็น `"admin"` หรือ `"operator"` เท่านั้น ไม่ใช่ก็ปิดด้วย `4403`

**รูปแบบข้อความ (JSON, ตัวอย่างจริงจาก `events.py:56-67`):**

```json
{
  "type": "event",
  "event_id": "8f14e45f-ceea-4e13-8b7a-1f8b2e5d3a11",
  "trip_id": "3c9e1a2b-4d5f-4e6a-8b7c-9d0e1f2a3b4c",
  "driver_id": "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d",
  "driver_name": "สมชาย ใจดี",
  "severity": "critical",
  "ear_value": 0.14,
  "mar_value": 0.62,
  "head_pose_value": null,
  "created_at": "2026-07-19T09:15:32.481Z"
}
```

`driver_name` เป็น `null` ได้ถ้า record คนขับถูกลบไปแล้วแต่ event ยังอยู่ (ไม่ cascade ลบ event) `head_pose_value` เป็น `null` เสมอในสถานะปัจจุบันของโค้ด เพราะ ⚠️ **ฟีเจอร์ head pose detection (REQ-2.4/2.7) ยังไม่ implement** (ดู `_Documents/planning.md` และ `requirement.md § สถานะการพัฒนาจริงเทียบรายข้อ`) — field ถูกเผื่อไว้ใน schema แล้วแต่ยังไม่มีค่าจริงส่งมา

Latency ที่วัดได้จริงจาก driver ส่ง event ถึง control-center เห็นผล เฉลี่ย **~1063ms** (อ้างอิง README § การไหลของข้อมูลหลัก ข้อ 7) — ⚠️ ตัวเลขนี้มาจากการสังเกตระหว่างพัฒนา ไม่ใช่ผลจาก load test หรือ benchmark เป็นทางการ ไม่มีข้อมูลว่าค่านี้เปลี่ยนแปลงอย่างไรภายใต้ concurrent connections จำนวนมาก

### 3.3 `/api/ws/driver` — Operator Message Push Channel

**ผู้ subscribe:** driver-client เท่านั้น (role `driver`)
**ทิศทาง:** server → client เดียว (ไม่ broadcast — ส่งเจาะจงถึง driver ที่ระบุเท่านั้น ผ่าน `driver_connection_manager.send_to_driver(driver_id, ...)`)
**Trigger:** operator/admin เรียก `POST /api/drivers/{driver_id}/message`

**Auth เพิ่มเติมนอกเหนือจากหมวด 3.1:** ต้อง `payload["role"] == "driver"` **และ** มี `driver_id` claim ใน JWT ไม่งั้นปิดด้วย `4403` — connection ถูกผูกกับ `driver_id` จาก token เท่านั้น (กันคนขับปลอม subscribe แทนคนอื่น)

**รูปแบบข้อความ (JSON, ตัวอย่างจริงจาก `drivers.py:127-131`):**

```json
{
  "type": "message",
  "text": "กรุณาแวะพักที่จุดพักรถถัดไป",
  "severity": "warn"
}
```

`severity` เป็นค่าที่ operator เลือกตอนส่ง (`info` / `warn` / `critical`) ใช้กำหนดสไตล์การแสดงผล/เสียงเตือนฝั่ง driver-client

**พฤติกรรมเมื่อคนขับ offline:** `send_to_driver()` จะคืนค่า `false` ถ้าไม่มี WS connection ที่ยัง live อยู่สำหรับ `driver_id` นั้น (ไม่มี queue/retry ฝั่ง server) — REST response ของ `POST /api/drivers/{driver_id}/message` จะสะท้อนเป็น `{"delivered": false}` ให้ operator ทราบทันทีว่าข้อความไม่ถึง ⚠️ **ไม่มีกลไก store-and-forward** — ถ้าคนขับเปิด driver-client ขึ้นมาใหม่ภายหลัง จะไม่ได้รับข้อความที่พลาดไประหว่าง offline

### 3.4 ตารางสรุปเปรียบเทียบ 2 ช่องทาง

| หัวข้อ | `/api/ws/control-center` | `/api/ws/driver` |
|---|---|---|
| Subscriber role | admin, operator | driver (เจ้าของ token เท่านั้น) |
| รูปแบบการส่ง | broadcast (ทุก connection) | unicast (เจาะจง driver_id) |
| Trigger | `POST /api/events` | `POST /api/drivers/{id}/message` |
| Message `type` | `"event"` | `"message"` |
| Manager class | `control_center_manager` | `driver_connection_manager` |
| Fire-and-forget? | ใช่ (`asyncio.create_task`) | ไม่ (await เพื่อรู้ผล `delivered`) |

---

## 4. External Interface (ฝั่งเบราว์เซอร์)

interface กลุ่มนี้ไม่ใช่การเรียกไป backend โดยตรง แต่เป็นจุดเชื่อมต่อกับ Browser API และไฟล์โมเดล ML ที่ frontend ต้อง "เชื่อมต่อ" เพื่อให้ฟีเจอร์หลักทำงาน

### 4.1 Camera Interface — `navigator.mediaDevices.getUserMedia`

ใช้ **Browser MediaStream API มาตรฐาน** (ไม่ผ่าน library เสริม) เรียกใน 3 จุด:

| ไฟล์ | ใช้ทำอะไร | constraint ที่ขอ |
|---|---|---|
| `driver-client/src/lib/useFaceLandmarker.ts:73` | สตรีมภาพให้ mediapipe FaceLandmarker คำนวณ EAR/MAR ต่อเนื่องทุกเฟรมระหว่างขับ | `{ video: { width: 640, height: 480, facingMode: "user" }, audio: false }` |
| `driver-client/src/components/FaceVerifyScreen.tsx:35` | จับภาพนิ่งเพื่อสกัด face descriptor ตอนยืนยันตัวตนก่อนเริ่มทริป | เหมือนข้างต้น |
| `control-center/src/components/FaceCapture.tsx:31` | จับภาพนิ่งตอน admin ลงทะเบียนใบหน้าคนขับใหม่ | เหมือนข้างต้น |

ทั้งสามจุดใช้กล้อง **เฉพาะฝั่ง client เท่านั้น** — ไม่มีการอัปโหลดภาพ/วิดีโอดิบไป backend เลย (สอดคล้อง REQ-7.3 เรื่อง privacy) สิ่งที่ส่งไป backend มีแค่ตัวเลข descriptor/embedding ที่คำนวณเสร็จแล้วในเบราว์เซอร์ (ดู endpoint #9, #11 ในหมวด 2.2)

⚠️ **ไม่มีเอกสาร fallback UX ที่ทดสอบแล้ว** สำหรับกรณีผู้ใช้ปฏิเสธสิทธิ์กล้อง (`NotAllowedError`) หรือไม่มีกล้อง (`NotFoundError`) — โค้ดมี try/catch จับ error ทั่วไปได้ (`setStatus("error")`) แต่ไม่มี test case หรือ QA log ยืนยันพฤติกรรมเฉพาะเจาะจงต่อ error type เหล่านี้

### 4.2 Self-hosted ML Model Files

ระบบ **ไม่พึ่งพา CDN ภายนอก** สำหรับโมเดล ML ใดๆ — โหลดทั้งหมดจากไฟล์ static ที่ serve เองผ่าน Next.js `public/` เพื่อลด external dependency และควบคุม latency/privacy ได้เอง มี 3 กลุ่มโมเดล ผ่าน 2 กลไกที่ต่างกัน:

**ก) face-api.js models — โหลดตรงแบบ static ไฟล์ (ไม่ต้อง auth)**

path: `control-center/public/face-models/` และ `driver-client/public/face-models/` (มีสำเนาแยกกันทั้งสองแอป) ประกอบด้วย 3 โมเดลย่อย โหลดผ่าน `faceapi.nets.<model>.loadFromUri("/face-models")`:

| ไฟล์ | โมเดล |
|---|---|
| `tiny_face_detector_model-weights_manifest.json` + `.bin` | ตรวจจับตำแหน่งใบหน้า |
| `face_landmark_68_model-weights_manifest.json` + `.bin` | 68-point landmark |
| `face_recognition_model-weights_manifest.json` + `.bin` | สกัด descriptor 128 มิติ |

โมเดลกลุ่มนี้เป็น **static asset สาธารณะ** (ไม่มี auth เพราะเป็นแค่ไฟล์น้ำหนักโมเดล ไม่ใช่ข้อมูลส่วนบุคคล) เข้าถึงได้ตรงผ่าน URL path `/face-models/*` ของแต่ละแอป

**ข) mediapipe FaceLandmarker (WASM) — โหลดผ่าน FilesetResolver**

`driver-client/src/lib/useFaceLandmarker.ts:60-71` โหลด runtime WASM จาก `/wasm` และตัวโมเดล `.task` จาก `/models/face_landmarker.task` (ทั้งคู่ static, ไม่ auth) รันด้วย `delegate: "GPU"`, `runningMode: "VIDEO"`, `numFaces: 1` — ใช้คำนวณ EAR/MAR แบบ real-time (ไม่ใช่ face-api.js ตัวนี้เป็นคนละ pipeline กับ enrollment/verify)

**ค) TFJS Rule Model (Teachable Machine) — โหลดผ่าน custom IOHandler พร้อม JWT header**

ต่างจากสองกลุ่มบนตรงที่ไฟล์โมเดลนี้ **ไม่ใช่ static asset สาธารณะ** แต่ serve จาก backend endpoint #25/#26 (หมวด 2.2) ซึ่งต้อง auth เพราะเป็น IP/asset ที่ admin อัปโหลดเอง `tf.loadLayersModel(url)` แบบ string ปกติแนบ custom header ไม่ได้ จึงต้องเขียน **custom IOHandler** (`driver-client/src/lib/useRuleModel.ts:15-48`) ที่:

1. `fetch()` ทั้ง `GET /api/rule-models/active/model.json` และ `GET /api/rule-models/active/weights.bin` พร้อม header `Authorization: Bearer <token>` เอง
2. ประกอบ object `{ modelTopology, weightSpecs, weightData, format, generatedBy, convertedBy }` ตามสเปกที่ `tf.loadLayersModel` ต้องการ ส่งให้ TFJS ใช้สร้างโมเดลในหน่วยความจำ

พฤติกรรม error handling ที่ตั้งใจไว้ในโค้ด: ถ้า backend ตอบ `404` (ไม่มีโมเดล active — สถานะปกติ ไม่ใช่ความผิดพลาด) จะไม่ retry เลย ตกไปที่ `status: "error"` ทันทีและ fallback เหลือแค่ EAR/MAR อย่างเงียบๆ (ไม่ทำให้ทั้งแอป error) ส่วน error อื่น (เช่น เน็ตหลุดชั่วคราว) จะ retry สูงสุด 3 ครั้งด้วย delay `2000 × 2^attempt` มิลลิวินาที (2s → 4s → 8s) เนื่องจาก effect รันครั้งเดียวตอน mount จึงต้อง retry เองในนี้ ไม่ปล่อยให้ดับทั้ง session

**สรุปเปรียบเทียบ 3 กลไก:**

| กลุ่มโมเดล | ที่เก็บไฟล์ | Auth? | กลไกโหลด |
|---|---|---|---|
| face-api.js (enrollment/verify) | `public/face-models/` (static, ต่อแอป) | ไม่ต้อง | `faceapi.nets.*.loadFromUri()` |
| mediapipe FaceLandmarker | `public/models/`, `public/wasm/` (static) | ไม่ต้อง | `FilesetResolver` + `FaceLandmarker.createFromOptions()` |
| TFJS Rule Model (Teachable Machine) | backend DB (bytea) ผ่าน `/api/rule-models/active/*` | **ต้อง JWT** | custom `IOHandler` + `tf.loadLayersModel()` |

⚠️ ไม่มีการทดสอบ compatibility ข้าม browser อย่างเป็นระบบ (เช่น Safari/iOS สำหรับ WASM + GPU delegate) — มีแค่การใช้งานจริงระหว่างพัฒนาบน Chrome/Edge desktop ไม่มี test matrix หรือรายงานผลบน mobile browser

---

## 5. รูปแบบการแลกเปลี่ยนข้อมูล (Data Exchange Format)

| ประเภท | Content-Type | ใช้ที่ไหน |
|---|---|---|
| JSON | `application/json` | REST endpoint เกือบทั้งหมด (login, CRUD คนขับ, ทริป, event, message, rule model metadata) — ทั้ง request และ response |
| Multipart form-data | `multipart/form-data` | เฉพาะ `POST /api/rule-models` (endpoint #21) — ฟิลด์ `name` เป็น form field ธรรมดา, `model_json` และ `weights` เป็นไฟล์แนบ (`UploadFile`) |
| Binary stream (download) | `application/octet-stream` | `GET /api/rule-models/active/weights.bin` (endpoint #26) — ไฟล์ weight shard ของ TFJS |
| Binary stream (download) | `application/pdf` | `GET /api/reports/drivers/summary.pdf` (endpoint #18) — พร้อม `Content-Disposition: attachment` บังคับดาวน์โหลด |
| Text stream (download) | `text/csv` | `GET /api/reports/events.csv` (endpoint #19) — พร้อม `Content-Disposition: attachment` |
| Raw JSON (ไม่ผ่าน Pydantic model) | `application/json` | `GET /api/rule-models/active/model.json` (endpoint #25) — ส่ง TFJS model.json ตรงจาก DB โดยไม่แปลงรูป ให้ browser ฝั่ง client parse เอง |
| WebSocket text frame (JSON string) | – | ทั้งสองช่องทางในหมวด 3 — `JSON.stringify()` ฝั่ง server, `JSON.parse()` ฝั่ง client |

ทุก endpoint ที่ export ไฟล์ (#18, #19, #26) ใช้ FastAPI `StreamingResponse` ไม่ใช่โหลดทั้งไฟล์เข้า memory response object ตรงๆ — แต่ implementation ปัจจุบันส่งเป็น `iter([full_bytes])` คือ generator ที่มี chunk เดียว (ทั้งไฟล์) ไม่ได้ stream เป็นชิ้นเล็กจริง ⚠️ **ไม่มีข้อมูลว่าพฤติกรรมนี้ทนไฟล์ขนาดใหญ่ (เช่น CSV เหตุการณ์หลายแสนแถว หรือ weights.bin หลายสิบ MB) ได้แค่ไหน** เพราะยังไม่เคยมีการทดสอบ export กับข้อมูลขนาดใหญ่จริง (ไม่มี load test หรือ dataset ทดสอบขนาดใหญ่ในโปรเจกต์นี้)

---

## 6. ช่องว่างที่ยังไม่มีหลักฐานยืนยัน (สรุปรวม)

รายการต่อไปนี้รวบรวม ⚠️ ทั้งหมดที่กล่าวถึงในเอกสารนี้ ไว้ในที่เดียวเพื่อความชัดเจนตอน defend โปรเจกต์:

1. **`head_pose_value`** ใน `EventOut` และ WS broadcast event เป็น `null` เสมอในสถานะปัจจุบัน เพราะฟีเจอร์ head pose detection (REQ-2.4/2.7) ยังไม่ implement — schema เผื่อ field ไว้แล้วแต่ยังไม่มี producer ฝั่ง client ส่งค่าจริงมา
2. **Latency ~1063ms** ของ WS broadcast (`/api/ws/control-center`) เป็นค่าที่สังเกตระหว่างพัฒนา ไม่ใช่ผลจาก load test หรือ benchmark เป็นทางการ ไม่มีข้อมูลพฤติกรรมภายใต้ concurrent connection จำนวนมาก
3. **ไม่มีกลไก store-and-forward** สำหรับข้อความ operator→driver ผ่าน `/api/ws/driver` — ถ้าคนขับ offline ตอนส่ง ข้อความหายไปเลย ไม่มี queue ให้ดึงย้อนหลังตอนกลับมา online
4. **ไม่มีการทดสอบพฤติกรรมกล้อง** (`getUserMedia`) เมื่อผู้ใช้ปฏิเสธสิทธิ์หรือไม่มีอุปกรณ์ — มีแค่ error handling ทั่วไปในโค้ด ไม่มี QA log หรือ test case เฉพาะเจาะจง
5. **ไม่มีการทดสอบ cross-browser/cross-device** สำหรับ mediapipe WASM + GPU delegate (โดยเฉพาะ Safari/iOS) — ใช้งานจริงเฉพาะบน Chrome/Edge desktop ระหว่างพัฒนา
6. **การ stream ไฟล์ export/binary (CSV, PDF, weights.bin)** ใช้ `iter([full_bytes])` คือโหลดทั้งไฟล์เข้า memory ก่อนส่งเป็น chunk เดียว ไม่ใช่ true streaming — ไม่มีข้อมูลว่าทนไฟล์ขนาดใหญ่ได้แค่ไหนเพราะไม่เคยทดสอบกับข้อมูลปริมาณมาก

ดูสถานะการพัฒนาจริงเทียบ requirement แบบรายข้อเพิ่มเติมที่ [requirement.md § สถานะการพัฒนาจริงเทียบรายข้อ](../_Documents/requirement.md#สถานะการพัฒนาจริงเทียบรายข้อ) และ [planning.md](../_Documents/planning.md)
