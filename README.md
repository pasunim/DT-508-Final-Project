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
2. กดเริ่มทริป (`POST /api/trips/start`) → backend สร้าง/resume trip ผูกกับ `driver_id` จาก JWT
3. เบราว์เซอร์เปิดกล้อง → โมเดล `FaceLandmarker` (mediapipe tasks-vision, รันในเบราว์เซอร์ผ่าน WASM) จับจุด landmark บนใบหน้าทุกเฟรม
4. โค้ด client คำนวณ **EAR** (Eye Aspect Ratio) และ **MAR** (Mouth Aspect Ratio) จาก landmark แล้วจำแนกระดับ `normal / watch / warn / critical`
5. เมื่อระดับเปลี่ยนไปสูงกว่า `normal` → เล่นเสียงเตือน (beep ผ่าน Web Audio API) ทันทีในเครื่องคนขับ พร้อมส่ง event ไปบันทึกที่ backend (`POST /api/events`)
6. Operator/Admin เปิด `control-center` เพื่อดูรายชื่อคนขับและประวัติเหตุการณ์ (ดึงข้อมูลผ่าน REST — ดูหมายเหตุเรื่อง real-time ด้านล่าง)
7. กดจบทริป (`POST /api/trips/{id}/end`)

---

## สถาปัตยกรรม

```
┌─────────────────────────┐        ┌────────────────────────┐
│  driver-client          │        │  control-center        │
│  (Next.js 16)           │        │  (Next.js 16)          │
│  - Login (JWT)          │        │  - Login (JWT)         │
│  - Camera + mediapipe   │        │  - Driver grid/list    │
│    FaceLandmarker (WASM)│        │  - Driver detail +     │
│  - EAR/MAR + calibration│        │    event history       │
│  - Beep alert (WebAudio)│        │  - Driver CRUD (admin) │
└──────────┬──────────────┘        └──────────┬─────────────┘
           │  REST (fetch, JWT Bearer)        │  REST (fetch, JWT Bearer)
           ▼                                  ▼
┌───────────────────────────────────────────────────────┐
│  backend (FastAPI)                                    │
│  api/: auth · drivers · trips · events                │
│  services/: auth_service · driver_service ·           │
│             trip_service · event_service              │
│  core/: config (env) · security (JWT/bcrypt) · db     │
└───────────────────────┬───────────────────────────────┘
                         ▼
              ┌───────────────────────┐
              │  PostgreSQL           │
              │  + pgvector extension │
              │  (ติดตั้งแล้ว แต่ยังไม่มี     │
              │   โค้ดที่ใช้ค้นหา vector)  │
              └───────────────────────┘
```

การสื่อสารทั้งหมดในปัจจุบันเป็น **REST ล้วน (ไม่มี WebSocket)** — ดูรายละเอียดในหัวข้อ [ความแตกต่างจากแผนเดิม](#ความแตกต่างจากแผนเดิม)

---

## โครงสร้าง Repository

```
Final-Project/
├── _Documents/              # BRD, SRS, requirement, planning, development-plan, deployment
├── backend/                 # FastAPI service
│   ├── app/
│   │   ├── api/              # auth.py, drivers.py, trips.py, events.py
│   │   ├── services/         # auth_service, driver_service, trip_service, event_service
│   │   ├── models/           # SQLAlchemy: user, driver, trip, event, face_embedding, rule_model
│   │   ├── schemas/          # Pydantic request/response schemas
│   │   ├── core/             # config.py, security.py, db.py, deps.py
│   │   ├── seed.py           # สร้างบัญชี admin/operator ตัวอย่าง
│   │   └── main.py           # FastAPI app + CORS + /api/health
│   ├── alembic/               # DB migrations
│   ├── tests/                 # (ยังไม่มี test จริง)
│   ├── requirements.txt
│   └── Dockerfile
├── driver-client/             # Next.js — แอปฝั่งคนขับ
│   └── src/
│       ├── app/                # page.tsx, layout.tsx
│       ├── components/         # DriverScreen, ApiStatus, ThemeToggle ฯลฯ
│       └── lib/                 # drowsiness.ts, useFaceLandmarker.ts, useCalibration.ts, beep.ts, api.ts
├── control-center/             # Next.js — แดชบอร์ดศูนย์ควบคุม
│   └── src/
│       ├── app/                 # page.tsx (grid), drivers/ (manage), drivers/[id]/ (detail), login/
│       ├── components/          # DriverGrid, DriverDetail, DriverManager, LoginForm ฯลฯ
│       └── lib/                  # api.ts, mock-data.ts (ใช้เฉพาะ SEVERITY_CONFIG), useAuthGuard.ts
└── README.md
```

---

## Tech Stack

| Layer | เทคโนโลยีที่ใช้จริง |
|---|---|
| Frontend (ทั้งสองแอป) | Next.js 16 (App Router), React 19, TypeScript, Bootstrap 5 |
| Face landmark detection | `@mediapipe/tasks-vision` (`FaceLandmarker`, รันฝั่ง client ผ่าน WASM/GPU delegate) |
| Drowsiness logic | คำนวณ EAR/MAR เองใน `driver-client/src/lib/drowsiness.ts` — ไม่มี ML model แยกต่างหาก |
| เสียงแจ้งเตือน | Web Audio API (`AudioContext` + `OscillatorNode`) — เสียง beep ไม่ใช่เสียงพูด |
| Backend | FastAPI (Python 3.11+), Uvicorn |
| ORM / Migration | SQLAlchemy 2.0, Alembic |
| Database | PostgreSQL 15+ พร้อม extension `pgvector` (ติดตั้งไว้ล่วงหน้า ยังไม่ถูกใช้งานจริง) |
| Auth | JWT (`pyjwt`) + `bcrypt` password hashing |
| Deployment (แผน) | Backend → Docker/Render, Frontend → Vercel, DB → Neon (ดู [`_Documents/deployment.md`](./_Documents/deployment.md)) |

---

## ฟีเจอร์ที่ใช้งานได้จริงตอนนี้

### Backend (FastAPI)
- Login ด้วย email/password ออก JWT (`POST /api/auth/login`)
- จัดการคนขับแบบ CRUD พร้อมผูกบัญชี login (`/api/drivers/*`, admin only สำหรับ create/delete/reset password)
- เริ่ม/จบทริป พร้อม logic resume ทริปที่ยังไม่จบอัตโนมัติ (`/api/trips/*`)
- บันทึกและค้นหาเหตุการณ์ความง่วง พร้อม filter ตาม driver/trip/severity/ช่วงเวลา (`/api/events`)
- Health check เชื่อมต่อฐานข้อมูล (`GET /api/health`)

### Driver Client
- Login ด้วย email/password
- เริ่ม/จบทริป
- เปิดกล้อง → ตรวจจับใบหน้าแบบ real-time ด้วย mediapipe FaceLandmarker
- Calibration ค่า EAR พื้นฐานต่อคนขับ (3 วินาทีก่อนเริ่มตรวจจับจริง เพื่อลด false positive จากรูปทรงตาที่ต่างกัน)
- คำนวณ EAR (ตาปิดนาน) และ MAR (หาว) แบบต่อเนื่อง จำแนกระดับ `watch / warn / critical`
- แจ้งเตือนด้วยเสียง beep ทันทีที่ระดับเปลี่ยน พร้อมส่ง event ไปบันทึกที่ backend

### Control Center
- Login ด้วย email/password
- ดูรายชื่อคนขับทั้งหมดแบบ grid พร้อมสรุปจำนวน/ระดับความรุนแรงล่าสุดของเหตุการณ์ (ดึงจาก REST แล้วสรุปฝั่ง client)
- ดูรายละเอียดคนขับรายบุคคล + ประวัติเหตุการณ์
- จัดการคนขับ (เพิ่ม/ลบ/ผูกบัญชี login/รีเซ็ตรหัสผ่าน) — เฉพาะ admin
- รีเฟรชข้อมูลด้วยปุ่ม (ไม่ใช่ real-time push)

---

## ความแตกต่างจากแผนเดิม

เอกสารใน `_Documents/` (BRD, SRS, requirement, planning, development-plan) ร่างขึ้นก่อนเริ่มพัฒนาและวางขอบเขตไว้กว้างกว่าที่ implement จริงในปัจจุบัน ตารางนี้สรุปสิ่งที่ **เอกสารระบุไว้แต่ยังไม่ได้ทำ** เทียบกับสิ่งที่ทำจริง เพื่อไม่ให้เข้าใจผิดว่าโค้ดตรงกับแผน 100%:

| หัวข้อ | แผนเดิมใน `_Documents` | สถานะจริงในโค้ด |
|---|---|---|
| การยืนยันตัวตนคนขับ | ยืนยันด้วยใบหน้า (DeepFace + pgvector nearest-neighbor) ก่อนเริ่มทริป | **ยังไม่ทำ** — ใช้ email/password login ธรรมดา ตาราง `face_embeddings` มีอยู่ในฐานข้อมูลแต่ไม่มีโค้ดใช้งาน |
| การแจ้งเตือนคนขับ | พูดเตือนด้วย Web Speech API | **เปลี่ยนเป็น** เสียง beep ผ่าน Web Audio API |
| การส่งเหตุการณ์ไปศูนย์ควบคุม | WebSocket (`WS /ws/detection/{trip_id}`, `WS /ws/control-center`) แจ้งเตือนภายใน ≤ 2 วินาที | **ยังไม่ทำ** — ส่งผ่าน REST (`POST /api/events`) เมื่อ severity เปลี่ยน; ฝั่งแดชบอร์ดต้องกดรีเฟรชเอง ไม่มี real-time push |
| การตรวจจับสัปหงก (head pose) | คำนวณมุมก้ม/เอียงศีรษะร่วมกับ EAR/MAR | **ยังไม่ทำ** — มีเฉพาะ EAR + MAR; ฟิลด์ `head_pose_value` ในฐานข้อมูลมีอยู่แต่ไม่เคยถูกส่งค่าจริง |
| Rule Model เสริม (Teachable Machine → TensorFlow.js) | อัปโหลด/สลับใช้งานโมเดลเสริมได้ | **ยังไม่ทำ** — ตาราง `rule_models` มีอยู่แต่ไม่มี endpoint หรือ UI อัปโหลด/ใช้งาน |
| ส่งข้อความ/เสียงเตือนกลับจาก operator ถึงคนขับ | มี UI ให้ operator ตอบกลับคนขับที่ระบุ | **ยังไม่ทำ** |
| รายงานสรุปสถิติ + Export CSV/PDF | มีหน้าสรุปสถิติต่อคนขับ/ทริป ส่งออกรายงานได้ | **ยังไม่ทำ** — มีเพียง event history + filter ผ่าน query params |
| Liveness check (กันภาพนิ่ง/สวมรอย) | ตรวจจับการกระพริบตาเพื่อยืนยันว่าเป็นคนจริง | **ยังไม่ทำ** |
| Docker Compose (local dev แบบ one-command) | `docker-compose.yml` รัน Postgres+pgvector+backend พร้อมกัน | **ยังไม่มี** — มีเฉพาะ `backend/Dockerfile` สำหรับ deploy backend เดี่ยวๆ ต้องต่อฐานข้อมูลภายนอก (เช่น Neon) เอง |
| Automated tests | Unit test สำหรับ EAR/MAR และ backend endpoints | **ยังไม่มี** — โฟลเดอร์ `backend/tests/` ว่างเปล่า |

**สิ่งที่ทำเกินแผนเดิม:** การ calibration ค่า EAR พื้นฐานต่อคนขับก่อนเริ่มตรวจจับ (`useCalibration.ts`) ไม่ได้ระบุไว้ในเอกสารต้นฉบับ แต่ถูกเพิ่มเข้ามาเพื่อลด false positive จากรูปทรงดวงตาที่ต่างกันในแต่ละคน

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
| `JWT_SECRET` | ❌ (ควรตั้งเองใน production) | `dev-only-secret-change-me-in-production` | secret สำหรับเซ็น JWT |
| `JWT_ALGORITHM` | ❌ | `HS256` | อัลกอริทึมเซ็น JWT |
| `JWT_EXPIRE_MINUTES` | ❌ | `1440` (24 ชม.) | อายุของ token |

### `driver-client/.env.local` และ `control-center/.env.local`

| ตัวแปร | บังคับ | คำอธิบาย |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | ✅ | URL ของ backend API เช่น `http://localhost:8000` หรือ URL production |

---

## Database & Migrations

Schema ปัจจุบัน (จัดการผ่าน Alembic, 2 migration):

| ตาราง | คำอธิบาย |
|---|---|
| `users` | บัญชี login (`email`, `password_hash`, `role`: admin/operator/driver, `driver_id` ผูกกับคนขับถ้าเป็น role driver) |
| `drivers` | ข้อมูลคนขับ (`name`, `license_no`, `consent_given_at`) |
| `trips` | ทริปของคนขับแต่ละคน (`started_at`, `ended_at`) |
| `events` | เหตุการณ์ความง่วงต่อทริป (`severity`, `ear_value`, `mar_value`, `head_pose_value`) |
| `face_embeddings` | เตรียมไว้สำหรับ face verification ในอนาคต — **มีตารางแต่ไม่มีโค้ดใช้งาน** |
| `rule_models` | เตรียมไว้สำหรับโมเดลเสริมที่อัปโหลดได้ในอนาคต — **มีตารางแต่ไม่มีโค้ดใช้งาน** |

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
| POST | `/trips/start` | เริ่มทริปใหม่ (หรือ resume ทริปที่ยังไม่จบ) | ต้อง login |
| POST | `/trips/{trip_id}/end` | จบทริป | ต้อง login |
| POST | `/events` | บันทึกเหตุการณ์ความง่วง | ต้อง login |
| GET | `/events` | ค้นหาเหตุการณ์ (filter: `driver_id`, `trip_id`, `severity`, `date_from`, `date_to`) | ต้อง login |

ไม่มี WebSocket endpoint ในระบบปัจจุบัน (ดู [ความแตกต่างจากแผนเดิม](#ความแตกต่างจากแผนเดิม))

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
| [`_Documents/deployment.md`](./_Documents/deployment.md) | คู่มือ deploy ไปยัง Render/Vercel/Neon |

> เอกสารทั้งหมดข้างต้นมีหมายเหตุ **"สถานะการพัฒนาจริง"** กำกับไว้ในแต่ละไฟล์ เพื่อระบุว่าส่วนใดของแผนได้ implement แล้วและส่วนใดยังไม่ได้ทำ ให้ยึดหัวข้อ [ความแตกต่างจากแผนเดิม](#ความแตกต่างจากแผนเดิม) ในไฟล์นี้เป็นสรุปภาพรวม

---

## License

ดู [LICENSE](./LICENSE)
