# DriveGuard — Backend

REST API + WebSocket ของระบบ DriveGuard (FastAPI, Python 3.12)

## หน้าที่

- **Auth** — JWT login สำหรับ admin/operator/driver (`/api/auth/login`)
- **Drivers** — CRUD คนขับ, บัญชี login, รีเซ็ตรหัสผ่าน, enroll/verify/delete ใบหน้า (pgvector 128 มิติ), ส่งข้อความหาคนขับ
- **Trips** — เริ่ม/จบทริป (driver_id มาจาก JWT เท่านั้น กันปลอมตัว)
- **Events** — บันทึกเหตุการณ์ความง่วง (EAR/MAR/head pose/severity), filter, broadcast แบบ real-time
- **Reports** — สรุปสถิติรายคนขับ, สรุปรายวันย้อนหลังต่อคนขับ (`/api/reports/drivers/{driver_id}/history`, 1-90 วัน), export CSV/PDF (รองรับภาษาไทย)
- **Rule Models** — อัปโหลด/validate/activate TFJS model เสริม (เก็บเป็น blob ใน DB)
- **WebSocket** — `/api/ws/control-center` (dashboard real-time), `/api/ws/driver` (ข้อความจาก operator)

## เทคโนโลยีหลัก

| ส่วน | ใช้ |
|---|---|
| Framework | FastAPI 0.139 + Uvicorn |
| ORM / Migration | SQLAlchemy 2.0 + Alembic |
| Database | PostgreSQL 18 (`pgvector/pgvector:pg18`) พร้อม extension `pgvector` (เก็บ face embedding) |
| Auth | PyJWT (HS256) + bcrypt |
| PDF | reportlab (bundle ฟอนต์ Noto Sans Thai เอง) |

## รันในเครื่อง (Local Development)

**เชื่อมกับ Neon (Postgres แบบ hosted)** — วิธีนี้เป็นค่า default สำหรับ dev:

```bash
python3.12 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# แก้ .env: ใส่ DATABASE_URL ของ Neon จริง

alembic upgrade head          # รัน migration (สร้างตาราง + เปิด extension vector)
python -m app.seed             # สร้างบัญชี admin/operator เริ่มต้น (ปลอดภัยรันซ้ำได้)

uvicorn app.main:app --reload --port 8000
# → http://localhost:8000  (health: /api/health)
```

**หรือรันกับ Postgres ในเครื่องผ่าน Docker** (ไม่ต้องพึ่ง Neon) — ดู [`../docker-compose.yml`](../docker-compose.yml) ที่ root:

```bash
cd ..
docker compose up --build     # รัน db + backend + ทั้ง 2 frontend พร้อมกัน
```

> `backend/.env` (Neon) ถูก `.dockerignore` ไว้ — จะไม่หลุดเข้า Docker image
> เมื่อรันผ่าน `docker compose`, `DATABASE_URL` จะถูก override ให้ชี้ไป Postgres ใน compose แทน Neon โดยอัตโนมัติ

## Environment Variables

| ตัวแปร | จำเป็น | คำอธิบาย |
|---|---|---|
| `DATABASE_URL` | ✅ | เช่น `postgresql+psycopg://user:pass@host/db?sslmode=require` |
| `ENVIRONMENT` | ❌ (default `development`) | ตั้ง `production` แล้วต้องตั้ง `JWT_SECRET` ด้วย ไม่งั้น start ไม่ขึ้น (fail-closed กันลืมตั้ง secret) |
| `JWT_SECRET` | ❌ ใน dev / ✅ ใน prod | ค่าลับเซ็น JWT — สุ่มด้วย `openssl rand -hex 32` |
| `CORS_ORIGINS` | ❌ | คั่นด้วย comma เช่น `https://driver.vercel.app,https://control.vercel.app` |
| `DB_POOL_SIZE` / `DB_MAX_OVERFLOW` / `DB_POOL_TIMEOUT` | ❌ | ปรับ connection pool (default 10/20/30 — รองรับ ~30 concurrent request) |
| `REDIS_URL` | ❌ (default ไม่ตั้ง = local-only mode) | ใช้เป็น Redis pub/sub backplane ให้ WebSocket (`ws_manager.py`) broadcast ข้าม worker/instance ได้ — ไม่ตั้งค่านี้จะ fallback เป็น local-memory-only |

## Testing

52 pytest tests ครอบคลุม auth, authz/IDOR regression, face recognition/embedding matching, trip lifecycle, rule model upload/activate, reports CSV/PDF export

ต้องมี PostgreSQL+pgvector แยกต่างหากสำหรับ test (ไม่ใช้ Neon dev DB) — ดู docstring ใน `tests/conftest.py` สำหรับรายละเอียดเต็ม ตัวอย่าง container:

```bash
docker run -d --name driveguard-test-db -p 5433:5432 \
  -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=driveguard_test \
  pgvector/pgvector:pg18

TEST_DATABASE_URL=postgresql+psycopg://test:test@localhost:5433/driveguard_test pytest
```

`TEST_DATABASE_URL` มีค่า default ชี้ไปที่ container ข้างบนอยู่แล้ว (ดู `conftest.py`) — ตั้ง env var นี้เฉพาะถ้าต้องการชี้ไปที่อื่น

## Database & Migrations

```bash
alembic upgrade head                              # รัน migration ล่าสุด (ปลอดภัยรันซ้ำ — no-op ถ้า migrate แล้ว)
alembic revision --autogenerate -m "คำอธิบาย"      # สร้าง migration ใหม่จากการเปลี่ยน model
```

Migration รันอัตโนมัติทุกครั้งที่ container start (ดู `Dockerfile`/`docker-compose.yml`) — ถ้า DB migrate ไปแล้ว รันซ้ำจะเป็น **no-op** ไม่แตะข้อมูลเดิม (ทดสอบยืนยันแล้วว่า redeploy ไม่ทำลายข้อมูล)

## Seed ข้อมูลเริ่มต้น

```bash
python -m app.seed
```

สร้างบัญชี `admin@driveguard.app` / `admin123` และ `operator@driveguard.app` / `operator123` (ข้ามถ้ามีอยู่แล้ว — รันซ้ำได้)

## รันด้วย Docker

```bash
docker build -t driveguard-backend .
docker run -p 8000:8000 -e DATABASE_URL="..." driveguard-backend

# หรือรันทั้งระบบผ่าน compose ที่ root (แนะนำ):
cd .. && docker compose up --build
```

Dockerfile รันด้วย non-root user, ไม่มี libgl/opencv (ไม่จำเป็นเพราะ face recognition รันฝั่ง browser), `UVICORN_WORKERS` ตั้งได้ผ่าน env (default `1` — ดูเหตุผลเรื่อง WebSocket in-memory state ใน comment ของ Dockerfile ก่อนเพิ่ม worker)

## โครงสร้างสำคัญ

```
app/
├── api/            # FastAPI routers (auth, drivers, trips, events, reports, rule_models)
├── core/           # config, db engine, security (JWT/bcrypt), ws_manager (WebSocket)
├── models/         # SQLAlchemy models
├── schemas/        # Pydantic request/response schemas
├── services/       # business logic แยกจาก API layer
├── assets/fonts/   # Noto Sans Thai (สำหรับ PDF export)
└── seed.py         # seed admin/operator
alembic/versions/   # migration history
```
