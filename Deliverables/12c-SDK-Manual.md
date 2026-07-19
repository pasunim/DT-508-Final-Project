# SDK / API Integration Manual - DriveGuard

**เวอร์ชัน:** 1.0
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [README.md](../README.md), [requirement.md](../_Documents/requirement.md), [06-Database-Design.md](./06-Database-Design.md), [03-System-Architecture-Design.md](./03-System-Architecture-Design.md)

### ประวัติการแก้ไข (Revision History)

| เวอร์ชัน | วันที่ | รายละเอียดการเปลี่ยนแปลง |
|---|---|---|
| 1.0 | 19 ก.ค. 2569 | ฉบับแรก สร้างจากการอ่านโค้ดจริงใน `backend/app/api/*`, `driver-client/src/lib/*`, `control-center/src/lib/*` และ [README.md § API Endpoints สรุป](../README.md#api-endpoints-สรุป) |

---

## 0. ขอบเขตของเอกสารนี้ (Scope)

> **โปรเจกต์นี้ไม่มี SDK แพ็กเกจแยกต่างหาก** (ไม่มี `npm install driveguard-sdk` หรือ PyPI package ใดๆ) — ส่วนนี้อธิบายวิธีเรียกใช้ REST/WebSocket API ของ backend โดยตรง และรูปแบบ client wrapper ที่ใช้จริงใน `driver-client` และ `control-center` เป็น **ตัวอย่างอ้างอิง (reference implementation)** สำหรับนักพัฒนาที่ต้องการต่อยอดหรือเขียน client ใหม่ในภาษา/แพลตฟอร์มอื่น

กล่าวอีกนัยหนึ่ง: "SDK" ของ DriveGuard ในทางปฏิบัติคือไฟล์ 2 ไฟล์ —

- [`driver-client/src/lib/api.ts`](../driver-client/src/lib/api.ts) — client wrapper สำหรับฝั่งคนขับ
- [`control-center/src/lib/api.ts`](../control-center/src/lib/api.ts) — client wrapper สำหรับฝั่งศูนย์ควบคุม

ทั้งสองไฟล์เรียก REST API ตัวเดียวกัน (`backend/app/api/*.py`) ผ่าน `fetch()` ธรรมดา ไม่มี dependency พิเศษ ดังนั้นนักพัฒนาที่ต้องการเขียน client ใหม่ (เช่น มือถือ, สคริปต์ integration, ระบบภายนอก) สามารถอ่าน endpoint ตรงจาก backend และ implement pattern เดียวกันในภาษาใดก็ได้ — ไม่จำเป็นต้องพึ่งพา TypeScript/Next.js

ไฟล์นี้ใช้ [README.md § API Endpoints สรุป](../README.md#api-endpoints-สรุป) เป็น**รายการ endpoint ฉบับอ้างอิงหลัก (canonical list)** — ตารางในหัวข้อ 4 ของเอกสารนี้เป็นการขยายรายละเอียด request/response ของแต่ละ endpoint เท่านั้น หากมีความขัดแย้งกัน ให้ยึดโค้ดจริงใน `backend/app/api/` เป็นหลักเสมอ

---

## 1. Authentication

### 1.1 การขอ JWT

```
POST /api/auth/login
Content-Type: application/json

{
  "email": "driver01@driveguard.local",
  "password": "secret123"
}
```

**Response 200 (`LoginResponse`)** — `backend/app/schemas/auth.py`:

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "token_type": "bearer",
  "role": "driver",
  "email": "driver01@driveguard.local",
  "driver_id": "a1b2c3d4-...",
  "driver_name": "สมชาย ใจดี"
}
```

**Response 401** เมื่อ email/password ไม่ถูกต้อง — ข้อความ error เป็น **generic message เดียวกันเสมอ** (ไม่บอกว่า email มีอยู่จริงหรือไม่ เพื่อกัน user enumeration, ดู `backend/app/api/auth.py:16-20`):

```json
{ "detail": "อีเมลหรือรหัสผ่านไม่ถูกต้อง" }
```

### 1.2 การแนบ token — REST vs WebSocket ⚠️ จุดที่มักพลาด

DriveGuard ใช้วิธีแนบ token **ต่างกัน** ระหว่าง REST กับ WebSocket เพราะ browser WebSocket API ไม่รองรับการตั้ง custom header ตอน handshake (ดูคอมเมนต์ใน `backend/app/api/events.py:88-89`) — นักพัฒนาที่คุ้นเคยกับ REST-only มักลืมจุดนี้แล้วพยายามส่ง header ไปกับ WS request ซึ่งจะไม่ทำงาน:

| ช่องทาง | วิธีแนบ JWT | ตัวอย่าง |
|---|---|---|
| REST | HTTP header `Authorization: Bearer <token>` | `Authorization: Bearer eyJhbGci...` |
| WebSocket | **query param** `?token=<token>` บน connection URL | `wss://api.example.com/api/ws/driver?token=eyJhbGci...` |

โครงสร้างภายใน JWT payload (`backend/app/core/security.py:26-32`): `sub` (user id), `role`, `driver_id` (nullable), `iat`, `exp`

### 1.3 อายุ token และการจัดการหมดอายุ

- อายุ token: **24 ชั่วโมง** (`jwt_expire_minutes = 60*24`, `backend/app/core/config.py`)
- Algorithm: `HS256`
- REST: หากไม่แนบ header เลย → **401** `"ต้องเข้าสู่ระบบก่อน"` พร้อม header `WWW-Authenticate: Bearer`; หากแนบแต่ invalid/expired → **401** `"token ไม่ถูกต้องหรือหมดอายุ"` (`backend/app/core/deps.py:10-32`)
- WebSocket: token invalid/expired → server ปิด connection ด้วย **close code 4401** (custom code, ไม่ใช่ WS standard — เลือกใช้ 4401/4403 เพื่อสื่อความหมายคู่กับ HTTP 401/403, ดู `backend/app/api/events.py:94,97,122,125`); role ไม่มีสิทธิ์ → **close code 4403**
- ⚠️ **ไม่มี refresh token endpoint** — ระบบไม่มีกลไก refresh token ในโค้ดปัจจุบัน เมื่อ token หมดอายุ client ต้อง login ใหม่ทั้งหมด (`login()` เขียนทับ token เดิมใน localStorage) นี่เป็นช่องว่างที่ยังไม่ได้ implement ไม่ใช่ฟีเจอร์ที่ตั้งใจตัดออก
- Role ที่มีในระบบ: `admin`, `operator`, `driver` — ตรวจสอบผ่าน dependency `require_admin` (ต้อง role="admin"), `require_operator` (role อยู่ใน `("admin","operator")`), `require_auth` (login แล้วเท่านั้น ไม่จำกัด role)

---

## 2. Client Wrapper Pattern (รูปแบบอ้างอิง)

ทั้ง `driver-client/src/lib/api.ts` และ `control-center/src/lib/api.ts` ใช้ pattern เดียวกัน 3 ชั้น ที่นักพัฒนาสามารถ replicate ในภาษาอื่นได้ (เช่น Swift, Kotlin, Python requests):

1. **Token storage helper** — เก็บ/อ่าน/ลบ token จาก persistent storage ฝั่ง client (ในเว็บคือ `localStorage`)
2. **`authFetch()`** — wrapper รอบ `fetch()` ที่แนบ `Authorization: Bearer <token>` และ `Content-Type: application/json` ให้อัตโนมัติทุกครั้ง
3. **`parseError()`** — helper กลางสำหรับแปลง error response ให้เป็นข้อความที่ใช้แสดงผลได้ อ่านจาก `res.json().detail` (ตรงกับรูปแบบ error ของ FastAPI ที่เป็น `{"detail": "..."}` เสมอ) ถ้า parse ไม่ได้จะ fallback เป็นข้อความ Thai ที่กำหนดไว้ล่วงหน้าต่อ endpoint

ทุกฟังก์ชัน wrapper ในทั้งสองไฟล์เดินตาม pattern เดียวกัน: เรียก `authFetch` → ถ้า `!res.ok` โยน `Error(await parseError(res, "<ข้อความสำรองภาษาไทย>"))` → ถ้าสำเร็จ `return res.json()`

### 2.1 Pseudo-code (TypeScript) — โครงสร้างจริงที่ implement

```typescript
// --- ชั้นที่ 1: token storage ---
const TOKEN_KEY = "driveguard_driver_token"; // หรือ "driveguard_token" ฝั่ง control-center

function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

// --- ชั้นที่ 2: authFetch ---
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function authFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = getToken();
  return fetch(`${API_URL}/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
}

// --- ชั้นที่ 3: parseError ---
async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    return data.detail ?? fallback;
  } catch {
    return fallback;
  }
}

// --- ตัวอย่างฟังก์ชัน wrapper ที่ประกอบทั้ง 3 ชั้นเข้าด้วยกัน ---
async function startTrip(): Promise<Trip> {
  const res = await authFetch("/trips/start", {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!res.ok) throw new Error(await parseError(res, "เริ่มทริปไม่สำเร็จ"));
  return res.json();
}
```

> **ข้อยกเว้นของ pattern:** `control-center` ฟังก์ชัน `uploadRuleModel()` (upload ไฟล์โมเดล) **ไม่ผ่าน `authFetch`** เพราะต้องส่งเป็น `multipart/form-data` — โค้ดสร้าง header เองโดย**ไม่ตั้ง `Content-Type`** เพื่อให้ browser ใส่ multipart boundary ให้อัตโนมัติ (ตั้งเองจะทำให้ boundary หาย/ผิด) แต่ยังคงแนบ `Authorization: Bearer <token>` เหมือนเดิม นี่คือจุดเดียวใน codebase ที่เบี่ยงจาก pattern มาตรฐาน

### 2.2 การนำไป replicate ในภาษาอื่น

หลักการที่ต้องคงไว้ไม่ว่าจะใช้ภาษาใด:

- เก็บ token หลัง login สำเร็จ ในที่ที่ปลอดภัยสำหรับแพลตฟอร์มนั้น (เว็บ: `localStorage`/`sessionStorage`; มือถือ: keychain/keystore)
- แนบ `Authorization: Bearer <token>` กับทุก REST call ที่ต้อง auth (ทุก endpoint ยกเว้น `POST /api/auth/login` และ `GET /api/health`)
- แนบ token เป็น query param `?token=` แทนสำหรับ WebSocket เท่านั้น
- อ่าน field `detail` จาก error response body เสมอ (FastAPI ส่ง error กลับมาในรูปแบบนี้คงที่)
- เมื่อได้ 401 ให้ล้าง token ที่เก็บไว้และพา user กลับไปหน้า login (ไม่มี auto-refresh)

---

## 3. Core API Integration Examples

หัวข้อนี้สาธิต pattern การเรียกใช้แต่ละความสามารถหลัก — request/response แบบย่อ ดูรายการ endpoint ฉบับสมบูรณ์ที่ [README.md § API Endpoints สรุป](../README.md#api-endpoints-สรุป) และหัวข้อ 4

### 3.1 Driver CRUD (admin/operator)

```
GET /api/drivers                    → 200, Driver[]
POST /api/drivers                   → 201, Driver   (admin เท่านั้น)
GET /api/drivers/{driver_id}        → 200, Driver   (driver ดูได้เฉพาะของตัวเอง)
DELETE /api/drivers/{driver_id}     → 204            (admin เท่านั้น)
```

ตัวอย่างสร้างคนขับใหม่:

```json
// POST /api/drivers  (Authorization: Bearer <admin token>)
{
  "name": "สมชาย ใจดี",
  "license_no": "1234567890",
  "consent": true,
  "email": "somchai@driveguard.local",
  "password": "secret123"
}
```

```json
// 201 Created
{
  "id": "a1b2c3d4-...",
  "name": "สมชาย ใจดี",
  "license_no": "1234567890",
  "consent_given_at": "2026-07-19T10:00:00Z",
  "email": "somchai@driveguard.local",
  "has_face_embedding": false
}
```

### 3.2 Face enroll / verify

Client ต้องคำนวณ face descriptor (128 มิติ) เอง**ฝั่ง browser ด้วย `face-api.js`** ก่อนส่ง — backend **ไม่รับและไม่เก็บภาพดิบ**:

```json
// POST /api/drivers/{driver_id}/face   (admin เท่านั้น, ลงทะเบียน)
{ "embedding": [0.0123, -0.0456, /* ...รวม 128 ค่า */] }
```

```json
// POST /api/drivers/{driver_id}/face/verify   (driver เจ้าของบัญชีเท่านั้น)
{ "embedding": [0.0119, -0.0461, /* ...128 ค่า */] }

// 200 OK
{ "matched": true, "distance": 0.42 }
```

เปรียบเทียบด้วย euclidean distance, threshold 0.6 (ตาม README) — `embedding` ต้องมีความยาวตรง `FACE_EMBEDDING_DIM = 128` เป๊ะ (ทั้ง `Field(min_length=128, max_length=128)`) มิฉะนั้น validation error 422 จาก FastAPI/Pydantic

### 3.3 Trip start / end

```json
// POST /api/trips/start   (driver token — driver_id ดึงจาก JWT อัตโนมัติ, ไม่ต้องส่งใน body)
{}

// 201 Created
{ "id": "trip-uuid", "driver_id": "a1b2c3d4-...", "started_at": "2026-07-19T08:00:00Z", "ended_at": null }
```

```
POST /api/trips/{trip_id}/end   → 200, Trip (ended_at ถูกเติม)
```

⚠️ ถ้า caller เป็น role `admin`/`operator` ต้องส่ง `driver_id` ใน body เอง มิฉะนั้น 400 `"ต้องระบุ driver_id"`; ถ้า caller เป็น `driver` แต่บัญชีไม่ได้ผูกกับคนขับใด → 403 `"บัญชีนี้ไม่ได้ผูกกับคนขับรายใด"`

### 3.4 Event submission

```json
// POST /api/events   (driver token, ต้องเป็นเจ้าของ trip_id นั้น)
{
  "trip_id": "trip-uuid",
  "severity": "warn",
  "ear_value": 0.18,
  "mar_value": 0.55,
  "head_pose_value": null
}
```

`severity` ต้องเป็นหนึ่งใน `{"watch", "warn", "critical"}` เท่านั้น (`normal` เป็น state ฝั่ง client เท่านั้น ไม่ส่งเข้า backend) — เมื่อบันทึกสำเร็จ backend **broadcast ต่อทันทีผ่าน `WS /api/ws/control-center`** ไปยังทุก client ที่ subscribe อยู่ ไม่ต้อง poll

### 3.5 WebSocket subscribe — control-center (รับ event แบบ real-time)

```
wss://<API_HOST>/api/ws/control-center?token=<jwt>
```

ต้อง role `admin` หรือ `operator` — ข้อความที่ได้รับ:

```json
{
  "type": "event",
  "event_id": "evt-uuid",
  "trip_id": "trip-uuid",
  "driver_id": "a1b2c3d4-...",
  "driver_name": "สมชาย ใจดี",
  "severity": "critical",
  "ear_value": 0.15,
  "mar_value": null,
  "head_pose_value": null,
  "created_at": "2026-07-19T08:15:32Z"
}
```

### 3.6 WebSocket subscribe — driver (รับข้อความจาก operator)

```
wss://<API_HOST>/api/ws/driver?token=<jwt>
```

ต้อง role `driver` และ token ต้องมี `driver_id` (รองรับหลายอุปกรณ์/แท็บพร้อมกันต่อคนขับ 1 คน) — ข้อความที่ได้รับ:

```json
{ "type": "message", "text": "โปรดจอดพักรถ", "severity": "warn" }
```

Operator ส่งข้อความนี้ผ่าน REST:

```json
// POST /api/drivers/{driver_id}/message   (operator/admin)
{ "text": "โปรดจอดพักรถ", "severity": "warn" }

// 200 OK
{ "delivered": true }   // false ถ้าคนขับไม่มี connection ที่ online อยู่เลย
```

### 3.7 Rule model management (admin)

```
GET  /api/rule-models                     → 200, RuleModelOut[] (backend schema; ฝั่ง control-center ตั้งชื่อ type เดียวกันนี้ว่า RuleModelInfo ใน src/lib/api.ts)
POST /api/rule-models                     → 201  (multipart: name, model_json, weights)
POST /api/rule-models/{id}/activate       → 200  (ปิดตัวอื่นอัตโนมัติ)
POST /api/rule-models/{id}/deactivate     → 200
DELETE /api/rule-models/{id}              → 204
GET  /api/rule-models/active/model.json   → 200, application/json  (ต้อง login, ไม่จำกัด role)
GET  /api/rule-models/active/weights.bin  → 200, application/octet-stream
```

จุดสำคัญสำหรับ integrator: `model.json`/`weights.bin` เป็น endpoint ที่ **ต้อง auth** (ไม่ใช่ static file ธรรมดา) ดังนั้น TensorFlow.js `tf.loadLayersModel()` แบบมาตรฐาน (รับแค่ URL string) **ใช้ไม่ได้ตรงๆ** เพราะแนบ header ไม่ได้ — ต้อง implement custom `IOHandler` เอง ตัวอย่างจริงอยู่ที่ [`driver-client/src/lib/useRuleModel.ts`](../driver-client/src/lib/useRuleModel.ts) ซึ่ง fetch ทั้งสอง URL ด้วย `Authorization: Bearer <token>` เอง แล้วประกอบเป็น `IOHandler` object ป้อนให้ `tf.loadLayersModel(handler)` — ถ้าโหลดล้มเหลว โค้ดจะ fallback แบบเงียบ (`status: "error"`) ไม่ throw เพื่อไม่ให้ driver-client crash

### 3.8 Reports

```
GET /api/reports/drivers/summary                  → 200, DriverSummary[]   (operator/admin)
GET /api/reports/drivers/{driver_id}/history      → 200, DriverHistory      (operator/admin; query `days`, default 14, ต้อง 1-90 มิฉะนั้น 400; 404 ถ้าไม่พบคนขับ)
GET /api/reports/drivers/summary.pdf              → 200, application/pdf   (Content-Disposition: attachment)
GET /api/reports/events.csv                       → 200, text/csv          (Content-Disposition: attachment; filter: driver_id, trip_id, severity, date_from, date_to)
```

```json
// GET /api/reports/drivers/summary ตัวอย่าง response element
{
  "driver_id": "a1b2c3d4-...",
  "driver_name": "สมชาย ใจดี",
  "trip_count": 12,
  "event_count": 34,
  "watch_count": 20,
  "warn_count": 10,
  "critical_count": 4
}
```

`GET /api/reports/drivers/summary` ยังรับ query param เสริม `date_from`/`date_to` (datetime) เพื่อกรองช่วงเวลา — ถ้าไม่ส่งจะเป็นยอดรวมทั้งหมด (all-time) เหมือนเดิม

```json
// GET /api/reports/drivers/{driver_id}/history?days=14 ตัวอย่าง response (DriverHistory)
{
  "driver_id": "a1b2c3d4-...",
  "driver_name": "สมชาย ใจดี",
  "days": [
    {
      "date": "2026-07-06",
      "trip_count": 2,
      "event_count": 5,
      "watch_count": 3,
      "warn_count": 2,
      "critical_count": 0
    }
    // ... รวม `days` วัน (default 14, ช่วงที่รับได้ 1-90) ทุกวันในช่วงจะมีข้อมูลเสมอแม้ไม่มีกิจกรรม (เติม 0)
  ]
}
```

query param `days: int = 14` ต้องอยู่ในช่วง 1-90 มิฉะนั้น 400 `"days ต้องอยู่ระหว่าง 1-90"`; 404 `"ไม่พบคนขับรายนี้"` ถ้าไม่พบ driver_id — ใช้โดย control-center ใน `DriverDetail.tsx` (ค่าคงที่ `HISTORY_DAYS = 14`) เพื่อแสดงตาราง/สรุปรายวันย้อนหลัง 14 วันในหน้า driver detail (`control-center/src/app/drivers/[id]/page.tsx`); backend รองรับ 1-90 วันแต่ UI ปัจจุบันยังไม่มีทางเลือกช่วงวันอื่น

Client ดาวน์โหลดไฟล์โดย GET เป็น `blob()` แล้ว trigger browser download เอง (ดู `downloadFile()` helper ใน `control-center/src/lib/api.ts`) — ไม่มี pre-signed URL หรือ async job queue ทุกอย่างเป็น synchronous request/response

---

## 4. รายการ Endpoint ฉบับเต็ม

รายการนี้ **สอดคล้องกับ [README.md § API Endpoints สรุป](../README.md#api-endpoints-สรุป)** ซึ่งเป็นรายการฉบับ canonical — ตารางด้านล่างเพิ่มคอลัมน์ status code และหมายเหตุ error สำหรับงาน integration โดยเฉพาะ

Base path: `/api`

| Method | Path | Auth | Success | Error หลักที่ควร handle |
|---|---|---|---|---|
| GET | `/health` | ไม่ต้อง | 200 | - |
| POST | `/auth/login` | ไม่ต้อง | 200 | 401 `"อีเมลหรือรหัสผ่านไม่ถูกต้อง"` |
| GET | `/drivers` | operator/admin | 200 | 403 ถ้า role=driver |
| POST | `/drivers` | admin | 201 | 400 (email ซ้ำ ฯลฯ, `DriverError`) |
| GET | `/drivers/{id}` | login แล้ว | 200 | 403 ถ้า driver ดูของคนอื่น, 404 ไม่พบ |
| DELETE | `/drivers/{id}` | admin | 204 | 404 ไม่พบ |
| POST | `/drivers/{id}/account` | admin | 201 | 400 `DriverError` |
| POST | `/drivers/{id}/reset-password` | admin | 200 | 400 `DriverError` |
| POST | `/drivers/{id}/message` | operator/admin | 200 | 404 ไม่พบคนขับ |
| POST | `/drivers/{id}/face` | admin | 201 | 400 `FaceEmbeddingError` (เช่น ความยาว embedding ผิด) |
| DELETE | `/drivers/{id}/face` | admin | 204 | 404 ไม่พบข้อมูลใบหน้า |
| POST | `/drivers/{id}/face/verify` | login แล้ว | 200 | 403 ถ้า driver ยืนยันของคนอื่น |
| POST | `/trips/start` | login แล้ว | 201 | 400 ต้องระบุ driver_id (admin/operator), 403 บัญชีไม่ผูกคนขับ |
| POST | `/trips/{id}/end` | login แล้ว | 200 | 400 `TripError` |
| POST | `/events` | login แล้ว | 201 | 403 ถ้า driver ไม่ใช่เจ้าของ trip, 400 `EventError` อื่นๆ |
| GET | `/events` | operator/admin | 200 | - (filter: driver_id, trip_id, severity, date_from, date_to) |
| GET | `/reports/drivers/summary` | operator/admin | 200 | - (filter เสริม: date_from, date_to) |
| GET | `/reports/drivers/{id}/history` | operator/admin | 200 | 400 days ไม่ถูกช่วง (1-90), 404 ไม่พบคนขับ |
| GET | `/reports/drivers/summary.pdf` | operator/admin | 200 | - |
| GET | `/reports/events.csv` | operator/admin | 200 | - |
| GET | `/rule-models` | login แล้ว | 200 | - |
| POST | `/rule-models` | admin | 201 | 400 `RuleModelError` |
| POST | `/rule-models/{id}/activate` | admin | 200 | **404** (ไม่ใช่ 400) ถ้าไม่พบโมเดล |
| POST | `/rule-models/{id}/deactivate` | admin | 200 | 404 เช่นกัน |
| DELETE | `/rule-models/{id}` | admin | 204 | 404 ไม่พบโมเดล |
| GET | `/rule-models/active/model.json` | login แล้ว | 200 | 404 ถ้าไม่มีโมเดล active |
| GET | `/rule-models/active/weights.bin` | login แล้ว | 200 | 404 เช่นกัน |
| WS | `/ws/control-center` | JWT ผ่าน `?token=` | - | close 4401/4403 |
| WS | `/ws/driver` | JWT ผ่าน `?token=` | - | close 4401/4403 |

---

## 5. คู่มือ WebSocket Integration

### 5.1 รูปแบบ connection URL

```
{scheme}://{API_HOST}/api/ws/control-center?token={jwt}
{scheme}://{API_HOST}/api/ws/driver?token={jwt}
```

`scheme` คือ `ws` หรือ `wss` แล้วแต่ว่า `NEXT_PUBLIC_API_URL` เป็น `http` หรือ `https` (client แปลง scheme จาก API URL เดียวกันที่ใช้กับ REST — ไม่มี env var แยกสำหรับ WS)

### 5.2 กลยุทธ์ reconnect (ตามที่ implement จริง)

ทั้งสอง hook (`useDriverMessageSocket.ts`, `useControlCenterSocket.ts`) ใช้ **exponential backoff สูตรเดียวกัน**:

```
delay = min(1000 * 2^retryCount, 15000)  // มิลลิวินาที
```

ผลลัพธ์: retry ที่ 1s → 2s → 4s → 8s → capped ที่ 15s (ทุกครั้งถัดไปคงที่ 15s) — reconnect จะไม่เกิดถ้า caller ปิด connection เองโดยตั้งใจ (เช่น logout, component unmount) หรือถ้า `enabled=false`

Status ที่ hook expose: `"connecting" | "connected" | "reconnecting" | "disabled"` — ใช้แสดงสถานะ connection ใน UI (เช่น badge สีบนแดชบอร์ด)

**คำแนะนำสำหรับ client ใหม่ที่ไม่ใช่ web:** ใช้สูตร backoff เดียวกันเพื่อพฤติกรรมสอดคล้องกับ frontend ที่มีอยู่ และเพิ่ม jitter เล็กน้อยถ้ามี client จำนวนมาก reconnect พร้อมกัน (ป้องกัน thundering herd) — ⚠️ โค้ดปัจจุบันยังไม่มี jitter เป็นจุดที่ยังไม่ได้ปรับปรุง

### 5.3 การแยกประเภทข้อความ (message discrimination)

ทั้งสอง channel ส่งข้อความเป็น JSON ที่มี field `type` แยกชนิดชัดเจน — client ต้อง `JSON.parse()` แล้ว switch ตาม `type`:

| Channel | `type` | โครงสร้าง |
|---|---|---|
| `/ws/control-center` | `"event"` | `event_id, trip_id, driver_id, driver_name, severity, ear_value, mar_value, head_pose_value, created_at` |
| `/ws/driver` | `"message"` | `text, severity` |

ทั้งสอง hook implement การจัดการข้อความที่ parse ไม่ได้แบบ **เงียบ (silent)** — ห่อด้วย try/catch รอบ `JSON.parse` แล้วทิ้งข้อความนั้นไปโดยไม่ throw หรือ log error ต่อ UI (ป้องกัน malformed message ทำให้ทั้ง connection ล่ม)

### 5.4 กลไก connection ฝั่ง server

- `ControlCenterManager` (backend) เก็บ connection เป็น `set[WebSocket]`, broadcast ด้วย `json.dumps(payload, default=str)` วนซ้ำบน **snapshot list ของ set** (ไม่ใช่ set ตรงๆ) เพื่อกัน `RuntimeError: Set changed size during iteration` เมื่อมี client connect/disconnect ระหว่างกำลัง await ส่งข้อความ — connection ที่ตายแล้วจะถูก prune ทิ้งอัตโนมัติ
- `DriverConnectionManager` เก็บเป็น `dict[str, set[WebSocket]]` (keyed by `driver_id`) รองรับคนขับคนเดียวเปิดหลายอุปกรณ์/แท็บพร้อมกัน — `send_to_driver()` คืนค่า `True` ถ้ามีอย่างน้อย 1 connection ได้รับข้อความสำเร็จ ค่านี้คือที่มาของ `delivered` field ใน response ของ `POST /api/drivers/{id}/message`

### 5.5 Redis Pub/Sub Backplane (Optional — สำคัญถ้า deploy หลาย backend instance)

ทั้งสอง manager ข้างบน (§ 5.4) เก็บ connection state **ในหน่วยความจำของ process เดียว** เป็นค่าเริ่มต้น ถ้า integrator วางแผน deploy backend มากกว่า 1 worker/instance พร้อมกัน (เช่น scale เกิน ~20 concurrent user) ต้องทราบพฤติกรรมนี้:

- ตั้ง environment variable `REDIS_URL` (เช่น `redis://redis:6379/0`) ให้ backend ทุก instance ชี้ไปที่ Redis instance เดียวกัน — `backend/app/core/ws_manager.py` จะเปลี่ยนพฤติกรรมอัตโนมัติ (ไม่ต้องแก้โค้ด/config อื่น): `broadcast()`/`send_to_driver()` จะ publish เข้า Redis channel ควบคู่กับส่ง local ปกติ และแต่ละ instance จะ subscribe รับ broadcast จาก instance อื่นมาส่งต่อ local connection ของตัวเอง
- **ผลต่อ `delivered` field:** ถ้าไม่ตั้ง `REDIS_URL` และ deploy หลาย instance, `POST /api/drivers/{id}/message` อาจตอบ `delivered: false` ทั้งที่คนขับ online จริง (แค่ต่ออยู่คนละ instance กับที่รับ request) — ถ้าตั้ง `REDIS_URL` แล้ว ระบบจะเช็ค presence ข้าม instance ก่อนสรุปผล (`is_online_anywhere()`) ทำให้ `delivered` แม่นยำขึ้นในสภาพแวดล้อม multi-instance
- **ไม่ตั้งค่านี้ก็ได้ถ้ารัน 1 instance** — พฤติกรรมเดิมทุกประการ (local-only) ไม่มีผลกระทบต่อ integrator ที่ deploy แบบ single-instance เหมือนที่ระบบ production ปัจจุบันเป็นอยู่ (ยังไม่ได้ตั้ง `REDIS_URL` บน Render)

---

## 6. Rate Limits / Quotas

⚠️ **ไม่มีการจำกัด rate limit หรือ quota ใดๆ ใน backend ปัจจุบัน** — นี่คือช่องว่าง (gap) ที่ยังไม่ได้ implement ไม่ใช่ข้อจำกัดที่ตั้งใจออกแบบไว้ ตรวจสอบแล้วไม่พบ:

- ไม่มี middleware จำกัดจำนวน request ต่อ IP/user/token (เช่น `slowapi`, `fastapi-limiter`) ใน `backend/app/main.py` หรือ router ใดๆ
- ไม่มีการจำกัดขนาด payload พิเศษนอกเหนือจากค่า default ของ FastAPI/Starlette
- ไม่มี quota เชิงธุรกิจ (เช่น จำนวน event สูงสุดต่อทริป, จำนวนโมเดลที่ upload ได้)
- ไม่มี throttling บน WebSocket connection (จำนวน connection พร้อมกันต่อ token ไม่ถูกจำกัด)

**ผลกระทบต่อ integrator:** client ที่เขียนขึ้นใหม่สามารถยิง request ถี่แค่ไหนก็ได้โดย backend ไม่ปฏิเสธ แต่ควร**ไม่พึ่งพา**ความไม่มีขีดจำกัดนี้ในการออกแบบ production integration — ควรใส่ throttling ฝั่ง client เอง (เช่น debounce การส่ง event ระดับ `watch` ที่เกิดถี่) และเผื่อไว้ว่า backend อาจเพิ่ม rate limiting ในอนาคตโดยไม่แจ้งล่วงหน้าในเอกสารนี้

---

## 7. ข้อจำกัดและช่องว่างอื่นที่ควรทราบก่อน integrate

| หัวข้อ | สถานะ |
|---|---|
| Refresh token | ⚠️ ไม่มี — token หมดอายุใน 24 ชม. ต้อง login ใหม่ทั้งหมด |
| API versioning | ⚠️ ไม่มี — ไม่มี prefix เช่น `/api/v1/` ทุก endpoint อยู่ใต้ `/api/` เฉยๆ การเปลี่ยน schema แบบ breaking change จะไม่มีกลไก backward-compat |
| OpenAPI/Swagger docs | FastAPI สร้างให้อัตโนมัติที่ `/docs` (Swagger UI) และ `/openapi.json` โดย default — ยังไม่ได้ตรวจสอบว่าปิดหรือ custom ใน `main.py` สำหรับ production ⚠️ ควรตรวจสอบก่อน deploy จริงว่าต้องการเปิดเผย schema นี้แบบ public หรือไม่ |
| Automated integration test สำหรับ endpoint เหล่านี้ | ✅ มีแล้ว — `backend/tests/` (pytest, 52 tests) ครอบคลุม auth, authorization/IDOR (`test_authz.py`), face enroll/verify/delete, trip lifecycle, event validation, rule model management, และ reports export ส่วนใหญ่ของ endpoint ในหัวข้อ 4 จึงมี automated regression coverage แล้ว ไม่ใช่แค่การอ่านโค้ด source อีกต่อไป — เสริมด้วย Playwright E2E (`e2e/tests/`, 16 tests) ที่ทดสอบ flow ข้าม service จริงสำหรับ login ทั้ง 3 role, dashboard, และ export report รายละเอียดเต็มดูที่ [11-Test-Scripts-and-Results.md § 1, § 1A](./11-Test-Scripts-and-Results.md) — ยังไม่มี dedicated stress/load test (ดู [11-Test-Scripts-and-Results.md § 3](./11-Test-Scripts-and-Results.md#3-stress-test)) |
| CORS | อนุญาตเฉพาะ origin ที่ตั้งไว้ (`http://localhost:3000,http://localhost:3002` เป็น default) — client จากโดเมนอื่นต้องเพิ่ม origin ใน `cors_origins` config ฝั่ง backend ก่อนเรียกได้ |
| Production secret guard | Backend จะ **ปฏิเสธ start** (`RuntimeError`) ถ้า `environment=="production"` แต่ยังใช้ dev JWT secret ค่า default (`"dev-only-secret-change-me-in-production"`) — เป็นกลไกกันลืมตั้งค่า secret ก่อน deploy จริง |

---

**อ้างอิงไฟล์หลักที่ใช้ประกอบเอกสารนี้:** `backend/app/api/{auth,drivers,trips,events,reports,rule_models}.py`, `backend/app/core/{deps.py,security.py,config.py,ws_manager.py}`, `backend/app/schemas/{auth,driver,face_embedding,message,event,trip}.py`, `driver-client/src/lib/{api.ts,useDriverMessageSocket.ts,useFaceRecognition.ts,useRuleModel.ts}`, `control-center/src/lib/{api.ts,useControlCenterSocket.ts}`, [README.md](../README.md)
