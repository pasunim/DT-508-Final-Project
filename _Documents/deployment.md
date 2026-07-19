# Deployment Guide - DriveGuard

**เวอร์ชัน:** 1.2
**วันที่:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [SRS.md](./SRS.md), [development-plan.md](./development-plan.md)

เอกสารนี้อธิบายวิธี deploy DriveGuard ไปยัง environment จริง 3 ส่วน:

| ส่วน                         | ปลายทาง | หมายเหตุ                                                             |
| -------------------------------- | -------------- | ---------------------------------------------------------------------------- |
| Driver Client (Next.js)          | Vercel         | แยก project                                                               |
| Control Center (Next.js)         | Vercel         | แยก project                                                               |
| Backend (FastAPI)                | Render         | ผ่าน Dockerfile (`backend/Dockerfile`)                                 |
| Database (PostgreSQL + pgvector) | Neon           | ใช้ instance ที่มีอยู่แล้ว - ไม่ต้องตั้งใหม่ |

สถาปัตยกรรมเดียวกับที่ระบุใน [SRS.md § 2.1](./SRS.md#21-มุมมองผลิตภัณฑ์-product-perspective) เพียงแต่เปลี่ยนจาก localhost เป็นโดเมนจริงของแต่ละบริการ

> **สถานะการพัฒนาจริง (19 ก.ค. 2569):** ขั้นตอน deploy backend/frontend ผ่าน Render/Vercel/Neon ด้านล่างยัง**ใช้ได้จริง**ตามที่เขียนไว้ (Docker/CORS/migration/Neon connection) แต่หัวข้อ **3.1/3.2 เรื่อง `NEXT_PUBLIC_WS_URL` ล้าสมัยแล้ว — ห้ามตั้งตัวแปรนี้**: backend มี **WebSocket ใช้งานจริงแล้ว** (`WS /api/ws/control-center`, `WS /api/ws/driver`) แต่ทั้งสองแอป frontend **derive WS URL จาก `NEXT_PUBLIC_API_URL` ตัวเดียว** ในโค้ด (`useControlCenterSocket.ts`, `useDriverMessageSocket.ts` แปลง `http(s)://` เป็น `ws(s)://` เอง) ไม่ได้อ่าน `NEXT_PUBLIC_WS_URL` แยกต่างหาก - ตั้งแค่ `NEXT_PUBLIC_API_URL` บน Vercel ตัวเดียวก็พอ ทั้งสองแอปเรียก REST จริงผ่าน `src/lib/api.ts` แล้วเช่นกัน (ไม่ใช่ mockup อีกต่อไป — ไฟล์ `mock-data.ts` ถูกลบออกแล้ว เหลือแค่ `severity.ts` ที่ export config สีจริงที่ใช้งาน) ดูรายละเอียดที่ [README.md § ความแตกต่างจากแผนเดิม](../README.md#ความแตกต่างจากแผนเดิม)

---

## 1. ภาพรวมการเชื่อมต่อระหว่าง environment

```
[Vercel] driver-client.vercel.app        ─┐
[Vercel] control-center.vercel.app       ─┼──► [Render] driveguard-backend.onrender.com ──► [Neon] postgres + pgvector
                                          │         (Dockerfile, CORS allow-list)
                                          │
                              WebSocket + REST (HTTPS/WSS)
```

**ลำดับการ deploy ที่ถูกต้อง (สำคัญ):**

1. Neon (มีอยู่แล้ว ไม่ต้องทำอะไรเพิ่ม)
2. Backend บน Render - ต้อง deploy ก่อน เพราะต้องได้ URL จริงมาใส่เป็น `NEXT_PUBLIC_API_URL` ในสองแอป frontend
3. Driver Client บน Vercel
4. Control Center บน Vercel
5. กลับไปอัปเดต `CORS_ORIGINS` บน Render ให้เป็นโดเมน Vercel จริงหลังจากได้ URL แล้ว (ดูข้อ 4)

---

## 2. Backend → Render (Dockerfile)

### 2.1 ไฟล์ที่เกี่ยวข้อง (มีอยู่แล้วใน repo)

- `backend/Dockerfile` - build image, รัน `alembic upgrade head` ก่อน start ทุกครั้งที่ container เริ่มทำงาน
- `backend/.dockerignore` - กัน `.env`/`venv/`/`tests/` หลุดเข้า image
- `backend/requirements.txt` - dependency ทั้งหมด

**ทดสอบแล้วจริงว่า build และรันได้บนเครื่อง local:**

```bash
cd backend
docker build -t driveguard-backend .
docker run -p 8000:8000 \
  -e DATABASE_URL="<neon connection string>" \
  -e CORS_ORIGINS="http://localhost:3000,http://localhost:3002" \
  driveguard-backend
curl http://localhost:8000/api/health
# → {"status":"ok","database":"connected"}
```

### 2.2 ขั้นตอนตั้งค่าบน Render

1. เข้า [render.com](https://render.com) → **New** → **Web Service**
2. เชื่อมต่อ GitHub repo `DT-508-Final-Project`
3. ตั้งค่า:

   | ฟิลด์      | ค่า                                                                                                         |
   | --------------- | -------------------------------------------------------------------------------------------------------------- |
   | Root Directory  | `backend`                                                                                                    |
   | Runtime         | **Docker**                                                                                               |
   | Dockerfile Path | `backend/Dockerfile` (หรือ `./Dockerfile` ถ้า Root Directory ตั้งเป็น `backend` แล้ว) |
   | Instance Type   | Free (พอสำหรับ demo/final project)                                                                     |
4. เพิ่ม Environment Variables (Render dashboard → Environment):

   | Key              | Value                                                                      | หมายเหตุ                                                                                                                                                                                                        |
   | ---------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `DATABASE_URL` | connection string จาก Neon (รูปแบบ`postgresql+psycopg://...`)   | **ต้องมี prefix `postgresql+psycopg://`** ไม่ใช่ `postgresql://` เฉยๆ เพราะ backend ใช้ driver psycopg3 (ดู `backend/app/core/db.py`)                                             |
   | `CORS_ORIGINS` | `https://<driver-client>.vercel.app,https://<control-center>.vercel.app` | ตั้งเป็น`http://localhost:3000,http://localhost:3002` ไปก่อนได้ในตอน deploy ครั้งแรก แล้วค่อยกลับมาแก้เป็นโดเมน Vercel จริงหลังขั้นตอนที่ 3 |
   | `PORT`         | ไม่ต้องตั้งเอง                                               | Render กำหนดให้อัตโนมัติ และ`CMD` ใน Dockerfile อ่านจาก `${PORT}` อยู่แล้ว                                                                                                     |
5. กด **Create Web Service** - Render จะ build image จาก Dockerfile และรัน `alembic upgrade head && uvicorn ...` ให้อัตโนมัติทุกครั้งที่ deploy ใหม่ (**migration รันตอน start เสมอ - ดูข้อควรระวังข้อ 5.1**)
6. หลัง deploy สำเร็จ จะได้ URL ลักษณะ `https://driveguard-backend.onrender.com` - ทดสอบด้วย:

   ```bash
   curl https://driveguard-backend.onrender.com/api/health
   ```

### 2.3 ข้อจำกัดของ Render Free Tier ที่ต้องรู้ก่อน demo

- **Cold start:** service จะ sleep หลังไม่มี request 15 นาที และใช้เวลา 30-60 วินาทีในการปลุกขึ้นมาครั้งแรก - **ต้องเปิดหน้าเว็บ/เรียก `/api/health` ล่วงหน้าก่อน demo จริงอย่างน้อย 1-2 นาที** ไม่งั้น request แรกของ WebSocket/REST ระหว่าง demo จะดูเหมือนค้าง
- Latency เพิ่มจาก cold start ไม่เกี่ยวกับ NFR-1 (≤ 2 วินาทีหลัง critical event) เพราะ NFR-1 วัดตอนระบบ "warm" อยู่แล้วระหว่างการใช้งานต่อเนื่อง

---

## 3. Frontend → Vercel (Driver Client + Control Center)

ทั้งสองแอปเป็น Next.js 16 (App Router) แยก Vercel project กัน เพราะเป็นคนละ deployment target (คนขับ vs ศูนย์ควบคุม) ตามที่ระบุใน [SRS.md § 1.2](./SRS.md#12-ขอบเขตของผลิตภัณฑ์-product-scope)

### 3.1 ขั้นตอน (ทำซ้ำ 2 รอบ - ครั้งละแอป)

1. เข้า [vercel.com](https://vercel.com) → **Add New** → **Project**
2. เลือก repo `DT-508-Final-Project`
3. ตั้งค่า **Root Directory**:

   - รอบแรก: `driver-client`
   - รอบสอง: `control-center`
4. Framework Preset: Vercel ตรวจจับ Next.js ให้อัตโนมัติ ไม่ต้องแก้ Build/Output settings
5. เพิ่ม Environment Variable ก่อนกด Deploy:

   | Key                     | Value                                                                                     |
   | ----------------------- | ----------------------------------------------------------------------------------------- |
   | `NEXT_PUBLIC_API_URL` | `https://driveguard-backend.onrender.com` (URL จริงจากข้อ 2.2)                |
6. กด **Deploy** - จะได้โดเมนลักษณะ `https://driver-client-xxxx.vercel.app` และ `https://control-center-xxxx.vercel.app`

**หมายเหตุสำคัญ:** ทั้งสองแอปเรียก backend จริงผ่าน `NEXT_PUBLIC_API_URL` (`src/lib/api.ts`) แล้ว ไม่ใช่ mockup อีกต่อไป — ตั้งค่าตัวแปรนี้ให้ถูกต้องก่อน deploy เสมอ ไม่ต้องตั้ง `NEXT_PUBLIC_WS_URL` แยก (ดูเหตุผลในข้อ 3.2)

### 3.2 ไม่ต้องตั้ง `NEXT_PUBLIC_WS_URL` แยกจาก `NEXT_PUBLIC_API_URL`

Backend มี WebSocket ใช้งานจริงที่ `WS /api/ws/control-center` และ `WS /api/ws/driver` (ดู [README.md § API Endpoints สรุป](../README.md#api-endpoints-สรุป)) แต่โค้ด client (`useControlCenterSocket.ts`, `useDriverMessageSocket.ts`) **แปลง `NEXT_PUBLIC_API_URL` เป็น WS URL เองที่ runtime** (`http://`→`ws://`, `https://`→`wss://`) จึงไม่มีตัวแปร `NEXT_PUBLIC_WS_URL` ในระบบจริง - ตั้งแค่ `NEXT_PUBLIC_API_URL` เป็น `https://...` ตัวเดียว ระบบจะต่อ WebSocket ผ่าน `wss://` ให้อัตโนมัติ (เบราว์เซอร์ block `ws://` ธรรมดาจากหน้าเว็บ `https://` อยู่แล้ว - mixed content)

### 3.3 หลัง deploy เสร็จทั้งสองแอป - ย้อนกลับไปอัปเดต CORS

1. คัดลอกโดเมน Vercel จริงของทั้งสองแอปจากข้อ 3.1
2. กลับไปที่ Render dashboard → Environment → แก้ `CORS_ORIGINS` เป็น:
   ```
   https://driver-client-xxxx.vercel.app,https://control-center-xxxx.vercel.app
   ```
3. Render จะ redeploy service อัตโนมัติเมื่อ environment variable เปลี่ยน - รอจนสถานะเป็น "Live" แล้วทดสอบ CORS:
   ```bash
   curl -i -X OPTIONS https://driveguard-backend.onrender.com/api/health \
     -H "Origin: https://driver-client-xxxx.vercel.app" \
     -H "Access-Control-Request-Method: GET"
   # ต้องเห็น access-control-allow-origin: https://driver-client-xxxx.vercel.app
   ```

---

## 4. Database → Neon (ไม่ต้องตั้งค่าเพิ่ม)

Neon instance ที่ใช้อยู่ตอนนี้ (`neondb`) มี `pgvector` extension เปิดใช้งานแล้ว และมี schema ครบทั้ง 6 ตาราง (`users`, `drivers`, `face_embeddings`, `trips`, `events`, `rule_models`) ผ่าน Alembic migration ที่รันไปแล้วในขั้นตอนพัฒนา - **ไม่ต้องสร้าง Neon project ใหม่สำหรับ production** ใช้ instance เดียวกันได้เลยเพราะเป็น prototype ระดับ final project (ดู BRD.md ข้อ 3.2 เรื่องขอบเขต ไม่ใช่ production scale)

**สิ่งที่ต้องระวัง:**

- connection string ที่ใช้บน Render ต้องเป็นตัวเดียวกับที่ backend ใช้ตอน dev (เพื่อไม่ให้ข้อมูลแยกฐาน) - คัดลอกจาก `backend/.env` โดยตรง (ห้าม commit ไฟล์นี้ขึ้น git - อยู่ใน `.gitignore` แล้ว)
- Neon free tier มี connection limit จำกัด - ถ้า backend เปิด connection pool ขนาดใหญ่เกินไปตอน production อาจถูก Neon ตัดการเชื่อมต่อ ปัจจุบัน `backend/app/core/db.py` ใช้ SQLAlchemy default pool ซึ่งเพียงพอสำหรับ scale ระดับ final project (10-20 คน ตาม BRD.md)

---

## 5. ข้อควรระวังก่อน Demo จริง

### 5.1 Migration รันอัตโนมัติทุกครั้งที่ Render start container

`Dockerfile` ตั้งให้รัน `alembic upgrade head` ก่อน `uvicorn` ทุกครั้ง (ดู `CMD` ใน `backend/Dockerfile`) ซึ่งปลอดภัยสำหรับ solo dev เพราะ Alembic ข้าม migration ที่ apply ไปแล้วโดยอัตโนมัติ - แต่ถ้าจะแก้ schema กระทันหันก่อน demo ให้ทดสอบ migration บนเครื่อง local กับ Neon จริงก่อนเสมอ (`alembic upgrade head` ตรงๆ) อย่าปล่อยให้ Render เป็นที่แรกที่รัน migration ใหม่ที่ยังไม่เคยทดสอบ

### 5.2 ลำดับการเปิดระบบก่อน demo (เรียงตามข้อ 5.1 ด้านบน)

1. เปิด `https://driveguard-backend.onrender.com/api/health` ทิ้งไว้ล่วงหน้า 1-2 นาที (ปลุก cold start)
2. เปิด Driver Client และ Control Center บน Vercel ทดสอบว่าโหลดหน้าได้ปกติ
3. ทดสอบ flow หลักอย่างน้อย 1 รอบแบบเงียบๆ ก่อนขึ้น demo จริงตามสคริปต์ demo ใน [planning.md § 3 สัปดาห์ที่ 8](./planning.md)

### 5.3 Environment variable ที่ต้องอัปเดตคู่กันเสมอ (checklist)

| เปลี่ยนอะไร                                                                                           | ต้องอัปเดตที่ไหนด้วย                                                   |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Deploy backend ใหม่ได้ URL Render เปลี่ยน                                                          | `NEXT_PUBLIC_API_URL` บน Vercel ทั้งสองโปรเจกต์ (WS URL derive ตามอัตโนมัติ) |
| Deploy frontend ใหม่ได้โดเมน Vercel เปลี่ยน (เช่น เปลี่ยนชื่อโปรเจกต์) | `CORS_ORIGINS` บน Render                                                               |
| หมุน (rotate) รหัสผ่าน Neon                                                                          | `DATABASE_URL` บน Render เท่านั้น (ไม่กระทบ Vercel)                    |

---

## 6. สรุป Environment Variables ทั้งหมด

| ตัวแปร            | ใช้ที่                           | ตัวอย่างค่า                                                                                                                   |
| ----------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`        | Render (backend)                       | `postgresql+psycopg://neondb_owner:***@ep-xxxx-pooler.c-3.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require` |
| `ENVIRONMENT`         | Render (backend)                       | `production` — **ต้องตั้ง** ไม่งั้น backend จะ raise error ตอน start ถ้ายังใช้ `JWT_SECRET` ค่า dev default (fail-closed กันลืมตั้ง secret) |
| `JWT_SECRET`          | Render (backend)                       | ค่าลับยาวสุ่มขึ้นมา เช่นจาก `openssl rand -hex 32` — **ต้องตั้งคู่กับ `ENVIRONMENT=production`** (ไม่งั้นใครก็ปลอม token admin ได้ด้วย secret ที่ commit อยู่ใน repo) |
| `CORS_ORIGINS`        | Render (backend)                       | `https://driver-client-xxxx.vercel.app,https://control-center-xxxx.vercel.app`                                                         |
| `NEXT_PUBLIC_API_URL` | Vercel (driver-client, control-center) | `https://driveguard-backend.onrender.com` (client แปลงเป็น `wss://` เองสำหรับ WebSocket - ไม่มี `NEXT_PUBLIC_WS_URL` แยก)                                                                                              |
| `REDIS_URL`           | Render (backend) — ไม่บังคับ           | `redis://...` — ถ้าไม่ตั้ง backend ทำงานแบบ local-memory-only (WS ใช้ได้ปกติที่ 1 worker); ต้องตั้งถ้าจะรัน `UVICORN_WORKERS` มากกว่า 1 หรือหลาย instance (ดู `backend/app/core/ws_manager.py`) |

ห้าม commit ค่าจริงของตัวแปรเหล่านี้ลง git - ตั้งผ่าน dashboard ของ Render/Vercel โดยตรงเท่านั้น (`backend/.env` อยู่ใน `.gitignore` แล้ว)

## 7. รันทั้งระบบด้วย docker-compose (ทางเลือก all-in-one สำหรับ dev/demo/self-host)

นอกจาก deploy แบบแยก service (Render/Vercel/Neon) แล้ว มี `docker-compose.yml` ที่ root สำหรับรัน **ครบทั้ง 5 service** ในเครื่องเดียว โดยไม่ต้องต่อ Neon หรือติดตั้ง Node/Python เอง (เหมาะกับ dev/demo ที่ไม่มีเน็ต หรือ self-host จริง):

```bash
# ที่ root ของ repo
docker compose up --build
# สร้าง+รัน redis + db (pgvector pg18) + backend + driver-client + control-center

docker compose exec backend python -m app.seed   # seed admin/operator ครั้งแรก

# driver-client:   http://localhost:3000
# control-center:  http://localhost:3002  (login: admin@driveguard.app / admin123)
# backend:         http://localhost:8000  (health: /api/health)
# db:              localhost:5432          (driveguard/driveguard/driveguard)
# redis:           localhost:6379          (pub/sub backplane ให้ backend ใช้ — ไม่มี UI)

docker compose down               # หยุด — ข้อมูลยังอยู่ใน named volume driveguard_pgdata
docker compose down -v            # หยุด + ล้างข้อมูลทั้งหมด
```

**ยืนยันแล้วด้วยการทดสอบจริง** (ไม่ใช่แค่ทฤษฎี):
- build ผ่านทั้ง 3 image (backend, driver-client, control-center) — ทั้ง 2 frontend ใช้ `output: "standalone"` (multi-stage Dockerfile, non-root user, ~300-350MB ต่อ image)
- ทุก service ขึ้นและเชื่อมต่อกันได้ครบ รวมถึง **WebSocket real-time** (control-center แสดง "เชื่อมต่อแล้ว (real-time)" ผ่าน standalone server จริง ไม่ใช่ dev server)
- ใช้ **named volume `driveguard_pgdata`** — ข้อมูลคงอยู่ข้าม `down`/`up` แม้ทั้ง 5 container ถูกลบแล้วสร้างใหม่ (ทดสอบ full-stack redeploy: login ยังทำงานได้โดยไม่ต้อง seed ซ้ำ)
- migration เป็น **no-op** ถ้า schema ตรงกับที่ migrate ไปแล้ว — redeploy จึงไม่มีความเสี่ยงทำลายข้อมูลเดิม

**DB strategy:** local dev (รันแยก `npm run dev`/`uvicorn --reload`) แนะนำให้ต่อ **Neon** ตาม `backend/.env` ตามปกติ (เร็วกว่า ไม่ต้องรัน Postgres เอง) — ส่วน `docker compose up` ใช้ **Postgres ของ compose เอง** (`DATABASE_URL` ถูก override โดย compose, `.env` ที่มี Neon ถูก `.dockerignore` จึงไม่หลุดเข้า image) — local dev ไม่ต้องตั้ง `ENVIRONMENT=production` จึงใช้ `JWT_SECRET` dev default ได้

**Concurrency:** DB connection pool ตั้งไว้ที่ `pool_size=10, max_overflow=20` (รวม 30 connection ต่อ backend process) ทดสอบแล้วรองรับ 40 concurrent request พร้อมกันได้ — เกินพอสำหรับเป้าหมาย ~20 ผู้ใช้พร้อมกัน `UVICORN_WORKERS` ตั้งเป็น `1` โดยตั้งใจ (ปรับผ่าน env ได้) เพราะ WebSocket connection manager เก็บ state ใน memory process เดียว — scale เกิน 1 worker/instance ต้องเพิ่ม Redis pub/sub backplane ก่อน (ดู § 7.1 ด้านล่าง — ตอนนี้เพิ่มแล้วเป็น optional)

**Security:** dependency ทั้ง 3 service ผ่าน CVE scan แล้ว (`pip-audit`, `npm audit`) ไม่มีช่องโหว่ที่รู้จักค้างอยู่ ณ วันที่ตรวจ — backend อัปเกรดเป็น `fastapi==0.139.2`/`starlette==1.3.1`/`pyjwt==2.13.0`/`python-dotenv==1.2.2`, frontend ใช้ `overrides` บังคับ `node-fetch@^2.7.0`/`postcss@^8.5.10` ที่ patch แล้ว

### 7.1 Redis — pub/sub backplane สำหรับ WebSocket broadcast ข้าม process (optional, scale-readiness)

เพิ่ม service `redis` (image `redis:8-alpine`) ใน `docker-compose.yml` เพื่อให้ `app/core/ws_manager.py` broadcast event ข้าม **หลาย backend process/instance** ได้ (เตรียมพร้อมสำหรับ scale เกิน `UVICORN_WORKERS=1` หรือรันหลาย instance ข้างหลัง load balancer ในอนาคต) — **ไม่ใช่สิ่งที่จำเป็นสำหรับการทำงานปกติ**: ระบบปัจจุบันรันแบบ single-worker (ตามที่บันทึกไว้ใน § "Concurrency" ด้านบน) และทำงานได้ครบถ้วนโดยไม่มี Redis เลย

**วิธีทำงาน:**
- ถ้าตั้ง env var `REDIS_URL` (เช่น `redis://redis:6379/0` ใน compose หรือ `redis://localhost:6379/0` ตอน dev) — `ws_manager.py` จะ publish/subscribe ผ่าน Redis เพื่อให้ instance อื่นที่มี client subscribe อยู่ broadcast ต่อได้เช่นกัน
- ถ้า**ไม่ตั้ง** `REDIS_URL` เลย — ระบบ fallback เป็น **local-only broadcast เหมือนเดิมทุกประการ** (พฤติกรรมเดียวกับก่อนมี Redis) — **backward compatible 100%** ไม่กระทบ deployment เดิมที่ยังไม่ได้ตั้งตัวแปรนี้
- ยืนยันด้วยการทดสอบจริงแบบ 2-process: รัน backend 2 process ชี้ไป Redis เดียวกัน แล้วยืนยันว่า event ที่เกิดที่ process หนึ่ง broadcast ไปถึง client ที่ต่ออยู่กับอีก process ได้จริง (ดู [test-plan.md § TC-4.4-03](./test-plan.md#tc-4-4-03--scale-readiness-broadcast-ข้าม-backend-process-ผ่าน-redis-pub-sub))

**Environment variable ที่เกี่ยวข้อง:**

| ตัวแปร | จำเป็นไหม | ค่าใน docker-compose | ค่าถ้า deploy แยก (Render) |
|---|---|---|---|
| `REDIS_URL` | ไม่จำเป็น (optional) | `redis://redis:6379/0` (ตั้งให้อัตโนมัติใน compose) | ไม่ต้องตั้งถ้ารันแบบ single-worker/instance เดียว — ถ้าจะ scale เกิน 1 worker ในอนาคตต้องเพิ่ม Redis service แยกต่างหาก (เช่น Render Redis หรือ Upstash) แล้วตั้งค่านี้ |

การ deploy ปัจจุบันผ่าน Render (§ 2) ยังคงรันแบบ single-worker (`UVICORN_WORKERS=1`) จึง**ไม่จำเป็นต้องเพิ่ม Redis service บน Render** ตอนนี้ — Redis เป็นเพียงการเตรียมความพร้อมสำหรับการ scale ในอนาคต ไม่ใช่ requirement ของ deployment ปัจจุบัน
