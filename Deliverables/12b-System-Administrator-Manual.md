# System Administrator Manual - DriveGuard

**เวอร์ชัน:** 1.0
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [README.md](../README.md), [deployment.md](../_Documents/deployment.md), [06-Database-Design.md](./06-Database-Design.md), [requirement.md](../_Documents/requirement.md), [planning.md](../_Documents/planning.md)

เอกสารนี้เขียนสำหรับ **ผู้ดูแลระบบ (System Administrator)** ของ DriveGuard ครอบคลุมทั้งงานฝั่ง local development/operations (ติดตั้ง ตั้งค่า env, จัดการฐานข้อมูล) และงานฝั่ง production (deploy, จัดการผู้ใช้/คนขับ/โมเดลผ่านหน้า Control Center, monitoring) เนื้อหาอ้างอิงจากโค้ดจริงและเอกสาร [README.md](../README.md) กับ [deployment.md](../_Documents/deployment.md) เป็นหลัก หากเอกสารนี้ขัดกับโค้ด ให้ยึดโค้ดเป็นหลักเสมอ

### ประวัติการแก้ไข (Revision History)

| เวอร์ชัน | วันที่ | รายละเอียดการเปลี่ยนแปลง |
|---|---|---|
| 1.0 | 19 ก.ค. 2569 | ฉบับแรก รวบรวมจาก [README.md](../README.md) § เริ่มต้นใช้งาน/Environment Variables/Database & Migrations/Seed ข้อมูล, [deployment.md](../_Documents/deployment.md) ทั้งฉบับ, และอ่านโค้ดจริงจาก `backend/app/core/config.py`, `backend/app/services/rule_model_service.py`, `control-center/src/components/DriverManager.tsx`, `control-center/src/components/RuleModelManager.tsx`, `control-center/src/components/FaceCapture.tsx`, `control-center/src/lib/useControlCenterSocket.ts`, `driver-client/src/lib/useDriverMessageSocket.ts` |

---

## สารบัญ

1. [การติดตั้งและตั้งค่าเริ่มต้น (Local Setup)](#1-การติดตั้งและตั้งค่าเริ่มต้น-local-setup)
2. [ตารางอ้างอิง Environment Variables](#2-ตารางอ้างอิง-environment-variables)
3. [การดูแลฐานข้อมูล (Database Administration)](#3-การดูแลฐานข้อมูล-database-administration)
4. [การจัดการผู้ใช้และคนขับ (User & Driver Management)](#4-การจัดการผู้ใช้และคนขับ-user--driver-management)
5. [การจัดการ Rule Model](#5-การจัดการ-rule-model)
6. [การ Deploy สู่ Production](#6-การ-deploy-สู่-production)
7. [การเฝ้าระวังและแก้ปัญหา (Monitoring & Troubleshooting)](#7-การเฝ้าระวังและแก้ปัญหา-monitoring--troubleshooting)

---

## 1. การติดตั้งและตั้งค่าเริ่มต้น (Local Setup)

สรุปย่อจาก [README.md § เริ่มต้นใช้งาน](../README.md) (บรรทัด 221–281) พร้อมคำสั่งฉบับเต็ม

**ข้อกำหนดเบื้องต้น (Prerequisites):**

- Node.js 20+ และ npm
- Python 3.11+ สำหรับรัน backend แบบแยก virtualenv บนเครื่อง (หมายเหตุ: `backend/Dockerfile` ที่ใช้ build image จริงสำหรับ deploy ใช้ `python:3.12-slim`)
- PostgreSQL 15+ ที่มี extension `pgvector` (หรือใช้ cloud instance เช่น Neon ที่มี pgvector ติดตั้งมาให้แล้ว)

> **ทางเลือกที่เร็วกว่า:** โปรเจกต์มี `docker-compose.yml` ที่รันครบทั้ง 5 service (Redis, PostgreSQL+pgvector, backend, driver-client, control-center) ด้วยคำสั่งเดียว `docker compose up --build` โดยไม่ต้องติดตั้ง Node/Python/Postgres เอง — README.md ระบุว่านี่เป็นวิธีที่**แนะนำ**สำหรับ local dev/demo ขั้นตอนแบบแยกติดตั้งทีละส่วนด้านล่างนี้เหมาะกับกรณีที่ต้องการ hot reload หรือต่อกับ Neon โดยตรง

### 1.1 Backend (`backend/`)

```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# แก้ไข DATABASE_URL ใน .env ให้เป็น:
# postgresql+psycopg://user:password@host/dbname?sslmode=require
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload --port 8000
```

ตรวจสอบว่า backend ทำงานถูกต้อง:

```bash
curl http://localhost:8000/api/health
# ผลลัพธ์ที่คาดหวัง: {"status":"ok","database":"connected"}
```

### 1.2 Driver Client (`driver-client/`, พอร์ต 3000)

```bash
cd driver-client
npm install
# สร้างไฟล์ .env.local:
# NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```

### 1.3 Control Center (`control-center/`, พอร์ต 3002)

```bash
cd control-center
npm install
# สร้างไฟล์ .env.local:
# NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev -- --port 3002
```

> **หมายเหตุ (README.md:280):** ค่า default ของ `CORS_ORIGINS` บน backend อนุญาต `http://localhost:3000` และ `http://localhost:3002` อยู่แล้ว ไม่ต้องตั้งค่าเพิ่มสำหรับการรัน local

---

## 2. ตารางอ้างอิง Environment Variables

สรุปเต็มจาก [README.md § Environment Variables](../README.md) (บรรทัด 284–301)

### 2.1 `backend/.env`

| ตัวแปร | จำเป็น | ค่า default | หมายเหตุ |
|---|---|---|---|
| `DATABASE_URL` | ใช่ | ไม่มี | ต้องขึ้นต้นด้วย `postgresql+psycopg://...` (ใช้ driver psycopg3) — ไม่ใช่ `postgresql://` เฉยๆ |
| `CORS_ORIGINS` | ไม่ | `http://localhost:3000,http://localhost:3002` | คั่นด้วย comma หลายค่าได้ |
| `ENVIRONMENT` | ไม่ | `development` | ตั้งเป็น `production` เมื่อ deploy จริง |
| `JWT_SECRET` | **ใช่เมื่อ production** / ไม่ใช่ตอน dev | `dev-only-secret-change-me-in-production` | **ต้องเปลี่ยนก่อน deploy จริง** เช่นด้วย `openssl rand -hex 32` |
| `JWT_ALGORITHM` | ไม่ | `HS256` | |
| `JWT_EXPIRE_MINUTES` | ไม่ | `1440` (24 ชั่วโมง) | |
| `DB_POOL_SIZE` / `DB_MAX_OVERFLOW` / `DB_POOL_TIMEOUT` | ไม่ | `10` / `20` / `30` | ปรับ connection pool ของฐานข้อมูล (`backend/app/core/config.py`) |
| `REDIS_URL` | ไม่ | ไม่มี (unset) | ถ้าตั้งไว้ (เช่น `redis://redis:6379/0`) `ws_manager.py` จะใช้ Redis pub/sub เป็น backplane ให้ backend หลาย process/instance broadcast WebSocket event ถึงกันได้ — ไม่ตั้งก็ fallback เป็น local-only behavior ตามปกติสำหรับรันแบบ 1 worker ตั้งอัตโนมัติเมื่อรันผ่าน `docker-compose.yml` |

### 2.2 `driver-client/.env.local` และ `control-center/.env.local`

| ตัวแปร | จำเป็น | หมายเหตุ |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | ใช่ | URL ของ backend API เท่านั้น — **ไม่ต้องตั้ง `NEXT_PUBLIC_WS_URL`** เพราะทั้งสองแอป derive URL ของ WebSocket จาก `NEXT_PUBLIC_API_URL` เองในโค้ด (ดูหัวข้อ 6) |

### 2.3 กลไก Fail-Closed ของ `JWT_SECRET` — สำคัญมากสำหรับ production

ใน `backend/app/core/config.py:29-36` มีการเช็คที่ **module-level ทันทีตอนแอปเริ่มทำงาน/import** (ก่อนที่ FastAPI จะรับ request ใดๆ ได้เลย):

```python
_DEV_JWT_SECRET = "dev-only-secret-change-me-in-production"
...
if settings.environment == "production" and settings.jwt_secret == _DEV_JWT_SECRET:
    raise RuntimeError(
        "JWT_SECRET ยังเป็นค่า dev เริ่มต้นแต่ ENVIRONMENT=production — "
        "ต้องตั้ง JWT_SECRET เป็นค่าลับจริงก่อน deploy (ไม่งั้นใครก็ปลอม token admin ได้)"
    )
```

**ความหมายเชิงความปลอดภัยสำหรับแอดมิน:** ถ้าตั้ง `ENVIRONMENT=production` บน Render แล้ว "ลืม" override `JWT_SECRET` container จะ**ไม่สามารถ boot ขึ้นได้เลย** — process จะ crash ทันทีด้วย `RuntimeError` ข้างต้น นี่คือพฤติกรรมแบบ **fail-closed โดยตั้งใจ**: ระบบเลือกที่จะ "ไม่ทำงานเลย" แทนที่จะ "ทำงานแบบไม่ปลอดภัย" เหตุผลคือถ้าใช้ secret เริ่มต้นที่มีอยู่ใน source code (ใครก็เห็นได้บน GitHub) จริงบน production ผู้ไม่หวังดีจะสามารถปลอม JWT token ที่อ้างว่าเป็น admin ได้ทันที ดังนั้นเมื่อเจอ error นี้บน Render logs ให้ตรวจสอบว่าได้ตั้งค่า `JWT_SECRET` เป็นค่าใหม่ (เช่นจาก `openssl rand -hex 32`) ใน Render → Environment แล้วหรือยัง

---

## 3. การดูแลฐานข้อมูล (Database Administration)

โครงสร้างตารางแบบเต็ม (ER diagram, data dictionary) อยู่ใน [06-Database-Design.md](./06-Database-Design.md) — ที่นี่สรุปเฉพาะงานที่แอดมินต้องทำจริง (README.md § Database & Migrations, บรรทัด 305–325 และ § Seed ข้อมูลเริ่มต้น, บรรทัด 329–343)

### 3.1 ตารางหลักที่จัดการผ่าน Alembic (6 ตาราง)

| ตาราง | คอลัมน์สำคัญ |
|---|---|
| `users` | `email`, `password_hash`, `role` (admin/operator/driver), `driver_id` (FK เมื่อ role=driver) |
| `drivers` | `name`, `license_no`, `consent_given_at` |
| `trips` | `started_at`, `ended_at` |
| `events` | `severity`, `ear_value`, `mar_value`, `head_pose_value` (มีฟิลด์นี้ในตารางแต่**ไม่เคยถูกเติมค่า** — ยังไม่ได้ implement head pose detection) |
| `face_embeddings` | `embedding` แบบ pgvector 128 มิติ — เก็บชุดล่าสุดชุดเดียวต่อคนขับ 1 คน |
| `rule_models` | `name`, `model_json`, `weights_bin`, `is_active` |

### 3.2 คำสั่ง Migration

รันจากโฟลเดอร์ `backend/` โดยเปิด virtualenv ไว้แล้ว:

```bash
alembic upgrade head          # apply migration ล่าสุดทั้งหมด
alembic revision --autogenerate -m "description"   # สร้าง migration ใหม่หลังแก้ model
```

> **หมายเหตุ:** มีไฟล์ migration ที่ยัง untracked อยู่ในโปรเจกต์: `backend/alembic/versions/d402fc3f74a5_face_embedding_dim_512_to_128_for_face_.py` ซึ่งเปลี่ยนมิติของ `embedding` จาก 512 → 128 ให้ตรงกับ descriptor 128 มิติของ face-api.js — แอดมินที่ pull โค้ดใหม่ต้องรัน `alembic upgrade head` เพื่อ apply migration นี้ก่อนใช้งานฟีเจอร์ enroll ใบหน้า

### 3.3 Seed ข้อมูลเริ่มต้น

```bash
cd backend
python -m app.seed
```

สคริปต์นี้**ทำซ้ำได้ปลอดภัย (idempotent)** รันซ้ำกี่ครั้งก็ไม่สร้างข้อมูลซ้ำ จะสร้างบัญชี 2 บัญชี:

| อีเมล | รหัสผ่าน | บทบาท |
|---|---|---|
| `admin@driveguard.app` | `admin123` | admin |
| `operator@driveguard.app` | `operator123` | operator |

**ไม่มีการ seed บัญชีคนขับ (driver) มาให้** — แอดมินต้องสร้างคนขับผ่านหน้า Control Center (`DriverManager`, เฉพาะ admin) ก่อน คนขับจึงจะสามารถล็อกอินที่ driver-client ได้ (ดูหัวข้อ 4)

### 3.4 การสำรองข้อมูล (Backup)

⚠️ **ช่องว่างที่ต้องระบุอย่างชัดเจน:** โปรเจกต์นี้**ไม่มีสคริปต์ backup ของตัวเอง** (ไม่มี cron job, ไม่มี `pg_dump` script ใดๆ ในโค้ด) การสำรองข้อมูลทั้งหมดต้องพึ่งพา**ฟีเจอร์ backup ของ Neon เอง** (point-in-time restore ที่มากับ Neon platform) แอดมินควรเข้าไปตรวจสอบการตั้งค่า retention/backup บน Neon dashboard โดยตรง — เอกสารนี้ไม่มีข้อมูลเกี่ยวกับ retention period หรือขั้นตอนกู้คืนที่ทดสอบแล้วจริงในโปรเจกต์ หากต้องการ backup แบบกำหนดเองเพิ่มเติม (เช่น export เป็นไฟล์ `.sql` เก็บนอก Neon) เป็นงานที่ยังไม่ถูก implement และควรพิจารณาเพิ่มก่อนใช้งานจริงในระยะยาว

---

## 4. การจัดการผู้ใช้และคนขับ (User & Driver Management)

งานทั้งหมดในหัวข้อนี้ทำผ่านหน้า **DriverManager** ของ Control Center (`control-center/src/components/DriverManager.tsx`) — **เฉพาะผู้ใช้ role `admin` เท่านั้น** ที่เห็นปุ่มเหล่านี้ ผู้ใช้ role อื่นจะเห็นข้อความแบนเนอร์ "เฉพาะ admin เท่านั้นที่เพิ่มคนขับได้" และฟิลด์ทั้งหมดถูก disable

### 4.1 สร้างคนขับใหม่

กรอกฟอร์มด้วยฟิลด์ต่อไปนี้:

| ฟิลด์ | คำอธิบาย |
|---|---|
| ชื่อ-นามสกุล | ชื่อคนขับ |
| เลขใบขับขี่ | license_no — ต้องไม่ซ้ำในระบบ |
| อีเมล (สำหรับคนขับล็อกอิน) | ใช้เป็น username ล็อกอินที่ driver-client |
| รหัสผ่านเริ่มต้น | ความยาวขั้นต่ำ 6 ตัวอักษร |
| ☑ คนขับยินยอมให้เก็บข้อมูล (จำเป็น) | checkbox บังคับติ๊ก ก่อนบันทึกได้ |

กดปุ่ม **"ลงทะเบียน"** (ระหว่างส่งข้อมูลปุ่มจะเปลี่ยนเป็น "กำลังบันทึก...") ระบบเรียก `POST /api/drivers` (admin only, `drivers.py:43-52`) สำเร็จแล้วจะได้ `201 Created`

**Error ที่พบได้ (HTTP 400 จาก `DriverError`):**

| สาเหตุ | ข้อความ |
|---|---|
| ไม่ติ๊กยินยอม | "ต้องได้รับความยินยอมจากคนขับก่อนบันทึกข้อมูล" |
| เลขใบขับขี่ซ้ำ | "เลขใบขับขี่นี้มีอยู่ในระบบแล้ว" |
| อีเมลซ้ำ | "อีเมลนี้มีผู้ใช้งานในระบบแล้ว" |

ถ้า error ไม่มี message ชัดเจน UI จะ fallback เป็น "เพิ่มคนขับไม่สำเร็จ"

### 4.2 ลบคนขับ

กดปุ่มลบ → ระบบถามยืนยัน:
```
ลบคนขับ "{driverName}" ?
```
เรียก `DELETE /api/drivers/{driver_id}` (admin only) → สำเร็จได้ `204 No Content` และ**ลบบัญชี user ที่ผูกไว้ตามไปด้วย (cascade)** — ถ้าไม่พบคนขับจะได้ `404` พร้อมข้อความ "ไม่พบคนขับ"

### 4.3 ตั้งบัญชี Login ย้อนหลัง (สำหรับคนขับที่สร้างไว้แบบไม่มีอีเมล)

ปุ่ม **"ตั้งบัญชี login"** จะปรากฏเฉพาะแถวที่คนขับยังไม่มีอีเมล (`d.email` ว่าง) กดแล้วจะเปิดฟอร์มย่อยให้กรอกอีเมล + รหัสผ่าน (ขั้นต่ำ 6 ตัวอักษร) → เรียก `POST /api/drivers/{id}/account` (admin only) → สำเร็จได้ `201 Created`

**Error (400):** "ไม่พบคนขับที่ระบุ", "คนขับรายนี้มีบัญชี login อยู่แล้ว", "อีเมลนี้มีผู้ใช้งานในระบบแล้ว"

### 4.4 รีเซ็ตรหัสผ่านคนขับ

ปุ่ม **"รีเซ็ตรหัสผ่าน"** ปรากฏเฉพาะแถวที่คนขับมีอีเมล/บัญชีอยู่แล้ว กดแล้วกรอกรหัสผ่านใหม่ในฟอร์มย่อย → เรียก `POST /api/drivers/{id}/reset-password` (admin only)

สำเร็จแล้วระบบแสดงข้อความ: **"รีเซ็ตรหัสผ่านสำเร็จ — แจ้งรหัสใหม่ให้คนขับด้วยช่องทางอื่น"**

> เหตุผลที่ต้องทำแบบ manual: **ระบบยังไม่มี email service** จึงไม่สามารถส่งอีเมลรีเซ็ตรหัสผ่านอัตโนมัติได้ แอดมินต้องรีเซ็ตแล้วแจ้งรหัสใหม่ให้คนขับเองผ่านช่องทางอื่น (โทร/ไลน์/ฯลฯ)

**Error (400):** "ไม่พบคนขับที่ระบุ", "คนขับรายนี้ยังไม่มีบัญชี login ให้รีเซ็ตรหัสผ่าน"

### 4.5 ลงทะเบียนใบหน้า (Face Enrollment)

ปุ่ม **"ลงทะเบียนใบหน้า"** ปรากฏเฉพาะคนขับที่ยังไม่มี face embedding (`!d.has_face_embedding`) กดแล้วเปิด component `FaceCapture.tsx` (เปิดกล้องในเบราว์เซอร์)

ขั้นตอน:
1. รอโหลดโมเดล — ปุ่มแสดง "กำลังโหลดโมเดล..."
2. เมื่อพร้อม ปุ่มเปลี่ยนเป็น **"ถ่ายภาพและบันทึก"**
3. กดถ่ายภาพ → ปุ่มเปลี่ยนเป็น "กำลังประมวลผล..." → ระบบคำนวณ embedding 128 มิติ**ในฝั่ง client ด้วย face-api.js** (ภาพดิบไม่ถูกส่งขึ้น server เลย) แล้วเรียก `POST /api/drivers/{driver_id}/face` (admin only, `drivers.py:136-149`) ด้วย body `{embedding: number[]}`

**Error ที่พบได้ระหว่างถ่ายภาพ:**

| สถานการณ์ | ข้อความ |
|---|---|
| เปิดกล้องไม่ได้ | "เปิดกล้องไม่สำเร็จ — ตรวจสอบสิทธิ์การเข้าถึงกล้อง" |
| ไม่พบใบหน้าในภาพ | "ไม่พบใบหน้าในภาพ — ให้คนขับมองกล้องตรงๆ ในที่แสงเพียงพอ" |
| สกัด embedding ไม่สำเร็จ | "สกัดข้อมูลใบหน้าไม่สำเร็จ ลองใหม่อีกครั้ง" |
| Backend ปฏิเสธ (400) | fallback ข้อความ "ลงทะเบียนใบหน้าไม่สำเร็จ" |

สำเร็จแล้วได้ `201 Created`

### 4.6 ลบข้อมูลใบหน้า

ปุ่ม **"ลบใบหน้า"** ปรากฏเฉพาะคนขับที่มี badge "ลงทะเบียนแล้ว" กดแล้วยืนยัน:
```
ลบข้อมูลใบหน้าของ "{driverName}" ?
```
เรียก `DELETE /api/drivers/{driver_id}/face` (admin only) → สำเร็จ `204 No Content` หรือ `404` พร้อม "ไม่พบข้อมูลใบหน้าของคนขับรายนี้" ถ้าไม่เคยลงทะเบียนไว้

### 4.7 คอลัมน์ตารางคนขับ

ตารางคนขับใน DriverManager แสดงคอลัมน์: ชื่อ-นามสกุล, เลขใบขับขี่, อีเมล (login), ใบหน้า (badge สถานะ), ยินยอมเมื่อ (แสดงเวลาแบบ locale `th-TH`) และคอลัมน์ปุ่ม action (เฉพาะที่ admin เห็น)

---

## 5. การจัดการ Rule Model

ทำผ่านหน้า **RuleModelManager** (`control-center/src/components/RuleModelManager.tsx`, เส้นทาง `/rule-models`) — เฉพาะ admin เช่นกัน ผู้ใช้ role อื่นเห็นแบนเนอร์ "เฉพาะ admin เท่านั้นที่จัดการโมเดลได้"

### 5.1 อัปโหลดโมเดลใหม่

ฟอร์มต้องกรอก/แนบครบทั้ง 3 อย่าง:

| ฟิลด์ | ประเภทไฟล์ที่รับ |
|---|---|
| ชื่อโมเดล | ข้อความ |
| ไฟล์ model.json | `application/json`, `.json` |
| ไฟล์ weights (.bin) | `.bin` |

ข้อความช่วยเหลือในฟอร์ม: *"โมเดลจาก Teachable Machine (TensorFlow.js export) — ต้องมีทั้งไฟล์ model.json และไฟล์ weights (.bin)"*

ถ้าขาดไฟล์ใดไฟล์หนึ่ง ระบบเตือนทันทีในฝั่ง client: **"ต้องเลือกทั้งไฟล์ model.json และไฟล์ weights (.bin)"**

กดปุ่ม **"อัปโหลด"** (ระหว่างส่งเปลี่ยนเป็น "กำลังอัปโหลด...") → เรียก `POST /api/rule-models` แบบ multipart (admin only, `rule_models.py:28-42`) → สำเร็จได้ `201 Created`

### 5.2 กฎการ Validate ไฟล์ (เหตุผลที่อัปโหลดอาจถูกปฏิเสธ)

Validation ทำที่ backend (`backend/app/services/rule_model_service.py`) เพื่อตรวจ**เนื้อหาไฟล์จริง ไม่ใช่แค่ชื่อไฟล์**:

**ไฟล์ `model.json`:**

| กฎ | ขนาด/เงื่อนไข | ข้อความ error |
|---|---|---|
| ขนาดไฟล์ | ต้องไม่เกิน **2 MB** | "ไฟล์ model.json มีขนาดใหญ่เกินกำหนด (2MB)" |
| ต้องเป็น JSON ที่ parse ได้ | — | "model.json ไม่ใช่ไฟล์ JSON ที่ถูกต้อง (parse ไม่สำเร็จ)" |
| ต้องเป็น JSON object | ไม่ใช่ array/string เดี่ยวๆ | "model.json ต้องเป็น JSON object" |
| ต้องมีฟิลด์ `modelTopology` | — | "model.json ไม่มีฟิลด์ modelTopology - ไม่ใช่ไฟล์โมเดล TFJS ที่ถูกต้อง" |
| ต้องมีฟิลด์ `weightsManifest` เป็น array | — | "model.json ไม่มีฟิลด์ weightsManifest ที่ถูกต้อง - ไม่สามารถโหลด weight ประกอบกับ topology ได้" |

**ไฟล์ `weights.bin`:**

| กฎ | ขนาด/เงื่อนไข | ข้อความ error |
|---|---|---|
| ห้ามว่างเปล่า | ขนาด 0 ไบต์ | "ไฟล์ weights ว่างเปล่า" |
| ขนาดไฟล์ | ต้องไม่เกิน **50 MB** (พอสำหรับโมเดล Teachable Machine ทั่วไป) | "ไฟล์ weights มีขนาดใหญ่เกินกำหนด (50MB)" |

> **สรุปสำหรับแอดมิน:** ถ้าอัปโหลดแล้วขึ้น error แบบ 400 ให้ตรวจสอบก่อนว่า (1) export มาจาก Teachable Machine ในรูปแบบ TensorFlow.js จริงหรือไม่ (2) ไฟล์ `model.json` มีทั้ง `modelTopology` และ `weightsManifest` ครบหรือไม่ (3) ขนาดไฟล์ไม่เกิน limit ด้านบน ถ้า error ไม่ตรงกับรายการนี้ UI จะ fallback แสดง "อัปโหลดโมเดลไม่สำเร็จ"

### 5.3 เปิด/ปิดใช้งานโมเดล (Activate/Deactivate)

ปุ่มสลับสถานะต่อแถว **"เปิดใช้งาน"** / **"ปิดใช้งาน"** เรียก `POST /api/rule-models/{id}/activate` หรือ `/deactivate` (admin only)

**สำคัญ:** การเปิดใช้งานโมเดลหนึ่ง จะ**ปิดโมเดลอื่นที่ active อยู่ให้อัตโนมัติ** (มีได้เพียง 1 โมเดล active พร้อมกันในระบบเสมอ ตาม README.md:374) การปิดใช้งานไม่ได้ลบโมเดลทิ้ง — driver-client ที่กำลังใช้อยู่จะ **fallback ไปใช้เฉพาะ EAR/MAR** โดยอัตโนมัติเมื่อไม่มีโมเดล active (ไม่ error ทันที)

Error (404 พร้อม message จาก `RuleModelError`) แสดงผ่าน `alert()` fallback เป็น "เปลี่ยนสถานะไม่สำเร็จ"

### 5.4 ลบโมเดล

กดปุ่มลบ → ยืนยัน:
```
ลบโมเดล "{model.name}" ?
```
เรียก `DELETE /api/rule-models/{id}` (admin only) → สำเร็จ `204 No Content` หรือ `404` "ไม่พบโมเดล" — UI fallback "ลบไม่สำเร็จ"

### 5.5 ตารางรายการโมเดล

คอลัมน์: ชื่อโมเดล, อัปโหลดเมื่อ (locale `th-TH`), สถานะ (badge "ใช้งานอยู่" สีเขียว / "ปิดใช้งาน" สีเทา), คอลัมน์ action (admin เท่านั้น) รวมปุ่มเปิด/ปิดใช้งานและปุ่มลบไว้ด้วยกัน

### 5.6 Endpoint ที่ driver-client ใช้ดึงโมเดล active

ไม่ใช่หน้า admin แต่เป็นบริบทที่แอดมินควรรู้เวลา debug: `GET /api/rule-models/active/model.json` และ `GET /api/rule-models/active/weights.bin` (`rule_models.py:89-106`) ต้อง login ก่อน (role ใดก็ได้) หากไม่มีโมเดล active จะได้ `404` พร้อม "ไม่มีโมเดลที่เปิดใช้งานอยู่" — ตั้งใจให้แยกออกจาก network error ปกติ เพื่อให้ driver-client รู้ว่าต้อง fallback ไปใช้ EAR/MAR-only แบบเงียบๆ ไม่ต้องแจ้งเตือนผู้ใช้เป็น error

---

## 6. การ Deploy สู่ Production

สรุปย่อจาก [deployment.md](../_Documents/deployment.md) ฉบับเต็ม (เวอร์ชัน 1.1 / 19 ก.ค. 2569) — สำหรับรายละเอียดครบถ้วนให้ดูเอกสารต้นฉบับ

> **หมายเหตุสำคัญที่ต้องรู้ก่อน:** หัวข้อ 3.1/3.2 ของ deployment.md เรื่อง `NEXT_PUBLIC_WS_URL` **ล้าสมัยแล้ว ห้ามตั้งตัวแปรนี้** ทั้งสองแอป frontend derive URL ของ WebSocket จาก `NEXT_PUBLIC_API_URL` ตัวเดียวในโค้ด (`useControlCenterSocket.ts`, `useDriverMessageSocket.ts` แปลง `http(s)://` → `ws(s)://` เอง) ตั้งค่าแค่ `NEXT_PUBLIC_API_URL` บน Vercel ก็พอ

### 6.1 เป้าหมายการ Deploy

| ส่วน | ปลายทาง | หมายเหตุ |
|---|---|---|
| Driver Client (Next.js) | Vercel | แยก project |
| Control Center (Next.js) | Vercel | แยก project |
| Backend (FastAPI) | Render | ผ่าน `backend/Dockerfile` |
| Database (PostgreSQL + pgvector) | Neon | ใช้ instance ที่มีอยู่แล้ว ไม่ต้องตั้งใหม่ |

### 6.2 ลำดับการ Deploy ที่ถูกต้อง (5 ขั้นตอน)

1. **Neon** — มีอยู่แล้ว ไม่ต้องทำอะไรเพิ่ม
2. **Backend บน Render ก่อน** — ต้อง deploy ก่อนเพื่อให้ได้ URL จริงมาใส่ใน `NEXT_PUBLIC_API_URL` ของสอง frontend
3. **Driver Client บน Vercel**
4. **Control Center บน Vercel**
5. **กลับไปอัปเดต `CORS_ORIGINS` บน Render** ให้เป็นโดเมน Vercel จริงหลังจากได้ URL ทั้งสองแล้ว

### 6.3 ขั้นตอนที่ 2: Backend → Render

ไฟล์ที่มีอยู่ในโปรเจกต์แล้ว: `backend/Dockerfile` (รัน `alembic upgrade head` ก่อน `uvicorn` ทุกครั้งที่ container start), `backend/.dockerignore` (ไม่รวม `.env`/`venv/`/`tests/`), `backend/requirements.txt`

ทดสอบ local ก่อน deploy จริง:

```bash
cd backend
docker build -t driveguard-backend .
docker run -p 8000:8000 \
  -e DATABASE_URL="<neon connection string>" \
  -e CORS_ORIGINS="http://localhost:3000,http://localhost:3002" \
  driveguard-backend
curl http://localhost:8000/api/health
```

**การตั้งค่าบน Render:**

| ตั้งค่า | ค่า |
|---|---|
| Root Directory | `backend` |
| Runtime | Docker |
| Dockerfile Path | `backend/Dockerfile` (หรือ `./Dockerfile` ถ้า root directory ตั้งเป็น `backend` แล้ว) |
| Instance Type | Free |

**Environment Variables บน Render:**

| Key | ค่า | หมายเหตุ |
|---|---|---|
| `DATABASE_URL` | Neon connection string | **ต้องมี prefix `postgresql+psycopg://`** ไม่ใช่ `postgresql://` เฉยๆ (backend ใช้ driver psycopg3, ดู `backend/app/core/db.py`) |
| `CORS_ORIGINS` | `https://<driver-client>.vercel.app,https://<control-center>.vercel.app` | ตอน deploy รอบแรกใช้ localhost URLs ชั่วคราวได้ แล้วค่อยแก้ในขั้นตอนที่ 5 |
| `PORT` | **ไม่ต้องตั้งเอง** | Render ตั้งให้อัตโนมัติ Dockerfile CMD อ่านค่าจาก `${PORT}` |

**⚠️ ข้อจำกัดของ Render Free Tier (สำคัญมากสำหรับวันสอบ/เดโม):** service จะ**หลับ (sleep) หลังไม่มีการใช้งาน 15 นาที** และ cold start ใช้เวลา **30-60 วินาที**ในการปลุก ต้อง**เรียก `/api/health` ล่วงหน้า 1-2 นาทีก่อนเริ่มเดโมสด** ไม่งั้น request REST/WebSocket แรกระหว่างเดโมจะดูเหมือนค้าง (การหน่วงนี้ไม่ขัดกับ NFR-1 ที่กำหนดว่าแจ้งเตือนภายใน ≤2 วินาทีหลังเกิดเหตุการณ์วิกฤต เพราะ NFR-1 วัดตอนระบบ warm แล้ว)

### 6.4 ขั้นตอนที่ 3-4: Frontend → Vercel (ทำซ้ำ 2 รอบ)

รอบแรก Root Directory = `driver-client`, รอบสอง Root Directory = `control-center` — Vercel auto-detect framework เป็น Next.js อัตโนมัติ

ก่อน deploy ต้องตั้ง env var: `NEXT_PUBLIC_API_URL` = URL จริงของ backend บน Render (เช่น `https://driveguard-backend.onrender.com`)

โดเมนที่ได้จะมีรูปแบบ `https://driver-client-xxxx.vercel.app` และ `https://control-center-xxxx.vercel.app`

### 6.5 ขั้นตอนที่ 5: อัปเดต CORS_ORIGINS หลัง Deploy Frontend เสร็จ

1. คัดลอกโดเมน Vercel จริงทั้งสอง
2. บน Render dashboard → Environment → แก้ `CORS_ORIGINS` เป็น URL Vercel ทั้งสองคั่นด้วย comma
3. Render จะ redeploy อัตโนมัติ รอสถานะ "Live" แล้วตรวจสอบด้วย:

```bash
curl -i -X OPTIONS https://driveguard-backend.onrender.com/api/health \
  -H "Origin: https://driver-client-xxxx.vercel.app" \
  -H "Access-Control-Request-Method: GET"
# คาดหวัง header: access-control-allow-origin: https://driver-client-xxxx.vercel.app
```

### 6.6 Database → Neon

ไม่ต้องสร้าง Neon project ใหม่ — ใช้ instance `neondb` เดิม (pgvector เปิดใช้งานแล้ว ทั้ง 6 ตาราง migrate ครบแล้ว) **ข้อควรระวัง:** `DATABASE_URL` บน Render ต้องตรงกับ connection string ที่ใช้ตอน dev (`backend/.env`, ถูก gitignore) เพื่อไม่ให้ข้อมูลแตกเป็นสองฐานข้อมูลคนละที่ Neon free tier มีข้อจำกัดจำนวน connection — `backend/app/core/db.py` ใช้ SQLAlchemy default pool ซึ่งประเมินว่าเพียงพอสำหรับสเกลของโปรเจกต์จบ (10-20 ผู้ใช้ตาม BRD)

### 6.7 ข้อควรระวังก่อนเดโม

**การรัน migration อัตโนมัติทุกครั้งที่ container start:** Dockerfile CMD รัน `alembic upgrade head` ก่อน `uvicorn` ทุกครั้ง ปลอดภัยเพราะ Alembic จะข้าม migration ที่ apply ไปแล้ว แต่**ต้องทดสอบ migration ใหม่บน local กับ Neon จริงก่อนเสมอ** (`alembic upgrade head` โดยตรง) — **ห้ามให้ Render เป็นที่แรกที่รัน migration ที่ยังไม่เคยทดสอบ**

**ลำดับก่อนเริ่มเดโม:**
1. เรียก `/api/health` ล่วงหน้า 1-2 นาที เพื่อปลุก cold start
2. เปิดทั้งสอง Vercel frontend ยืนยันว่าโหลดสำเร็จ
3. รัน demo flow แบบเงียบๆ 1 รอบตาม demo script ใน [planning.md § 3 สัปดาห์ที่ 8](../_Documents/planning.md)

### 6.8 ตาราง Checklist — เมื่อมีการเปลี่ยนแปลงต้องอัปเดตอะไรตามไปด้วย

| การเปลี่ยนแปลง | ต้องอัปเดตตามด้วย |
|---|---|
| ได้ URL Render ใหม่หลัง redeploy backend | `NEXT_PUBLIC_API_URL` บนทั้งสอง Vercel project (WS URL derive อัตโนมัติ ไม่ต้องแก้แยก) |
| ได้โดเมน Vercel ใหม่หลัง redeploy/เปลี่ยนชื่อ frontend | `CORS_ORIGINS` บน Render |
| รหัสผ่าน Neon ถูก rotate | `DATABASE_URL` บน Render เท่านั้น (Vercel ไม่กระทบ) |

### 6.9 ตารางสรุป Environment Variables ทั้งหมดใน Production

| ตัวแปร | ใช้ที่ | ตัวอย่างค่า |
|---|---|---|
| `DATABASE_URL` | Render (backend) | `postgresql+psycopg://neondb_owner:***@ep-xxxx-pooler.c-3.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require` |
| `CORS_ORIGINS` | Render (backend) | `https://driver-client-xxxx.vercel.app,https://control-center-xxxx.vercel.app` |
| `NEXT_PUBLIC_API_URL` | Vercel (ทั้งสองแอป) | `https://driveguard-backend.onrender.com` |

**ห้าม commit ค่าจริงลง git เด็ดขาด** — ตั้งค่าผ่าน Render/Vercel dashboard เท่านั้น (`backend/.env` ถูก gitignore ไว้แล้ว)

---

## 7. การเฝ้าระวังและแก้ปัญหา (Monitoring & Troubleshooting)

### 7.1 Health Check Endpoint

```
GET /api/health
```

Implementation (`backend/app/main.py:33-36`) รัน `SELECT 1` กับฐานข้อมูลจริงก่อนตอบกลับ — จึงตรวจได้ทั้งสถานะ API process และการเชื่อมต่อฐานข้อมูลในคำขอเดียว:

```json
{"status": "ok", "database": "connected"}
```

ใช้ endpoint นี้เพื่อ (1) ตรวจสุขภาพระบบทั่วไป (2) ปลุก Render cold start ก่อนเดโม (ดู § 6.3, 6.7)

### 7.2 พฤติกรรม WebSocket Disconnect/Reconnect

ทั้ง Control Center (`useControlCenterSocket.ts`) และ Driver Client (`useDriverMessageSocket.ts`) ใช้กลไกเดียวกัน มีสถานะการเชื่อมต่อ 4 แบบที่แสดงผลใน UI: `connecting`, `connected`, `reconnecting`, `disabled`

**พฤติกรรมเมื่อหลุดการเชื่อมต่อ (จากโค้ดจริง):**
- เมื่อ `ws.onclose` ทำงาน (และไม่ใช่การปิดโดยตั้งใจของฝั่ง client) ระบบจะเข้าสถานะ `reconnecting` และลองเชื่อมต่อใหม่อัตโนมัติแบบ **exponential backoff**: หน่วงเวลา 1s → 2s → 4s → 8s → สูงสุดที่ **15 วินาที** ต่อรอบ
- ข้อความ WebSocket ที่ parse ไม่ได้จะถูกข้ามไปเฉยๆ ไม่ทำให้ connection พังทั้งเส้น
- ถ้าไม่มี token (ยังไม่ล็อกอิน) สถานะจะเป็น `disabled` ทันที ไม่พยายามเชื่อมต่อ

**ผลกระทบต่อการ demo/ใช้งานจริง:** ถ้าเครือข่ายกระตุกหรือ backend restart (เช่น Render redeploy หลังแก้ `CORS_ORIGINS`) ผู้ใช้ที่เปิดหน้าจออยู่จะเห็นสถานะเปลี่ยนเป็น "reconnecting" ชั่วคราว แล้วเชื่อมกลับเองภายในไม่เกิน 15 วินาทีต่อรอบ โดยไม่ต้อง refresh หน้าเว็บ

### 7.3 Cold Start Latency (Render Free Tier)

ดูรายละเอียดเต็มใน § 6.3 — สรุปคือ backend หลับหลัง idle 15 นาที ปลุกใช้เวลา 30-60 วินาที ต้องเรียก `/api/health` ล่วงหน้าก่อนช่วงที่ต้องใช้งานจริงเสมอ (เดโม, สอบ, หรือช่วงที่รู้ว่าจะมีคนใช้งานพร้อมกัน)

### 7.4 ช่องว่างด้าน Monitoring ที่ยังไม่มี (ต้องระบุให้ชัดเจน)

⚠️ โปรเจกต์นี้**ไม่มีระบบ monitoring/alerting ภายนอกใดๆ** ณ ปัจจุบัน — ไม่มี uptime monitor (เช่น UptimeRobot), ไม่มี log aggregation (เช่น Sentry, Datadog), ไม่มี metrics dashboard นอกเหนือจาก Render/Vercel/Neon dashboard ของแต่ละแพลตฟอร์มเอง การตรวจสอบสถานะระบบในปัจจุบันเป็นการ**ตรวจด้วยมือ** ผ่าน `/api/health` และการดู log บน Render dashboard โดยตรง — ยังไม่มีการตั้งค่าแจ้งเตือนอัตโนมัติเมื่อระบบล่มหรือ error rate สูงผิดปกติ นี่เป็นข้อจำกัดที่ควรพิจารณาเพิ่มเติมหากนำระบบไปใช้งานเกินระดับโปรเจกต์จบ

⚠️ **ไม่มีข้อมูล load test / stress test** ในโปรเจกต์นี้ ตัวเลขอ้างอิงเรื่องสเกล (10-20 ผู้ใช้) มาจาก BRD ในฐานะเป้าหมายการออกแบบ ไม่ใช่ผลการทดสอบจริงที่วัดได้ ดังนั้นพฤติกรรมของระบบภายใต้โหลดสูงกว่านี้ยังไม่ทราบแน่ชัด

---

**เอกสารอ้างอิงหลักที่ใช้ในการเขียนคู่มือนี้:**
- [README.md](../README.md) — การติดตั้ง, Environment Variables, Database & Migrations, Seed
- [deployment.md](../_Documents/deployment.md) — ขั้นตอน deploy แบบเต็ม
- [06-Database-Design.md](./06-Database-Design.md) — ER diagram และ data dictionary แบบละเอียด
- `backend/app/core/config.py` — กลไก fail-closed ของ JWT_SECRET
- `backend/app/services/rule_model_service.py` — กฎ validate ไฟล์โมเดล
- `backend/app/api/drivers.py`, `backend/app/services/driver_service.py` — API จัดการคนขับ
- `control-center/src/components/DriverManager.tsx`, `RuleModelManager.tsx`, `FaceCapture.tsx` — UI ฝั่งแอดมิน
- `control-center/src/lib/useControlCenterSocket.ts`, `driver-client/src/lib/useDriverMessageSocket.ts` — พฤติกรรม WebSocket reconnect
