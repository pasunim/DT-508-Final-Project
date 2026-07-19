# System Architecture Design Diagram - DriveGuard

**เวอร์ชัน:** 1.1
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [README.md](../README.md), [SRS.md](../_Documents/SRS.md), [06-Database-Design.md](./06-Database-Design.md), [deployment.md](../_Documents/deployment.md), [requirement.md](../_Documents/requirement.md)

เอกสารนี้อธิบายสถาปัตยกรรมระบบของ DriveGuard ด้วยไดอะแกรม (Mermaid) เป็นหลัก โดยอ้างอิงตรงจากโค้ดจริงใน `backend/app/main.py`, `backend/app/core/ws_manager.py`, `backend/app/api/events.py` และโครงสร้าง README.md — ไม่ใช่จากแผนตั้งต้น หากเอกสารนี้ขัดกับโค้ด ให้ยึดโค้ดเป็นหลักเสมอ

### ประวัติการแก้ไข (Revision History)

| เวอร์ชัน | วันที่ | รายละเอียดการเปลี่ยนแปลง |
|---|---|---|
| 1.0 | 19 ก.ค. 2569 | ฉบับแรก สร้างจากการอ่านโค้ดจริง (`main.py`, `ws_manager.py`, `events.py`) และ [README.md](../README.md) |
| 1.1 | 19 ก.ค. 2569 | เพิ่ม Redis เป็น optional pub/sub backplane สำหรับ WebSocket broadcast ข้าม process/instance (`backend/app/core/ws_manager.py`, `docker-compose.yml` เพิ่ม service `redis`) — อัปเดตหัวข้อ 1, 2, 4, 6 และย้ายรายการ Redis ออกจากหัวข้อ 7 (Known Gaps) เพราะไม่ใช่ช่องว่างอีกต่อไป (เป็น scale-readiness ที่ implement แล้ว แม้ยังไม่บังคับใช้งาน) |

---

## 1. ภาพรวมสถาปัตยกรรมระดับสูง (High-Level Component Diagram)

ระบบเป็น monorepo 3 ส่วน: แอปฝั่งคนขับ (`driver-client`), แดชบอร์ดศูนย์ควบคุม (`control-center`) และ backend กลาง (FastAPI) ที่เชื่อมต่อ PostgreSQL + pgvector ทั้งสองแอป frontend คุยกับ backend ด้วย **2 ช่องทางคู่ขนาน**: REST (คำสั่งทั่วไป) และ WebSocket (real-time) นอกจากนี้ backend ยังมี **Redis เป็น optional pub/sub backplane** (เชื่อมเมื่อตั้ง `REDIS_URL` เท่านั้น) เพื่อให้ WebSocket broadcast ทำงานถูกต้องข้ามหลาย process/instance พร้อมกัน — ไม่จำเป็นสำหรับการทำงานปกติแบบ 1 worker (ระบบทำงานเหมือนเดิมทุกประการถ้าไม่ตั้งค่านี้)

```mermaid
flowchart TB
    subgraph DC["driver-client (Next.js 16)"]
        DC1["Login / Start-End Trip"]
        DC2["Camera + mediapipe FaceLandmarker<br/>EAR/MAR ในเบราว์เซอร์"]
        DC3["Beep Alert (Web Audio API)"]
        DC4["รับข้อความจาก operator"]
    end

    subgraph CC["control-center (Next.js 16)"]
        CC1["Login / Driver Grid"]
        CC2["Driver CRUD + Face Enroll"]
        CC3["Event History + Reports"]
        CC4["ส่งข้อความถึงคนขับ"]
    end

    subgraph BE["backend (FastAPI)"]
        API["api/ : auth · drivers · trips ·<br/>events · reports · rule_models"]
        WSM["core/ws_manager.py<br/>ControlCenterManager + DriverConnectionManager"]
    end

    REDIS[("Redis (optional)<br/>pub/sub + driver presence<br/>เชื่อมเมื่อตั้ง REDIS_URL เท่านั้น")]

    DB[("PostgreSQL (Neon: 15+; local docker-compose: pg18)<br/>+ pgvector extension<br/>(face embedding 128 มิติ)")]

    DC1 -- "REST (JWT)" --> API
    DC2 -- "POST /api/events (REST)" --> API
    CC1 -- "REST (JWT)" --> API
    CC2 -- "REST (JWT)" --> API
    CC3 -- "REST (JWT)" --> API

    API -- "SQLAlchemy + Alembic" --> DB
    API -- "trigger broadcast" --> WSM
    WSM -. "publish/subscribe<br/>(ถ้าตั้ง REDIS_URL)" .-> REDIS

    WSM == "WS /api/ws/control-center<br/>broadcast event ใหม่" ==> CC1
    WSM == "WS /api/ws/driver<br/>push ข้อความจาก operator" ==> DC4
    CC4 -- "POST /api/drivers/{id}/message (REST)" --> API
```

> **หมายเหตุ:** ลูกศร REST คือ request/response ปกติ (login, CRUD, start/end trip, บันทึก event, reports) ลูกศร WS (เส้นคู่ `==`) คือช่องทาง real-time ที่ backend เป็นฝ่าย push ข้อมูลออกไปเอง ส่วนเส้นประไปยัง Redis เป็นช่องทาง**เสริม**ที่เปิดใช้เฉพาะเมื่อตั้งค่า `REDIS_URL` — ดูรายละเอียดช่องทาง WS ที่ [หัวข้อ 4](#4-สอง-websocket-channel) และรายละเอียด Redis ที่ [หัวข้อ 4.1](#41-redis-pubsub-backplane-optional).

---

## 2. ตารางความรับผิดชอบของแต่ละ Component

| Component | Path | Tech Stack | หน้าที่หลัก | Sub-modules สำคัญ |
|---|---|---|---|---|
| **driver-client** | [`driver-client/`](../driver-client) | Next.js 16 (App Router), React 19, TypeScript, `@mediapipe/tasks-vision` (WASM), `face-api.js`, Web Audio API | แอปฝั่งคนขับ — login, ยืนยันตัวตนด้วยใบหน้าก่อนเริ่มทริป, เริ่ม/จบทริป, ตรวจจับความง่วงแบบ real-time ในเบราว์เซอร์ (EAR/MAR), แจ้งเตือนด้วยเสียง, รับข้อความจาก operator | `DriverScreen.tsx`, `FaceVerifyScreen.tsx`, `drowsiness.ts`, `useFaceLandmarker.ts`, `useFaceRecognition.ts`, `useRuleModel.ts`, `useCalibration.ts`, `beep.ts`, `useDriverMessageSocket.ts`, `api.ts` |
| **control-center** | [`control-center/`](../control-center) | Next.js 16 (App Router), React 19, TypeScript, `face-api.js`, `@tensorflow/tfjs` | แดชบอร์ดศูนย์ควบคุม — ดูรายการคนขับแบบ real-time, จัดการคนขับ (CRUD, ลงทะเบียนใบหน้า), ดูประวัติเหตุการณ์, ส่งข้อความถึงคนขับ, reports (CSV/PDF), จัดการ rule model | `DriverGrid.tsx`, `DriverManager.tsx`, `FaceCapture.tsx`, `RuleModelManager.tsx`, `useControlCenterSocket.ts`, `useFaceRecognition.ts`, `api.ts` |
| **backend** | [`backend/`](../backend) | FastAPI (Python 3.12), Uvicorn, SQLAlchemy 2.0, Alembic, PyJWT, bcrypt, reportlab | REST API กลาง — auth, จัดการคนขับ/ทริป, บันทึก/ค้นหาเหตุการณ์ความง่วง, broadcast แบบ real-time ผ่าน WebSocket, reports, rule model serving | `api/` (6 routers), `services/` (7 services), `models/` (6 SQLAlchemy models), `core/` (config, security, db, deps, ws_manager) |
| **PostgreSQL + pgvector** | Neon (managed, production); `pgvector/pgvector:pg18` (local docker-compose) | PostgreSQL 15+ (Neon) / pg18 (local), extension `pgvector` | จัดเก็บข้อมูลเชิงสัมพันธ์ทั้งหมด + face embedding 128 มิติ เปรียบเทียบด้วย euclidean distance (threshold 0.6) | ตาราง `users`, `drivers`, `trips`, `events`, `face_embeddings`, `rule_models` |
| **Redis (optional)** | `redis:8-alpine` (docker-compose) / ไม่มีใน production ปัจจุบัน | Redis pub/sub + SET (presence) | pub/sub backplane ให้ `ws_manager.py` broadcast ข้าม backend process/instance ได้ — **ไม่ใช่ database schema** ไม่เก็บข้อมูลถาวร ไม่กระทบ [06-Database-Design.md](./06-Database-Design.md) | channel `driveguard:control-center`, `driveguard:driver:{id}`, presence key `driveguard:driver-presence:{id}` (TTL 30s) |

ทั้ง 6 router ที่ `backend/app/main.py:25-30` ลงทะเบียนไว้จริง ได้แก่ `auth_router`, `drivers_router`, `trips_router`, `events_router`, `reports_router`, `rule_models_router` (CORS middleware ที่ `main.py:17-23` ใช้ `settings.cors_origins_list`; health check ที่ `GET /api/health` รัน `SELECT 1` แล้วคืน `{"status": "ok", "database": "connected"}`, `main.py:33-36`)

---

## 3. โครงสร้างภายในของ Backend (Layered Architecture)

Backend แบ่งเป็น 3 ชั้นแนวตั้ง (`api → services → models → db`) และ 1 ชั้นแนวขวางที่ทุกชั้นเรียกใช้ร่วมกัน (`core/`)

```mermaid
flowchart TB
    subgraph API["api/ (FastAPI routers)"]
        A1[auth.py]
        A2["drivers.py<br/>(รวม face enroll/verify)"]
        A3[trips.py]
        A4["events.py<br/>(รวม WS routes)"]
        A5[reports.py]
        A6[rule_models.py]
    end

    subgraph SVC["services/ (business logic)"]
        S1[auth_service]
        S2[driver_service]
        S3[trip_service]
        S4[event_service]
        S5[report_service]
        S6[rule_model_service]
        S7[face_embedding_service]
    end

    subgraph MODEL["models/ (SQLAlchemy ORM)"]
        M1[user]
        M2[driver]
        M3[trip]
        M4[event]
        M5[face_embedding]
        M6[rule_model]
    end

    DB[("PostgreSQL + pgvector<br/>(via SQLAlchemy 2.0 + Alembic)")]

    subgraph CORE["core/ (cross-cutting)"]
        C1["config.py<br/>(env / settings)"]
        C2["security.py<br/>(JWT / bcrypt)"]
        C3["db.py<br/>(session)"]
        C4["deps.py<br/>(FastAPI dependencies)"]
        C5["ws_manager.py<br/>(ControlCenterManager +<br/>DriverConnectionManager)"]
    end

    A1 --> S1
    A2 --> S2
    A2 --> S7
    A3 --> S3
    A4 --> S4
    A5 --> S5
    A6 --> S6

    S1 --> M1
    S2 --> M2
    S3 --> M3
    S4 --> M4
    S5 --> M4
    S6 --> M6
    S7 --> M5

    M1 --> DB
    M2 --> DB
    M3 --> DB
    M4 --> DB
    M5 --> DB
    M6 --> DB

    CORE -.->|"ใช้ร่วมกันทุกชั้น"| API
    CORE -.-> SVC
```

**หมายเหตุ:** `ws_manager.py` ถูกจัดใน `core/` เพราะเป็น singleton connection state ที่ `api/events.py` เรียกใช้โดยตรง (ไม่ผ่าน service layer) — ดูรายละเอียดใน[หัวขัด 4](#4-สอง-websocket-channel)

**หมายเหตุเพิ่มเติม:** `reports.py` มี endpoint `GET /api/reports/drivers/{driver_id}/history` (require_operator) ที่คืนสรุปรายวันย้อนหลัง (query param `days`, ค่าเริ่มต้น 14, รับได้ 1-90 วัน) ใช้โดย `DriverDetail.tsx` ในหน้า `control-center/src/app/drivers/[id]/page.tsx` เพื่อแสดงตาราง "สรุปรายวันย้อนหลัง 14 วัน" — ฝั่ง frontend fix ค่าไว้ที่ 14 วัน (ค่าคงที่ `HISTORY_DAYS = 14`) แม้ backend จะรองรับสูงสุด 90 วันก็ตาม

---

## 4. สอง WebSocket Channel

`backend/app/core/ws_manager.py` มี manager 2 คลาส แยกตามรูปแบบการส่ง เป็น module-level singleton ทั้งคู่:

| | `ControlCenterManager` | `DriverConnectionManager` |
|---|---|---|
| Endpoint | `WS /api/ws/control-center` | `WS /api/ws/driver` |
| REQ อ้างอิง | REQ-4.2 | REQ-3.3 |
| โครงสร้างข้อมูลภายใน | `set[WebSocket]` (flat, ไม่มี key) | `dict[driver_id, set[WebSocket]]` (keyed, รองรับหลาย tab/device ต่อคนขับ) |
| รูปแบบการส่ง | `broadcast(payload)` — ส่งให้ทุก connection ในเซ็ต | `send_to_driver(driver_id, payload)` — ส่งเฉพาะ socket ของ driver_id นั้น คืนค่า `True` ถ้าส่งสำเร็จอย่างน้อย 1 socket |
| Auth | JWT ผ่าน query param `token` (WS handshake ใส่ custom header ไม่ได้) | เหมือนกัน |
| ปิดการเชื่อมต่อเมื่อ token ผิด | code **4401** (PyJWTError) | code **4401** |
| ปิดการเชื่อมต่อเมื่อ role ไม่ถูกต้อง | code **4403** ถ้า `role` ไม่ใช่ `admin`/`operator` | code **4403** ถ้า `role != "driver"` หรือไม่มี `driver_id` claim |
| Key ผูกกับ | connection ทั้งหมด (ไม่ผูก user) | `driver_id` จาก **JWT payload เอง** (กัน driver subscribe แทนคนอื่น) |
| Cleanup | ลบ socket ที่ส่งไม่สำเร็จออกจากเซ็ตหลัง broadcast | ลบ socket ที่ตาย + ลบ key ทั้งหมดถ้าเซ็ตว่าง |

ทั้งสอง endpoint หลัง connect จะวนลูป `await websocket.receive_text()` เพื่อรอตรวจจับการ disconnect เท่านั้น — ไม่มีการประมวลผลข้อความจาก client ฝั่งนี้

> ⚠️ README.md § API Endpoints สรุป (บรรทัด 378-379) เขียน path เป็น `WS /ws/control-center` และ `WS /ws/driver` (ไม่มี prefix `/api`) — แต่ path จริงตาม route decorator ใน `events.py:85` และ `events.py:112` คือ `/api/ws/control-center` และ `/api/ws/driver` เอกสารฉบับนี้ยึด path จริงจากโค้ดเป็นหลัก

### 4.1 Redis Pub/Sub Backplane (Optional)

`backend/app/core/ws_manager.py` รองรับ Redis เป็น **backplane เสริม** สำหรับ scale-readiness เมื่อต้อง run backend มากกว่า 1 worker/instance พร้อมกัน (เช่น เพื่อรองรับผู้ใช้พร้อมกันประมาณ 20 คนขึ้นไปด้วย multi-worker) — **ไม่บังคับสำหรับการทำงานปกติแบบ 1 worker** ระบบทำงานเหมือนเดิมทุกประการถ้าไม่ตั้งค่า `REDIS_URL`

**หลักการทำงาน (env-gated, backward compatible):**

| สถานะ `REDIS_URL` | พฤติกรรม `ControlCenterManager` / `DriverConnectionManager` |
|---|---|
| ไม่ได้ตั้งค่า (ค่า default) | ทำงานแบบ **local-only ในหน่วยความจำของ process เดียว** เหมือนพฤติกรรมเดิมก่อนมี Redis ทุกประการ — `_redis_client` เป็น `None`, ข้าม logic ที่เกี่ยวกับ Redis ทั้งหมด |
| ตั้งค่าไว้ (เช่น `redis://redis:6379/0` ใน docker-compose) | เพิ่มพฤติกรรม 3 อย่าง: (1) `broadcast()`/`send_to_driver()` publish payload เข้า Redis channel ควบคู่กับส่งให้ local connection ปกติ (2) background task `_listen()` subscribe channel เพื่อรับ broadcast จาก instance อื่นมาส่งต่อให้ local connection ของตัวเอง (3) `DriverConnectionManager` เก็บ **presence key** (`SET` ของ `instance_id`, TTL 30 วินาที, heartbeat ทุก 10 วินาที) เพื่อเช็คว่าคนขับ online อยู่ที่ instance ไหนบ้างข้าม process ผ่าน `is_online_anywhere()` |

**ปัญหาที่ Redis แก้:** ถ้ารัน backend หลาย worker/instance พร้อมกันโดยไม่มี Redis, connection ของ WebSocket แต่ละเส้นจะถูกเก็บแยกกันคนละ process — event ที่เกิดที่ worker A จะ broadcast ถึงเฉพาะ control-center client ที่ต่ออยู่กับ worker A เท่านั้น (ไม่ถึง client ที่ต่ออยู่ worker B) และถ้า operator ส่งข้อความจาก request ที่ตกที่ worker B แต่คนขับต่ออยู่ worker A จะรายงาน `delivered: false` ทั้งที่คนขับ online จริง — Redis pub/sub + presence set แก้ทั้งสองปัญหานี้โดยให้ทุก instance เห็น broadcast และ presence ร่วมกัน

**docker-compose:** `docker-compose.yml` เพิ่ม service `redis` (image `redis:8-alpine`, healthcheck `redis-cli ping`) และตั้ง `REDIS_URL: redis://redis:6379/0` ให้ service `backend` โดยอัตโนมัติ — ปัจจุบันยังรัน backend เพียง **1 worker** ใน docker-compose (Redis ต่อไว้เผื่ออนาคต ยังไม่จำเป็นต้องใช้งานจริงที่ scale ปัจจุบัน) production บน Render ก็ยังไม่ได้ตั้ง `REDIS_URL` (รันแบบ local-only เหมือนเดิม)

---

## 5. Sequence Diagram — 2 Flow สำคัญ

### 5.1 คนขับตรวจพบความง่วง → บันทึก event → broadcast ไปศูนย์ควบคุม

```mermaid
sequenceDiagram
    participant D as Driver Browser<br/>(mediapipe FaceLandmarker)
    participant API as Backend API<br/>(POST /api/events)
    participant SVC as event_service
    participant DB as PostgreSQL
    participant WSM as ControlCenterManager
    participant CC as Control Center<br/>(subscribed clients)

    D->>D: คำนวณ EAR/MAR ทุกเฟรม<br/>จำแนกระดับ watch/warn/critical
    D->>D: เล่นเสียง beep ทันที (local)
    D->>API: POST /api/events {trip_id, severity, ear_value, mar_value}
    API->>SVC: create_event(...)
    SVC->>DB: INSERT INTO events
    DB-->>SVC: event_id
    SVC-->>API: event created
    API->>WSM: broadcast(payload)<br/>{type: "event", event_id, driver_id,<br/>severity, ear_value, mar_value, created_at}
    par ส่งให้ทุก client ที่ subscribe
        WSM->>CC: JSON payload ผ่าน WS
    end
    API-->>D: 200 OK (REST response)
    CC->>CC: อัปเดตการ์ดคนขับ real-time<br/>(ไม่ต้องรีเฟรช)

    Note over D,CC: latency วัดจริง (1 รอบ) ~1063ms จาก driver ส่ง event<br/>ถึง control-center เห็นผล — เข้าเกณฑ์ ≤2s แต่ยังไม่ได้วัดซ้ำ ≥10 ครั้ง
```

### 5.2 Operator ส่งข้อความ → push ถึงคนขับที่ระบุผ่าน WS

```mermaid
sequenceDiagram
    participant OP as Operator<br/>(Control Center)
    participant API as Backend API<br/>(POST /api/drivers/{id}/message)
    participant WSM as DriverConnectionManager
    participant D as Driver Browser<br/>(subscribed, useDriverMessageSocket.ts)

    OP->>API: POST /api/drivers/{driver_id}/message<br/>{message, severity}
    API->>WSM: is_online(driver_id) ?

    alt คนขับ online (มี socket ใน set)
        API->>WSM: send_to_driver(driver_id, payload)
        WSM->>D: ส่งข้อความผ่าน WS /api/ws/driver
        D->>D: แสดงข้อความ/แจ้งเตือนบนหน้าจอ
        WSM-->>API: True (ส่งสำเร็จอย่างน้อย 1 socket)
        API-->>OP: 200 OK {delivered: true}
    else คนขับ offline (ไม่มี socket)
        WSM-->>API: False
        API-->>OP: 200 OK {delivered: false}
        OP->>OP: UI แจ้งว่าส่งไม่สำเร็จ
    end
```

---

## 6. Deployment Topology

สถาปัตยกรรมเดียวกับหัวข้อ 1-4 แต่ deploy จริงกระจายเป็น 3 platform — รายละเอียดเต็มดูที่ [`_Documents/deployment.md`](../_Documents/deployment.md)

```mermaid
flowchart LR
    subgraph Vercel["Vercel"]
        direction TB
        V1["driver-client<br/>(Vercel project แยก)"]
        V2["control-center<br/>(Vercel project แยก)"]
    end

    subgraph Render["Render"]
        R1["backend<br/>(Docker, Dockerfile)<br/>รัน alembic upgrade head<br/>ก่อน uvicorn ทุกครั้งที่ start"]
    end

    subgraph Neon["Neon"]
        N1[("PostgreSQL + pgvector<br/>(instance เดียวกับ dev)")]
    end

    V1 -- "HTTPS (REST) + WSS<br/>NEXT_PUBLIC_API_URL" --> R1
    V2 -- "HTTPS (REST) + WSS<br/>NEXT_PUBLIC_API_URL" --> R1
    R1 -- "DATABASE_URL<br/>postgresql+psycopg://..." --> N1
```

**ลำดับ deploy ที่ถูกต้อง** (ตาม deployment.md § 1): Neon (มีอยู่แล้ว) → Backend บน Render (ต้องมาก่อนเพื่อได้ URL จริง) → Driver Client บน Vercel → Control Center บน Vercel → ย้อนกลับไปอัปเดต `CORS_ORIGINS` บน Render ให้เป็นโดเมน Vercel จริง

⚠️ **ไม่มีตัวแปร `NEXT_PUBLIC_WS_URL` แยกต่างหาก** — client (`useControlCenterSocket.ts`, `useDriverMessageSocket.ts`) แปลง `NEXT_PUBLIC_API_URL` เป็น `wss://` เองที่ runtime ตั้งค่าตัวแปรเดียวพอ (ดู deployment.md § 3.2)

⚠️ **Render free tier มี cold start** — service sleep หลังไม่มี request 15 นาที ใช้เวลาปลุก 30-60 วินาที ต้องเปิด `/api/health` ล่วงหน้า 1-2 นาทีก่อน demo จริง (ไม่กระทบ NFR latency ≤2s เพราะ NFR วัดตอนระบบ warm)

✅ **มี `docker-compose.yml`** ที่ root สำหรับรันทั้งระบบแบบ one-command ในเครื่อง local (`docker compose up --build`) ครบ **5 service**: `redis` (pub/sub backplane, optional), `db` (Postgres+pgvector pg18), `backend`, `driver-client`, `control-center` พร้อม named volume `driveguard_pgdata` ที่ persist ข้อมูลข้าม `down`/`up` (ทดสอบจริงแล้ว) — `backend` service ตั้ง `REDIS_URL: redis://redis:6379/0` ให้อัตโนมัติ (ดู[หัวข้อ 4.1](#41-redis-pubsub-backplane-optional)) — production ยังใช้ Neon แทน service `db` นี้ (ตั้ง `DATABASE_URL` ชี้ไป Neon) และยังไม่ได้ตั้ง `REDIS_URL` บน Render (รันแบบ local-only)

---

## 7. ช่องว่างที่ยังไม่มีหลักฐานยืนยัน (⚠️ Known Gaps)

- ⚠️ **Latency ของ WS broadcast วัดเพียง 1 รอบ** (~1063ms) ยังไม่ได้ทดสอบซ้ำ ≥10 ครั้งตามเกณฑ์ NFR-1 (≤2 วินาที) ที่ระบุใน SRS — ค่าเฉลี่ย/ค่าเบี่ยงเบนมาตรฐานจริงยังไม่มีข้อมูล
- ⚠️ **ไม่มี load test / stress test** สำหรับจำนวน WebSocket connection พร้อมกัน (เช่น หลายคนขับ + หลาย operator เชื่อมต่อพร้อมกันกี่ราย backend/Render free tier จะรับไหว) — ยังไม่เคยทดสอบ รวมถึงยังไม่เคยทดสอบ Redis pub/sub backplane ภายใต้ multi-worker จริง (มีแค่ code path ที่ implement ไว้ ยังไม่มี load test ยืนยันว่า broadcast latency ข้าม instance ยังอยู่ในเกณฑ์เดิมหรือไม่)
- ⚠️ **head_pose_value ในตาราง `events` มีคอลัมน์แต่ไม่เคยถูกบันทึกค่าจริง** — ไดอะแกรมและ payload ในเอกสารนี้แสดงตามโครงสร้างจริงของโค้ด ไม่ได้หมายความว่า head pose detection ทำงานแล้ว
- ⚠️ **ยังไม่มีการวัด resource usage จริง** (CPU/memory ของ backend บน Render, ขนาด connection pool ที่เหมาะสมบน Neon free tier) เกินกว่าคำอธิบายเชิงทฤษฎีใน deployment.md § 4

> **หมายเหตุ:** `backend/tests/` เดิมเคยว่างเปล่า — ปัจจุบันมี automated test suite แล้ว (pytest 52 เคสฝั่ง backend, Vitest 26 เคสฝั่ง `driver-client`, Playwright E2E 16 เคส รวม 94 เคส) รายละเอียดครบถ้วนดูที่ [11-Test-Scripts-and-Results.md](./11-Test-Scripts-and-Results.md) § 1 — จุดนี้จึงไม่ใช่ known gap ของสถาปัตยกรรมอีกต่อไป

---

**เอกสารอ้างอิง:** [README.md § สถาปัตยกรรม](../README.md#สถาปัตยกรรม) | [README.md § API Endpoints สรุป](../README.md#api-endpoints-สรุป) | [deployment.md](../_Documents/deployment.md) | [06-Database-Design.md](./06-Database-Design.md) | [SRS.md](../_Documents/SRS.md)
