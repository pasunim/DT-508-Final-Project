# DT-508-Final-Project — DriveGuard

**DriveGuard** คือระบบตรวจจับความง่วง/หลับในของพนักงานขับรถแบบ real-time ผ่านกล้อง พัฒนาเป็นโปรเจกต์ปิดวิชา DT-508 (Final Project)

ระบบตรวจจับสัญญาณความง่วงจากใบหน้าคนขับ (ตาปิดนาน, หาว) ฝั่งเบราว์เซอร์ของคนขับเอง จำแนกระดับความรุนแรง แจ้งเตือนคนขับด้วยเสียง และบันทึกเหตุการณ์ลงฐานข้อมูลเพื่อให้ศูนย์ควบคุม (Control Center) ตรวจสอบย้อนหลังได้

> เอกสารเชิงธุรกิจ/ข้อกำหนด/แผนงานฉบับเต็มอยู่ใน [`_Documents/`](./_Documents) — README นี้อธิบาย **สถานะจริงของโค้ดในโปรเจกต์** ซึ่งบางส่วนต่างจากแผนตั้งต้นใน `_Documents` (ดูหัวข้อ [ความแตกต่างจากแผนเดิม](#ความแตกต่างจากแผนเดิม) ด้านล่าง)

---

## สารบัญ

- [ภาพรวมระบบ](#ภาพรวมระบบ)
- [สถาปัตยกรรม](#สถาปัตยกรรม)
- [โครงสร้าง Repository](#โครงสร้าง-repository)
- [Tech Stack](#tech-stack)
- [ฟีเจอร์ที่ใช้งานได้จริงตอนนี้](#ฟีเจอร์ที่ใช้งานได้จริงตอนนี้)
- [ความแตกต่างจากแผนเดิม](#ความแตกต่างจากแผนเดิม)
- [เริ่มต้นใช้งาน (Local Development)](#เริ่มต้นใช้งาน-local-development)
- [Environment Variables](#environment-variables)
- [Database & Migrations](#database--migrations)
- [Seed ข้อมูลเริ่มต้น](#seed-ข้อมูลเริ่มต้น)
- [API Endpoints สรุป](#api-endpoints-สรุป)
- [Deployment](#deployment)
- [เอกสารประกอบ](#เอกสารประกอบ)

---

## ภาพรวมระบบ

ระบบประกอบด้วย 3 ส่วนหลักในโมโนเรโป (monorepo) เดียว:

| ส่วน | เทคโนโลยี | หน้าที่ |
|---|---|---|
| [`driver-client/`](./driver-client) | Next.js 16 (App Router) | แอปฝั่งคนขับ — เข้าสู่ระบบ, เริ่ม/จบทริป, เปิดกล้องตรวจจับความง่วงแบบ real-time ในเบราว์เซอร์, ส่งเสียงเตือนเมื่อพบสัญญาณผิดปกติ |
| [`control-center/`](./control-center) | Next.js 16 (App Router) | แดชบอร์ดฝั่งศูนย์ควบคุม — ดูรายการคนขับ, จัดการข้อมูลคนขับ (CRUD), ดูประวัติเหตุการณ์ของคนขับแต่ละคน |
| [`backend/`](./backend) | FastAPI (Python) | REST API สำหรับ auth, จัดการคนขับ, ทริป, และบันทึก/ค้นหาเหตุการณ์ความง่วง เชื่อมต่อ PostgreSQL ผ่าน SQLAlchemy + Alembic |

**การไหลของข้อมูลหลัก (flow จริงที่ implement แล้ว):**

1. คนขับ login ด้วย email/password ที่ `driver-client` → ได้ JWT
2. กดเริ่มทริป → ถ้าคนขับคนนี้มีการลงทะเบียนใบหน้าไว้แล้ว (admin ลงทะเบียนผ่าน `control-center`) ระบบให้ยืนยันตัวตนด้วยใบหน้าก่อน (`face-api.js` สกัด descriptor 128 มิติในเบราว์เซอร์ แล้วส่งไปเทียบที่ `POST /api/drivers/{id}/face/verify`) — คนขับที่ยังไม่ได้ลงทะเบียนใบหน้าข้ามขั้นนี้ไปเลย
3. ยืนยันผ่านแล้ว (หรือไม่มีขั้นยืนยัน) → เรียก `POST /api/trips/start` → backend สร้าง/resume trip ผูกกับ `driver_id` จาก JWT → เบราว์เซอร์เปิดกล้อง เข้าสู่ช่วง **calibration ~3 วินาที** วัดค่า baseline EAR/pitch ของคนขับคนนั้น พร้อมตรวจ **liveness** (ต้องพบการกระพริบตาจริงอย่างน้อย 1 ครั้งในช่วงนี้ — ถ้าไม่พบเลยระบบจะปฏิเสธและจบทริปทันที กันเอารูปถ่ายมาหลอกกล้อง)
4. โมเดล `FaceLandmarker` (mediapipe tasks-vision, รันในเบราว์เซอร์ผ่าน WASM) จับจุด landmark บนใบหน้าทุกเฟรม
5. โค้ด client คำนวณ **EAR** (Eye Aspect Ratio), **MAR** (Mouth Aspect Ratio) และ **head pose (pitch ratio)** จาก landmark (หน้าผาก/จมูก/คาง) แล้วจำแนกระดับ `normal / watch / warn / critical` โดยหา**ระดับสูงสุดจากทุกสัญญาณพร้อมกัน** (หลับตานาน + หาว + สัปหงก ล้วนมีส่วนร่วม ไม่ใช่แค่สัญญาณแรกที่เจอ) รวมถึง escalate เป็น `critical` เองถ้าคนขับไม่ตอบสนองต่อ `warn` นาน > 8 วินาที — ถ้า admin เปิดใช้งาน rule model เสริม (TensorFlow.js) ไว้ ผลจากโมเดลจะยกระดับ severity ขึ้นอีกหนึ่งขั้นเมื่อมีสัญญาณสอดคล้องกัน
6. เมื่อระดับเปลี่ยนไปสูงกว่า `normal` → เล่นเสียงเตือน (beep ผ่าน Web Audio API) ทันทีในเครื่องคนขับ พร้อมส่ง event ไปบันทึกที่ backend (`POST /api/events`)
7. Backend บันทึก event ลง DB แล้ว **broadcast ทันทีผ่าน WebSocket** (`/api/ws/control-center`) ไปยังทุก client ของศูนย์ควบคุมที่ subscribe อยู่ — วัด latency จริงจาก driver ส่ง event ถึง control-center เห็นผล เฉลี่ย ~1063ms
8. Operator เปิด `control-center` เห็นการ์ดคนขับอัปเดตสีตาม severity **แบบ real-time โดยไม่ต้องรีเฟรช** และสามารถพิมพ์ข้อความ/เลือกระดับความสำคัญส่งกลับไปยังคนขับที่ระบุผ่าน WebSocket อีกช่องหนึ่ง (`/api/ws/driver`) — ถ้าคนขับ offline ระบบแจ้งว่าส่งไม่สำเร็จ
9. กดจบทริป (`POST /api/trips/{id}/end`)
10. Operator/Admin ดูสรุปสถิติรายคนขับ/ทริป และ export เหตุการณ์เป็น CSV หรือรายงานสรุปเป็น PDF ได้ที่หน้า `/reports`

---

## สถาปัตยกรรม

```
┌─────────────────────────┐        ┌─────────────────────────┐
│  driver-client          │        │  control-center         │
│  (Next.js 16)           │        │  (Next.js 16)           │
│  - Login (JWT)          │        │  - Login (JWT)          │
│  - Face verify          │        │  - Driver grid (WS live)│
│    (face-api.js, WASM)  │        │  - Driver detail +      │
│  - Camera + mediapipe   │        │    event history        │
│    FaceLandmarker (WASM)│        │  - Driver CRUD (admin)  │
│  - EAR/MAR + calibration│        │  - ลงทะเบียน/ลบใบหน้า     │
│  - Rule model เสริม (TFJS)│      │    (face-api.js)         │
│  - Beep alert (WebAudio)│        │  - ส่งข้อความถึงคนขับ (WS) │
│  - รับข้อความจาก operator│        │  - Reports (CSV/PDF)    │
│    ผ่าน WS               │        │  - Rule Model upload/   │
└──────────┬───────────────┘        │    activate (TFJS)     │
           │  REST + WS (JWT)       └──────────┬───────────────┘
           │                                    │  REST + WS (JWT)
           ▼                                    ▼
┌────────────────────────────────────────────────────────────┐
│  backend (FastAPI)                                          │
│  api/: auth · drivers (รวม face enroll/verify) · trips ·    │
│        events · reports · rule_models                       │
│  core/ws_manager.py: ControlCenterManager (broadcast) +     │
│        DriverConnectionManager (per-driver, multi-tab)      │
│  WS /api/ws/control-center · WS /api/ws/driver               │
│  services/: auth_service · driver_service · trip_service ·  │
│             event_service · report_service · rule_model_* · │
│             face_embedding_service                          │
│  core/: config (env) · security (JWT/bcrypt) · db           │
└───────────────────────┬──────────────────────────────────────┘
                         ▼
              ┌───────────────────────┐
              │  PostgreSQL           │
              │  + pgvector extension │
              │  (เก็บ face embedding   │
              │   128 มิติ, เทียบด้วย    │
              │   euclidean distance) │
              └───────────────────────┘
```

การสื่อสาร real-time (event ใหม่ → dashboard, ข้อความ operator → คนขับ) ใช้ **WebSocket จริงแล้ว** ทั้งสองทิศทาง ส่วนคำสั่งอื่น (login, CRUD, เริ่ม/จบทริป, บันทึก event, reports) ยังใช้ REST ตามปกติ — ดูรายละเอียดในหัวข้อ [ความแตกต่างจากแผนเดิม](#ความแตกต่างจากแผนเดิม)

---

## โครงสร้าง Repository

```
Final-Project/
├── _Documents/              # BRD, SRS, requirement, planning, development-plan, deployment
├── backend/                 # FastAPI service
│   ├── app/
│   │   ├── api/              # auth.py, drivers.py (รวม face enroll/verify), trips.py, events.py (รวม WS routes), reports.py, rule_models.py
│   │   ├── services/         # auth_service, driver_service, trip_service, event_service, report_service, rule_model_service, face_embedding_service
│   │   ├── models/           # SQLAlchemy: user, driver, trip, event, face_embedding, rule_model
│   │   ├── schemas/          # Pydantic request/response schemas (รวม face_embedding.py)
│   │   ├── core/             # config.py, security.py, db.py, deps.py, ws_manager.py (connection managers)
│   │   ├── assets/fonts/     # Noto Sans Thai bundle สำหรับ PDF export
│   │   ├── seed.py           # สร้างบัญชี admin/operator ตัวอย่าง
│   │   └── main.py           # FastAPI app + CORS + /api/health
│   ├── alembic/               # DB migrations
│   ├── tests/                 # (ยังไม่มี test จริง)
│   ├── requirements.txt
│   └── Dockerfile
├── driver-client/             # Next.js — แอปฝั่งคนขับ
│   ├── public/face-models/     # face-api.js weights (self-host, tiny_face_detector/landmark68/recognition)
│   └── src/
│       ├── app/                # page.tsx, layout.tsx
│       ├── components/         # DriverScreen, FaceVerifyScreen, ApiStatus, ThemeToggle ฯลฯ
│       └── lib/                 # drowsiness.ts, useFaceLandmarker.ts, useFaceRecognition.ts, useRuleModel.ts, useCalibration.ts, beep.ts, useDriverMessageSocket.ts, api.ts
├── control-center/             # Next.js — แดชบอร์ดศูนย์ควบคุม
│   ├── public/face-models/     # face-api.js weights (self-host เหมือน driver-client)
│   └── src/
│       ├── app/                 # page.tsx (grid), drivers/ (manage), drivers/[id]/ (detail), reports/, rule-models/, login/
│       ├── components/          # DriverGrid, DriverDetail, DriverManager, FaceCapture, RuleModelManager, ReportsView, LoginForm ฯลฯ
│       └── lib/                  # api.ts, useControlCenterSocket.ts, useFaceRecognition.ts, mock-data.ts, useAuthGuard.ts
└── README.md
```

---

## Tech Stack

| Layer | เทคโนโลยีที่ใช้จริง |
|---|---|
| Frontend (ทั้งสองแอป) | Next.js 16 (App Router), React 19, TypeScript, Bootstrap 5 |
| Face landmark detection | `@mediapipe/tasks-vision` (`FaceLandmarker`, รันฝั่ง client ผ่าน WASM/GPU delegate) — ใช้คำนวณ EAR/MAR ระหว่างขับ |
| Face verification/identity | `face-api.js` (TinyFaceDetector + FaceLandmark68 + FaceRecognitionNet, self-host weights ใน `public/face-models/`) — สกัด descriptor 128 มิติในเบราว์เซอร์ทั้งฝั่งลงทะเบียน (control-center) และยืนยันตัวตน (driver-client) เทียบด้วย euclidean distance ฝั่ง backend (threshold 0.6) |
| Drowsiness logic | คำนวณ EAR/MAR/head pose (pitch ratio) เองใน `driver-client/src/lib/drowsiness.ts` — ไม่มี ML model แยกต่างหาก รวมสัญญาณทั้งหมดด้วยตรรกะ "หาค่า severity สูงสุด" |
| Rule model เสริม (TFJS) | `@tensorflow/tfjs` โหลด Teachable Machine model ที่ admin เปิดใช้งานผ่าน custom IOHandler ที่แนบ JWT ได้ (`useRuleModel.ts`) รันคู่กับ EAR/MAR ทุก ~500ms ผลลัพธ์ใช้ยกระดับ severity ขึ้นหนึ่งขั้น ไม่ใช้แทนที่ ถ้าไม่มีโมเดล active จะ fallback เหลือ EAR/MAR เงียบๆ |
| เสียงแจ้งเตือน | Web Audio API (`AudioContext` + `OscillatorNode`) — เสียง beep ไม่ใช่เสียงพูด |
| Real-time | WebSocket (`app/core/ws_manager.py`) — แยก channel `control-center` (broadcast) กับ `driver` (per-driver, multi-tab) พร้อม auto-reconnect (exponential backoff) ทั้งสองฝั่ง client |
| Backend | FastAPI (Python 3.11+), Uvicorn |
| ORM / Migration | SQLAlchemy 2.0, Alembic |
| Database | PostgreSQL 15+ พร้อม extension `pgvector` — เก็บ face embedding 128 มิติต่อคนขับ 1 ชุดล่าสุด |
| Auth | JWT (`pyjwt`) + `bcrypt` password hashing |
| Reporting | `reportlab` (PDF, ฟอนต์ Noto Sans Thai bundle เอง) + `csv` มาตรฐานของ Python (CSV) |
| Deployment (แผน) | Backend → Docker/Render, Frontend → Vercel, DB → Neon (ดู [`_Documents/deployment.md`](./_Documents/deployment.md)) |

---

## ฟีเจอร์ที่ใช้งานได้จริงตอนนี้

### Backend (FastAPI)
- Login ด้วย email/password ออก JWT (`POST /api/auth/login`)
- จัดการคนขับแบบ CRUD พร้อมผูกบัญชี login (`/api/drivers/*`, admin only สำหรับ create/delete/reset password)
- ลงทะเบียน/ลบ/ยืนยันใบหน้าคนขับ (`/api/drivers/{id}/face`, `/api/drivers/{id}/face/verify`) — รับเฉพาะ face descriptor 128 มิติที่คำนวณเสร็จแล้วฝั่ง browser ไม่รับ/ไม่เก็บภาพดิบ เทียบด้วย euclidean distance (threshold 0.6)
- เริ่ม/จบทริป พร้อม logic resume ทริปที่ยังไม่จบอัตโนมัติ (`/api/trips/*`)
- บันทึกและค้นหาเหตุการณ์ความง่วง พร้อม filter ตาม driver/trip/severity/ช่วงเวลา (`/api/events`)
- **WebSocket connection manager** (`ws_manager.py`) — broadcast เหตุการณ์ใหม่ไปยัง control-center ทุกตัวที่ subscribe อยู่ทันทีที่บันทึก event (`WS /api/ws/control-center`) และส่งข้อความจาก operator ถึงคนขับที่ระบุแบบ real-time (`WS /api/ws/driver`)
- ส่งข้อความ/แจ้งเตือนจาก operator ถึงคนขับ พร้อมแจ้งผลถ้าคนขับ offline (`POST /api/drivers/{id}/message`)
- รายงานสรุปสถิติรายคนขับ/ทริป + export CSV/PDF (`/api/reports/*`)
- อัปโหลด/สลับใช้งาน rule model เสริม (`/api/rule-models/*`) — upload, activate/deactivate, serve model.json/weights.bin ให้ client ดึงไปใช้
- Health check เชื่อมต่อฐานข้อมูล (`GET /api/health`)

### Driver Client
- Login ด้วย email/password
- ยืนยันตัวตนด้วยใบหน้าก่อนเริ่มทริป (2FA คู่กับ login) — เฉพาะคนขับที่ admin ลงทะเบียนใบหน้าไว้แล้วเท่านั้น คนขับที่ยังไม่ลงทะเบียนข้ามขั้นนี้ไปเลย
- เริ่ม/จบทริป
- เปิดกล้อง → ตรวจจับใบหน้าแบบ real-time ด้วย mediapipe FaceLandmarker
- Calibration ค่า baseline EAR และ head pose (pitch) พื้นฐานต่อคนขับ (3 วินาทีก่อนเริ่มตรวจจับจริง เพื่อลด false positive จากรูปทรงตาที่ต่างกัน) พร้อม **liveness check** ในช่วงเดียวกัน — ต้องพบการกระพริบตาจริงอย่างน้อย 1 ครั้ง ไม่งั้นปฏิเสธการเริ่มทริป (กันเอารูปถ่ายมาหลอกกล้อง)
- คำนวณ EAR (ตาปิดนาน), MAR (หาว) และ head pose (สัปหงก/ก้มหน้า) แบบต่อเนื่อง จำแนกระดับ `watch / warn / critical` จากสัญญาณที่รุนแรงที่สุดในบรรดาทั้งหมด พร้อม escalate เป็น `critical` เองถ้าไม่ตอบสนองต่อ `warn` เกิน 8 วินาที
- รัน rule model เสริม (TensorFlow.js, ถ้า admin เปิดใช้งานไว้) คู่กับ EAR/MAR เพื่อยกระดับ severity เมื่อมีสัญญาณสอดคล้องกัน — ไม่มีผลถ้าไม่มีโมเดล active
- แจ้งเตือนด้วยเสียง beep ทันทีที่ระดับเปลี่ยน พร้อมส่ง event ไปบันทึกที่ backend
- รับข้อความ/เสียงเตือนจาก operator แบบ real-time ผ่าน WebSocket (`useDriverMessageSocket.ts`) พร้อม auto-reconnect

### Control Center
- Login ด้วย email/password
- ดูรายชื่อคนขับทั้งหมดแบบ grid พร้อมสี/สถานะล่าสุด **อัปเดตแบบ real-time ผ่าน WebSocket** (ไม่ต้องกดรีเฟรช) พร้อมตัวบ่งชี้สถานะการเชื่อมต่อและ auto-reconnect
- ดูรายละเอียดคนขับรายบุคคล + ประวัติเหตุการณ์ (มี pagination)
- จัดการคนขับ (เพิ่ม/ลบ/ผูกบัญชี login/รีเซ็ตรหัสผ่าน) — เฉพาะ admin
- ลงทะเบียน/ลบใบหน้าคนขับ (`FaceCapture.tsx`, ใช้ face-api.js ถ่ายภาพผ่านกล้อง สกัด descriptor ในเบราว์เซอร์) — เฉพาะ admin
- ส่งข้อความ/ระดับความสำคัญกลับไปยังคนขับที่ระบุ พร้อมแจ้งผลถ้าคนขับ offline
- ดูสรุปสถิติรายคนขับ/ทริป และ export CSV (event history) / PDF (สรุปรายคนขับ) ที่หน้า `/reports`
- หน้าอัปโหลด/เปิด-ปิดใช้งาน rule model เสริม (`/rule-models`, `RuleModelManager.tsx`) — เฉพาะ admin

---

## ความแตกต่างจากแผนเดิม

เอกสารใน `_Documents/` (BRD, SRS, requirement, planning, development-plan) ร่างขึ้นก่อนเริ่มพัฒนาและวางขอบเขตไว้กว้างกว่าที่ implement จริงในปัจจุบัน ตารางนี้สรุปสิ่งที่ **เอกสารระบุไว้แต่ยังไม่ได้ทำ** เทียบกับสิ่งที่ทำจริง เพื่อไม่ให้เข้าใจผิดว่าโค้ดตรงกับแผน 100%:

| หัวข้อ | แผนเดิมใน `_Documents` | สถานะจริงในโค้ด |
|---|---|---|
| การยืนยันตัวตนคนขับ | ยืนยันด้วยใบหน้า (DeepFace + pgvector nearest-neighbor) ก่อนเริ่มทริป | **ทำแล้ว (implement ต่างจากแผน)** — ยืนยันด้วย login (JWT) เป็นหลัก แล้วเสริมด้วยใบหน้าเป็น 2FA ก่อนเริ่มทริป (เฉพาะคนขับที่ลงทะเบียนไว้) ใช้ `face-api.js` (TinyFaceDetector + FaceLandmark68 + FaceRecognitionNet) สกัด descriptor 128 มิติฝั่ง browser แทน DeepFace เทียบด้วย euclidean distance ต่อคนขับคนเดียว (ไม่ใช่ nearest-neighbor ค้นทั้งฐานข้อมูล เพราะรู้ driver_id จาก JWT อยู่แล้ว) — เก็บ embedding ใน `pgvector` จริง |
| การแจ้งเตือนคนขับ | พูดเตือนด้วย Web Speech API | **เปลี่ยนเป็น** เสียง beep ผ่าน Web Audio API (ตัดสินใจแล้ว ไม่ใช่งานค้าง) |
| การส่งเหตุการณ์ไปศูนย์ควบคุม | WebSocket (`WS /ws/detection/{trip_id}`, `WS /ws/control-center`) แจ้งเตือนภายใน ≤ 2 วินาที | **ทำแล้ว** — event ยังส่งผ่าน REST (`POST /api/events`) แต่ backend broadcast ต่อทันทีผ่าน `WS /api/ws/control-center`; วัด latency จริงได้ ~1063ms (< 2 วิ, ทดสอบ 1 รอบ ควรวัดซ้ำให้ครบ ≥10 ครั้งตามเกณฑ์เดิม) |
| การตรวจจับสัปหงก (head pose) | คำนวณมุมก้ม/เอียงศีรษะร่วมกับ EAR/MAR | **ทำแล้ว** — คำนวณ pitch ratio จาก landmark หน้าผาก/จมูก/คาง (`computePitchRatio()`) ปรับ baseline ต่อคนขับผ่าน calibration เหมือน EAR รวมเข้ากับ severity logic จริง และบันทึกค่าลง `events.head_pose_value` แล้ว (ไม่ใช่ `NULL` เสมอแบบเดิม) |
| Rule Model เสริม (Teachable Machine → TensorFlow.js) | อัปโหลด/สลับใช้งานโมเดลเสริมได้ | **ทำแล้ว** — backend (`/api/rule-models/*`: upload, activate/deactivate, serve model.json/weights.bin) + admin UI (`RuleModelManager.tsx` ที่ `/rule-models`) + driver-client โหลดโมเดล active มารัน inference จริงคู่กับ EAR/MAR ผ่าน custom TFJS IOHandler ที่แนบ JWT ได้ (`useRuleModel.ts`) ผลใช้ยกระดับ severity ไม่ใช่แทนที่ |
| ส่งข้อความ/เสียงเตือนกลับจาก operator ถึงคนขับ | มี UI ให้ operator ตอบกลับคนขับที่ระบุ | **ทำแล้ว** — ส่งผ่าน `POST /api/drivers/{id}/message` แล้ว backend push ผ่าน `WS /api/ws/driver` ถึงคนขับทันที ถ้า offline จะแจ้ง `delivered: false` |
| รายงานสรุปสถิติ + Export CSV/PDF | มีหน้าสรุปสถิติต่อคนขับ/ทริป ส่งออกรายงานได้ | **ทำแล้ว** — หน้า `/reports` เรียก `GET /api/reports/drivers/summary`, export `GET /api/reports/events.csv` และ `GET /api/reports/drivers/summary.pdf` (reportlab + ฟอนต์ Noto Sans Thai bundle เอง) |
| Liveness check (กันภาพนิ่ง/สวมรอย) | ตรวจจับการกระพริบตาเพื่อยืนยันว่าเป็นคนจริง | **ทำแล้ว** — implement เป็นส่วนหนึ่งของ calibration (ไม่ใช่ของ face verify โดยตรง) ต้องตรวจพบ EAR ตกต่ำกว่า 70% ของค่าเฉลี่ยที่เก็บมาอย่างน้อย 1 ครั้งภายในช่วง calibration ~3 วิ ถ้าไม่พบเลยระบบปฏิเสธและจบทริปที่สร้างไว้ทันที พร้อมข้อความแจ้งเหตุผล |
| Docker Compose (local dev แบบ one-command) | `docker-compose.yml` รัน Postgres+pgvector+backend พร้อมกัน | **ยังไม่มี** — มีเฉพาะ `backend/Dockerfile` สำหรับ deploy backend เดี่ยวๆ ต้องต่อฐานข้อมูลภายนอก (เช่น Neon) เอง ไม่มี Dockerfile ให้ frontend สองแอป |
| Automated tests | Unit test สำหรับ EAR/MAR และ backend endpoints | **มีบางส่วน** — มี unit test แยกสำหรับ logic escalation (`shouldEscalateNoResponse`) ใน drowsiness.ts แต่ยังไม่ครอบคลุม EAR/MAR หลักและ backend endpoints; โฟลเดอร์ `backend/tests/` ยังว่างเปล่า |

**สิ่งที่ทำเกินแผนเดิม:**
- Calibration ค่า EAR พื้นฐานต่อคนขับก่อนเริ่มตรวจจับ (`useCalibration.ts`) เพื่อลด false positive จากรูปทรงดวงตาที่ต่างกันในแต่ละคน
- Driver self-login + reset password (แทนที่การเลือกคนขับจาก dropdown แบบเดิม) ทดแทนการยังไม่มี face verification/email service
- No-response escalation (`shouldEscalateNoResponse()`) — ยกระดับเป็น `critical` เองถ้าคนขับไม่ตอบสนองต่อ `warn` เกิน 8 วินาที
- Pagination ประวัติเหตุการณ์ในหน้า `DriverDetail.tsx`
- Theme switcher (สว่าง/มืด/ระบบ) และปรับ responsive สำหรับมือถือ (driver-client)

ดูรายละเอียดเต็มเทียบรายข้อ requirement ที่ [`_Documents/requirement.md` § สถานะการพัฒนาจริงเทียบรายข้อ](./_Documents/requirement.md#สถานะการพัฒนาจริงเทียบรายข้อ)

---

## เริ่มต้นใช้งาน (Local Development)

### สิ่งที่ต้องมีก่อน

- Node.js 20+ และ npm
- Python 3.11+
- PostgreSQL 15+ พร้อม extension `pgvector` เปิดใช้งาน (หรือใช้ instance บนคลาวด์ เช่น [Neon](https://neon.tech) ที่มี pgvector ในตัว)

### 1) Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env
# แก้ DATABASE_URL ใน .env ให้ชี้ไปยัง PostgreSQL จริง
# รูปแบบ: postgresql+psycopg://user:password@host/dbname?sslmode=require

alembic upgrade head             # รัน migration ทั้งหมด
python -m app.seed                # สร้างบัญชี admin/operator ตัวอย่าง (ดูหัวข้อ Seed ด้านล่าง)

uvicorn app.main:app --reload --port 8000
```

ทดสอบว่า backend รันสำเร็จ:

```bash
curl http://localhost:8000/api/health
# → {"status":"ok","database":"connected"}
```

### 2) Driver Client

```bash
cd driver-client
npm install

# สร้าง .env.local แล้วตั้งค่า:
# NEXT_PUBLIC_API_URL=http://localhost:8000

npm run dev
# เปิด http://localhost:3000
```

### 3) Control Center

```bash
cd control-center
npm install

# สร้าง .env.local แล้วตั้งค่า:
# NEXT_PUBLIC_API_URL=http://localhost:8000

npm run dev -- --port 3002
# เปิด http://localhost:3002
```

> รัน driver-client และ control-center คนละพอร์ตกัน (ค่าเริ่มต้นของ `CORS_ORIGINS` ฝั่ง backend อนุญาต `http://localhost:3000` และ `http://localhost:3002` อยู่แล้ว — ดูหัวข้อถัดไป)

---

## Environment Variables

### `backend/.env`

| ตัวแปร | บังคับ | ค่าเริ่มต้น | คำอธิบาย |
|---|---|---|---|
| `DATABASE_URL` | ✅ | ไม่มี | connection string ของ PostgreSQL รูปแบบ `postgresql+psycopg://...` (ต้องใช้ driver `psycopg`) |
| `CORS_ORIGINS` | ❌ | `http://localhost:3000,http://localhost:3002` | รายชื่อ origin ที่อนุญาต คั่นด้วยคอมมา |
| `ENVIRONMENT` | ❌ | `development` | ตั้งเป็น `production` ตอน deploy จริง — ระบบจะ **fail closed ตอน startup** (raise `RuntimeError`) ถ้า `ENVIRONMENT=production` แต่ `JWT_SECRET` ยังเป็นค่า dev default (กันลืมตั้ง secret จริงตอน deploy ซึ่งจะทำให้ปลอม JWT admin ได้) |
| `JWT_SECRET` | ✅ ใน production (❌ ใน dev) | `dev-only-secret-change-me-in-production` | secret สำหรับเซ็น JWT — **ต้องเปลี่ยนก่อน deploy จริงเสมอ** (เช่น `openssl rand -hex 32`) |
| `JWT_ALGORITHM` | ❌ | `HS256` | อัลกอริทึมเซ็น JWT |
| `JWT_EXPIRE_MINUTES` | ❌ | `1440` (24 ชม.) | อายุของ token |

### `driver-client/.env.local` และ `control-center/.env.local`

| ตัวแปร | บังคับ | คำอธิบาย |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | ✅ | URL ของ backend API เช่น `http://localhost:8000` หรือ URL production |

---

## Database & Migrations

> ดูรายละเอียดเต็ม (ER diagram, ความสัมพันธ์, data dictionary รายคอลัมน์) ที่ [`_Documents/database-design.md`](./_Documents/database-design.md)

Schema ปัจจุบัน (จัดการผ่าน Alembic):

| ตาราง | คำอธิบาย |
|---|---|
| `users` | บัญชี login (`email`, `password_hash`, `role`: admin/operator/driver, `driver_id` ผูกกับคนขับถ้าเป็น role driver) |
| `drivers` | ข้อมูลคนขับ (`name`, `license_no`, `consent_given_at`) |
| `trips` | ทริปของคนขับแต่ละคน (`started_at`, `ended_at`) |
| `events` | เหตุการณ์ความง่วงต่อทริป (`severity`, `ear_value`, `mar_value`, `head_pose_value`) |
| `face_embeddings` | face descriptor 128 มิติต่อคนขับ 1 ชุดล่าสุด (`embedding` เป็น `pgvector`) ใช้สำหรับลงทะเบียน/ยืนยันตัวตนด้วยใบหน้า |
| `rule_models` | โมเดลเสริมที่อัปโหลดได้ (`name`, `model_json`, `weights_bin`, `is_active`) — ใช้งานได้ครบทั้ง backend, admin UI และ driver-client |

รันคำสั่งต่อไปนี้จากโฟลเดอร์ `backend/` (เปิด virtualenv ก่อน):

```bash
alembic upgrade head          # อัปเดตฐานข้อมูลให้เป็นเวอร์ชันล่าสุด
alembic revision --autogenerate -m "คำอธิบายการเปลี่ยนแปลง"   # สร้าง migration ใหม่หลังแก้ model
```

---

## Seed ข้อมูลเริ่มต้น

```bash
cd backend
python -m app.seed
```

สร้างบัญชีตัวอย่าง (idempotent — รันซ้ำได้โดยไม่สร้างซ้ำ):

| Email | Password | Role |
|---|---|---|
| `admin@driveguard.app` | `admin123` | admin |
| `operator@driveguard.app` | `operator123` | operator |

> **หมายเหตุ:** ไม่มีการ seed บัญชีคนขับ (role `driver`) — ต้องสร้างผ่าน Control Center (`DriverManager`) ในฐานะ admin ก่อน จึงจะมีบัญชีให้ล็อกอินที่ `driver-client` ได้

---

## API Endpoints สรุป

Base path: `/api`

| Method | Path | คำอธิบาย | Auth |
|---|---|---|---|
| GET | `/health` | ตรวจสอบสถานะเชื่อมต่อฐานข้อมูล | ไม่ต้อง |
| POST | `/auth/login` | เข้าสู่ระบบ (email/password) → JWT | ไม่ต้อง |
| GET | `/drivers` | รายชื่อคนขับทั้งหมด | ต้อง login |
| POST | `/drivers` | สร้างคนขับใหม่ + บัญชี login | admin |
| GET | `/drivers/{driver_id}` | ข้อมูลคนขับรายคน | ต้อง login |
| DELETE | `/drivers/{driver_id}` | ลบคนขับ (cascade ลบบัญชี login) | admin |
| POST | `/drivers/{driver_id}/account` | ผูกบัญชี login ย้อนหลังให้คนขับที่ยังไม่มี | admin |
| POST | `/drivers/{driver_id}/reset-password` | รีเซ็ตรหัสผ่านคนขับ | admin |
| POST | `/drivers/{driver_id}/face` | ลงทะเบียน/แทนที่ face embedding ของคนขับ (รับ descriptor 128 มิติเท่านั้น) | admin |
| DELETE | `/drivers/{driver_id}/face` | ลบข้อมูลใบหน้าของคนขับ | admin |
| POST | `/drivers/{driver_id}/face/verify` | เทียบ descriptor ที่ส่งมากับที่ลงทะเบียนไว้ ก่อนเริ่มทริป | ต้อง login (driver เจ้าของบัญชีเท่านั้น) |
| POST | `/trips/start` | เริ่มทริปใหม่ (หรือ resume ทริปที่ยังไม่จบ) | ต้อง login |
| POST | `/trips/{trip_id}/end` | จบทริป | ต้อง login |
| POST | `/events` | บันทึกเหตุการณ์ความง่วง (broadcast ต่อผ่าน WS ทันที) — ถ้า caller เป็น driver ต้องเป็นเจ้าของทริปนั้นเท่านั้น (403 ถ้าไม่ใช่ กัน IDOR/ปลอม event ใส่ทริปคนอื่น) | ต้อง login |
| GET | `/events` | ค้นหาเหตุการณ์ (filter: `driver_id`, `trip_id`, `severity`, `date_from`, `date_to`) | operator/admin เท่านั้น (กัน driver ดูเหตุการณ์คนขับคนอื่นผ่าน `?driver_id=`) |
| POST | `/drivers/{driver_id}/message` | Operator ส่งข้อความ/ระดับความสำคัญถึงคนขับ (push ผ่าน WS ทันที, แจ้ง `delivered: false` ถ้า offline) | operator/admin |
| GET | `/reports/drivers/summary` | สรุปสถิติรายคนขับ (จำนวนทริป/เหตุการณ์แต่ละ severity) | operator/admin |
| GET | `/reports/drivers/summary.pdf` | Export รายงานสรุปรายคนขับเป็น PDF | operator/admin |
| GET | `/reports/events.csv` | Export เหตุการณ์ทั้งหมด (ตาม filter เดียวกับ `/events`) เป็น CSV | operator/admin |
| GET | `/rule-models` | รายชื่อ rule model ที่อัปโหลดไว้ | ต้อง login |
| POST | `/rule-models` | อัปโหลด rule model ใหม่ (multipart: `name`, `model_json`, `weights`) | admin |
| POST | `/rule-models/{id}/activate` | เปิดใช้งาน rule model นี้ (ปิดตัวอื่นอัตโนมัติ) | admin |
| POST | `/rule-models/{id}/deactivate` | ปิดใช้งาน rule model นี้ | admin |
| GET | `/rule-models/active/model.json` | ให้ driver-client ดึง `model.json` ของโมเดลที่ active อยู่ | ต้อง login |
| GET | `/rule-models/active/weights.bin` | ให้ driver-client ดึงไฟล์ weights ของโมเดลที่ active อยู่ | ต้อง login |
| WS | `/ws/control-center` | Subscribe รับ event ใหม่แบบ real-time (JWT ผ่าน query param, เฉพาะ admin/operator) | ต้อง login |
| WS | `/ws/driver` | คนขับ subscribe รับข้อความจาก operator แบบ real-time (JWT ผ่าน query param, เฉพาะ driver เจ้าของ token) | ต้อง login |

---

## Deployment

แผน deploy แบบละเอียด (Render สำหรับ backend, Vercel สำหรับทั้งสองแอป frontend, Neon สำหรับฐานข้อมูล) อยู่ใน [`_Documents/deployment.md`](./_Documents/deployment.md) — ปัจจุบันมีเฉพาะ `backend/Dockerfile` พร้อมใช้งาน ยังไม่มี Dockerfile หรือ `docker-compose.yml` สำหรับรันทั้งระบบพร้อมกันแบบ one-command

---

## เอกสารประกอบ

| เอกสาร | เนื้อหา |
|---|---|
| [`_Documents/BRD.md`](./_Documents/BRD.md) | Business Requirements Document — ที่มาของปัญหา เป้าหมายเชิงธุรกิจ ผู้มีส่วนได้ส่วนเสีย |
| [`_Documents/SRS.md`](./_Documents/SRS.md) | Software Requirements Specification — ข้อกำหนดเชิงเทคนิคแบบละเอียด (FR/NFR) |
| [`_Documents/requirement.md`](./_Documents/requirement.md) | รายการ requirement แบบตรวจสอบได้ พร้อม priority (P0/P1/P2) และ acceptance criteria |
| [`_Documents/planning.md`](./_Documents/planning.md) | แผนพัฒนารายสัปดาห์ (8 สัปดาห์), milestone, risk & contingency |
| [`_Documents/development-plan.md`](./_Documents/development-plan.md) | แผนระดับ technical/ticket พร้อม task breakdown และ sprint plan |
| [`_Documents/database-design.md`](./_Documents/database-design.md) | โครงสร้างฐานข้อมูล (schema), ER diagram, ความสัมพันธ์ระหว่างตาราง, และ data dictionary |
| [`_Documents/test-plan.md`](./_Documents/test-plan.md) | Test scenario/test case แบบละเอียด พร้อม test data และ traceability matrix ไปยัง REQ-ID |
| [`_Documents/deployment.md`](./_Documents/deployment.md) | คู่มือ deploy ไปยัง Render/Vercel/Neon |

> เอกสารทั้งหมดข้างต้นมีหมายเหตุ **"สถานะการพัฒนาจริง"** กำกับไว้ในแต่ละไฟล์ เพื่อระบุว่าส่วนใดของแผนได้ implement แล้วและส่วนใดยังไม่ได้ทำ ให้ยึดหัวข้อ [ความแตกต่างจากแผนเดิม](#ความแตกต่างจากแผนเดิม) ในไฟล์นี้เป็นสรุปภาพรวม

---

## License

ดู [LICENSE](./LICENSE)
