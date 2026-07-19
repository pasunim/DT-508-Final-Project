# Resource Sizing - DriveGuard

**เวอร์ชัน:** 1.1
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [deployment.md](../_Documents/deployment.md), [BRD.md](../_Documents/BRD.md), [SRS.md](../_Documents/SRS.md), [06-Database-Design.md](./06-Database-Design.md), [test-plan.md](../_Documents/test-plan.md), [03-System-Architecture-Design.md](./03-System-Architecture-Design.md)

### ประวัติการแก้ไข (Revision History)

| เวอร์ชัน | วันที่ | รายละเอียดการเปลี่ยนแปลง |
|---|---|---|
| 1.0 | 19 ก.ค. 2569 | ฉบับแรก |
| 1.1 | 19 ก.ค. 2569 | เพิ่มหัวข้อ 2.1 sizing สำหรับ Redis (optional pub/sub backplane ใน `docker-compose.yml`/`ws_manager.py`) และอัปเดตหัวข้อ 6 (Infrastructure Summary) ให้ครอบคลุม Redis |

---

เอกสารนี้สรุปขนาดทรัพยากร (compute/storage/network/client device) ที่ DriveGuard ใช้จริงในสถานะปัจจุบัน (prototype ระดับ final project) และประมาณการทรัพยากรที่ต้องใช้เพิ่มถ้าจะขยายไปสู่ fleet ขนาดเล็กจริง (10-50 คัน) โดยแยกตัวเลขทั้งสองระดับให้ชัดเจนตลอดทั้งเอกสาร — **ตัวเลขที่มาจากการวัดจริง/ค่าที่ตั้งไว้ในโค้ดจะไม่มี prefix พิเศษ ส่วนตัวเลขที่เป็นการประมาณการ/สมมติฐานจะขึ้นต้นด้วย "⚠️ ประมาณการ" เสมอ** เพื่อไม่ให้ปนกับข้อมูลที่วัดผลจริง

---

## 1. สมมติฐานและนิยามระดับ Scale

DriveGuard เป็น prototype ระดับ final project ไม่ใช่ระบบ production ตามที่ระบุชัดเจนใน [BRD.md § 3.2 ไม่อยู่ในขอบเขต](../_Documents/BRD.md) — "การรองรับผู้ใช้งานพร้อมกันระดับ production scale (หลักพัน-หมื่นคัน)" ถูกตัดออกจากขอบเขตโดยตรง เพราะ "เกินขอบเขตทรัพยากรและเวลาของ final project - ทดสอบที่ระดับ 10-20 คันเท่านั้น" เอกสารฉบับนี้จึงแบ่งตัวเลข sizing เป็น 2 ระดับ:

| ระดับ | นิยาม | สถานะข้อมูล | อ้างอิง |
|---|---|---|---|
| **Scale ปัจจุบัน (Prototype)** | ผู้ทดสอบ/คนขับจำลอง 10-20 คนพร้อมกัน, เดินระบบจริงบน Render free / Vercel free / Neon free | ตัวเลขที่วัดได้จริงจากโค้ด/config ที่ deploy อยู่ | BRD.md §3.2, §6 ข้อ 1 และ 4 |
| **Scale โครงการจริงขนาดเล็ก (Projected)** | fleet สมมติ 10-50 คัน (เช่น บริษัทขนส่งขนาดเล็ก-กลาง) ที่อาจนำระบบไปใช้ต่อยอดนอกบริบทวิชา | ⚠️ ประมาณการทั้งหมด — ยังไม่เคยรันจริงที่ scale นี้ ไม่มี stress test รองรับ | ประมาณการของผู้จัดทำเอกสาร โดยอิงโครงสร้างระบบจริง |

**ข้อควรระวังสำคัญ:** ไม่มีการทำ load test หรือ stress test ที่ scale ใดๆ มาก่อน (ไม่ปรากฏใน test-plan.md ว่ามี performance/load testing) ตัวเลขในหัวข้อ "current" ด้านล่างคือค่าที่**ตั้งไว้ในโค้ด/infrastructure config**หรือวัดจาก build output จริง ไม่ใช่ผลจากการทดสอบภาระงาน (load) จริง — ส่วนตัวเลขระดับ "โครงการจริงขนาดเล็ก" ทั้งหมดเป็น**การประมาณการ**ที่ต้องตรวจสอบด้วยการทดสอบจริงก่อนนำไปใช้งานจริง

---

## 2. Server Sizing — Backend API Server

Backend เป็น FastAPI ตัวเดียวรันบน Render ผ่าน Docker (`backend/Dockerfile`, base image `python:3.12-slim`) ทำหน้าที่เป็น CRUD API + JWT auth + WebSocket relay เท่านั้น — **ไม่มี ML inference ฝั่ง server** เพราะ face detection/recognition (face-api.js), EAR/MAR landmark (MediaPipe) และ rule model inference (TFJS) ทั้งหมดรันฝั่ง browser ของ client ตามที่ยืนยันใน `backend/requirements.txt` (14 dependency ที่ pin ไว้: fastapi, uvicorn[standard], sqlalchemy, alembic, psycopg[binary], pgvector, pydantic-settings, python-dotenv, bcrypt, pyjwt, email-validator, reportlab, python-multipart, redis — **ไม่มี** opencv-python/dlib/tensorflow/torch) และคอมเมนต์ใน `backend/app/models/face_embedding.py:11-13` ที่อธิบายว่าเลือก face-api.js (128 มิติ, รันฝั่ง browser) แทนแผนเดิม DeepFace (512 มิติ) โดยเจตนาเพื่อเลี่ยงการเพิ่ม dependency หนักฝั่ง server

| รายการ | Scale ปัจจุบัน (Render Free) | ⚠️ ประมาณการสำหรับ Fleet 10-50 คัน | เหตุผล |
|---|---|---|---|
| CPU | Shared CPU (ไม่ระบุ vCPU แน่นอน — Render free tier ใช้ CPU แบบ shared/burst) | ⚠️ ประมาณการ 1-2 vCPU (dedicated) | ไม่มี ML inference ฝั่ง server ภาระงานหลักคือ FastAPI async I/O (DB query + WebSocket broadcast) ซึ่งเบากว่า CPU-bound workload มาก แต่ shared CPU ของ tier ฟรีมีปัญหาเรื่อง cold start ไม่ใช่ CPU ไม่พอ |
| Memory | ⚠️ ประมาณการ ~512MB (ค่ามาตรฐานทั่วไปของ Render free web service instance — ไม่พบตัวเลขยืนยันเป็นลายลักษณ์อักษรใน deployment.md ฉบับปัจจุบัน) | ⚠️ ประมาณการ 1-2GB | FastAPI + SQLAlchemy connection pool + WebSocket connection state ต่อ client เก็บใน memory ของ process เดียวเป็นหลัก แม้ docker-compose.yml จะตั้ง `REDIS_URL=redis://redis:6379/0` ให้ backend เชื่อมกับ Redis service เพื่อรองรับ multi-worker/multi-instance WS broadcast และ driver presence tracking (`backend/app/core/ws_manager.py`) แต่ปัจจุบันรันเพียง 1 worker/instance บน Render free tier จึง Redis backplane นี้ยังไม่ได้ถูกใช้ประโยชน์เต็มที่ ยิ่งจำนวน concurrent WebSocket connection มาก ยิ่งต้องการ memory มากขึ้นตามสัดส่วน |
| Instance/Tier | **Free** — ตาม `deployment.md:74` ระบุตรงว่า "Free (พอสำหรับ demo/final project)" | ⚠️ ประมาณการ Render "Starter" หรือเทียบเท่า (always-on, ไม่ sleep) | Cold start (sleep หลังไม่มี request 15 นาที, ใช้เวลา 30-60 วินาทีปลุกครั้งแรก — `deployment.md:91`) ยอมรับได้สำหรับ demo ที่ warm ล่วงหน้า แต่ไม่เหมาะกับศูนย์ควบคุมที่ต้องรับ alert แบบ always-on จริง |
| Concurrent WebSocket connections | ⚠️ ประมาณการ ≤ 20-21 connection พร้อมกัน (10-20 driver + 1 operator dashboard) | ⚠️ ประมาณการ 10-50 driver connection + N operator dashboard connection (สมมติ 2-5 จอ) = ⚠️ ประมาณการ 15-55 connection พร้อมกัน | แต่ละ driver ที่กำลังขับ (`WS /api/ws/driver`) และแต่ละหน้าจอ control-center ที่เปิดอยู่ (`WS /api/ws/control-center`) ถือ connection คนละ 1 เส้นตามสถาปัตยกรรมจริง — ยังไม่เคยทดสอบว่า Render free tier รองรับ concurrent WS ได้กี่ connection พร้อมกันจริง |
| Migration cost ต่อการ deploy/restart | รัน `alembic upgrade head` ทุกครั้งที่ container start (`backend/Dockerfile` CMD, `deployment.md:82`, `152-154`) | เหมือนเดิม — ไม่เปลี่ยนตาม scale | เป็นต้นทุนคงที่ต่อ cold start ไม่ขึ้นกับจำนวน driver แต่ซ้ำเติมปัญหา cold-start latency ทุกครั้งที่ sleep แล้วตื่น |

**ประเด็นที่ต้องแก้ก่อนขยับไป fleet จริง:** SQLAlchemy engine ใน `backend/app/core/db.py:6` ตั้งแบบ `create_engine(settings.database_url, pool_pre_ping=True)` โดยไม่ระบุ `pool_size`/`max_overflow` เอง (ใช้ default ของ SQLAlchemy) — `deployment.md:146` ระบุตรงว่า config นี้ "เพียงพอสำหรับ scale ระดับ final project (10-20 คน)" แต่เตือนว่าถ้า pool ใหญ่เกินไปตอน scale ขึ้นจริงอาจถูก Neon free-tier ตัด connection ดังนั้นการขยับไป fleet 10-50 คันจำเป็นต้อง tune `pool_size`/`max_overflow` อย่างชัดเจน ไม่ใช่ปล่อย default ต่อไป

### 2.1 Redis Sizing (Optional Pub/Sub Backplane)

`backend/app/core/ws_manager.py` เชื่อมต่อ Redis เฉพาะเมื่อตั้ง `REDIS_URL` เท่านั้น (ดู [03-System-Architecture-Design.md § 4.1](./03-System-Architecture-Design.md#41-redis-pubsub-backplane-optional)) — เป็น component ที่เพิ่มมาเพื่อ **scale-readiness** สำหรับกรณีต้อง run backend มากกว่า 1 worker/instance พร้อมกัน **ไม่ใช่ข้อกำหนดของการทำงานปกติ** ที่ scale ปัจจุบัน (10-20 คนทดสอบ, 1 worker) ระบบทำงานเหมือนเดิมทุกประการโดยไม่ต้องมี Redis เลย

| รายการ | Scale ปัจจุบัน (docker-compose, 1 backend worker) | ⚠️ ประมาณการสำหรับ Fleet 10-50 คัน (ถ้าขยับเป็น multi-worker) | เหตุผล |
|---|---|---|---|
| จำเป็นต้องมีหรือไม่ | **ไม่จำเป็น** — `docker-compose.yml` มี service `redis` และตั้ง `REDIS_URL` ให้ `backend` แล้ว แต่ backend ยังรันแค่ 1 worker จึงยังไม่ได้ใช้ประโยชน์จาก pub/sub จริง (ไม่มี process อื่นให้ sync ด้วย) | ⚠️ จำเป็นก็ต่อเมื่อขยับ backend เป็นมากกว่า 1 worker/instance (เช่น Render ที่ scale เป็นหลาย instance หรือ uvicorn ที่ตั้ง `--workers > 1`) | Redis แก้ปัญหา WebSocket connection state ที่แยกกันคนละ process — ไม่มีประโยชน์ถ้ามี process เดียว |
| CPU/Memory ของ Redis instance | `redis:8-alpine` image — footprint เบามาก (ไม่มีตัวเลขวัดจริงจาก container นี้โดยเฉพาะ แต่ Redis ทั่วไปใช้ CPU/memory ต่ำมากสำหรับ workload pub/sub + presence key ขนาดเล็กเท่านี้) | ⚠️ ประมาณการยังคงต่ำมาก แม้ที่ 50 คัน เพราะข้อมูลที่ Redis เก็บมีแค่ pub/sub message ชั่วคราว (ไม่ persist) และ presence key ขนาดเล็ก (`SET` ของ instance_id ต่อ driver, TTL 30 วินาที) — ไม่ใช่ cache ข้อมูลขนาดใหญ่ | ไม่มี persistent storage สะสม (ไม่ใช้ RDB/AOF ที่ config ไว้ในโปรเจกต์นี้) ข้อมูลทั้งหมดเป็น pub/sub แบบ fire-and-forget + presence key ที่หมดอายุเองใน 30 วินาที |
| Storage | ไม่มีนัยสำคัญ — ไม่มีการ persist ข้อมูลลง disk (ไม่ mount volume ให้ Redis ใน `docker-compose.yml`) | เหมือนเดิม — ไม่โตตามจำนวนคัน เพราะไม่ persist | pub/sub channel และ presence key เป็น ephemeral ทั้งหมด ไม่ใช่ data store |
| Network | 1 connection ต่อ backend worker ไปยัง Redis (pub/sub + heartbeat ทุก 10 วินาทีต่อ driver ที่ online) | ⚠️ ประมาณการเพิ่มตามจำนวน worker ไม่ใช่ตามจำนวนคันโดยตรง | แต่ละ worker เปิด 1 pub/sub connection ไม่ว่าจะมีกี่ driver ต่ออยู่กับ worker นั้น |
| Deploy production ปัจจุบัน | **ยังไม่ได้ตั้ง `REDIS_URL` บน Render** — production ยังรันแบบ local-only เหมือนก่อนมี Redis (Render ปัจจุบัน deploy เป็น 1 instance จึงยังไม่จำเป็น) | ⚠️ ถ้าจะขยับ Render เป็น multi-instance ในอนาคต ต้องเพิ่ม managed Redis (เช่น Render Redis add-on หรือ Upstash) และตั้ง `REDIS_URL` ให้ backend ทุก instance ชี้ไปที่เดียวกัน | ไม่มี Redis ฟรี tier ติดตั้งไว้ล่วงหน้าบน Render — ต้องเพิ่มเป็น service ใหม่ถ้าจะใช้งานจริง |

**สรุป:** Redis เป็นรายการ sizing ที่มีความเสี่ยง/ต้นทุนต่ำที่สุดในระบบทั้งหมด เพราะ (1) เป็น optional และ backward-compatible เต็มรูปแบบ (2) แม้เปิดใช้งานจริงก็เก็บแค่ pub/sub message ชั่วคราวและ presence key ขนาดเล็ก ไม่ใช่ data store ที่โตตามเวลา (3) ที่ scale ปัจจุบัน (10-20 คน, 1 worker) ยังไม่ได้ใช้ประโยชน์จาก Redis เลยแม้จะต่อไว้แล้วใน docker-compose

---

## 3. Storage Sizing — PostgreSQL (Neon)

Schema มีทั้งหมด 6 ตารางตามที่ยืนยันใน [06-Database-Design.md](./06-Database-Design.md) และ `deployment.md:141` (`users`, `drivers`, `face_embeddings`, `trips`, `events`, `rule_models`) — Neon instance ที่ใช้เป็น instance เดียวกับ dev ไม่มีการแยก production project (`deployment.md:141`)

### 3.1 ตารางขนาดเล็ก/คงที่ตาม scale (negligible)

| ตาราง | ขนาดโดยประมาณต่อ row | Scale ปัจจุบัน (10-20 คน) | ⚠️ ประมาณการที่ 50 คัน |
|---|---|---|---|
| `users` | ~200 bytes/row (UUID + email + hash + role) | 10-20 rows | ⚠️ ประมาณการ ~50-70 rows (driver + operator + admin) |
| `drivers` | ~150 bytes/row | 10-20 rows | ⚠️ ประมาณการ 50 rows |
| `face_embeddings` | **`VECTOR(128)` = 128 × 4 bytes (float32) ≈ 512 bytes** ต่อ embedding + overhead UUID/FK/timestamp ~100 bytes ≈ **~600-650 bytes/row** | สูงสุด 1 row ต่อ driver จริง (service ลบ record เก่าก่อนสร้างใหม่เสมอ — `database-design.md §4.3`) → 10-20 rows | ⚠️ ประมาณการ 50 rows — รวม **< 35KB** ทั้งตาราง ไม่มีนัยสำคัญต่อ storage quota ไม่ว่า scale ใด |
| `trips` | ~100 bytes/row | ⚠️ ประมาณการ 1-3 trip/driver/วันทดสอบ | ⚠️ ประมาณการ 50 คัน × 1-2 trip/วัน = 50-100 rows/วัน |

ตาราง `face_embeddings` เป็นตัวอย่างชัดเจนว่าการเปลี่ยนจากแผนเดิม (DeepFace 512 มิติ) มาเป็น face-api.js 128 มิติ (migration `d402fc3f74a5`) ไม่ได้มีผลต่อ storage sizing อย่างมีนัยสำคัญเลย — แม้ที่ 512 มิติเดิมก็ยังเป็น ~2KB/row ซึ่ง negligible เท่ากัน เหตุผลหลักของการเปลี่ยนคือหลีกเลี่ยง server-side dependency ไม่ใช่เรื่อง storage

### 3.2 ตารางที่โตเร็วที่สุด — `events`

`events` เป็นตารางที่มี insert บ่อยที่สุดในระบบ — insert ทุกครั้งที่ severity เปลี่ยนระดับระหว่างทริป (`database-design.md §4.5`: "ตารางที่มีจำนวน row มากที่สุดในระบบ") ขนาดต่อ row อยู่ที่ประมาณ 150-200 bytes (UUID + trip_id FK + severity string + ear_value/mar_value FLOAT + head_pose_value FLOAT (เป็น `NULL` เสมอในปัจจุบัน เพราะยังไม่ implement head pose ฝั่ง client — `database-design.md:190`) + timestamp)

| รายการ | Scale ปัจจุบัน | ⚠️ ประมาณการที่ fleet 10-50 คัน |
|---|---|---|
| อัตราการเกิด event | ไม่มีตัวเลขวัดจริงจากการทดสอบต่อเนื่องระยะยาว — มีเพียงการทดสอบ latency แบบ ad-hoc (ดู BRD.md ข้อ 2) | ⚠️ ประมาณการ 5-20 event/driver/ชั่วโมงขับ (สมมติจาก severity transition watch→warn→critical→ปกติ สลับกันตามสภาพการขับจริง) |
| Rows/วัน (สมมติกะขับ 8 ชม./คัน) | ⚠️ ประมาณการ 10-20 คัน × 5-20 event/ชม. × 8 ชม. = ⚠️ ประมาณการ 400-3,200 rows/วัน | ⚠️ ประมาณการ 50 คัน × 5-20 event/ชม. × 8 ชม. = ⚠️ ประมาณการ 2,000-8,000 rows/วัน |
| ขนาดสะสม/ปี (⚠️ ประมาณการ) | ⚠️ ประมาณการ ~150-1,200MB/ปี ที่ 10-20 คัน (365 วัน) | ⚠️ ประมาณการ ~700MB-4.7GB/ปี ที่ 50 คัน |

**หมายเหตุ:** ตัวเลขอัตราการเกิด event ทั้งหมดในหัวข้อนี้เป็น**การประมาณการล้วนๆ** ไม่มีข้อมูลการทดสอบต่อเนื่องจริงมารองรับ (BRD.md Success Criteria ข้อ 4 เองก็ระบุว่า "ทดสอบ matched/rejected เป็นรายเคสแล้ว...แต่ยังไม่ได้รันชุดทดสอบเต็ม 10-20 คน" ซึ่งสะท้อนว่าการทดสอบเชิงปริมาณ/สถิติของระบบโดยรวมยังไม่ครบถ้วน) ตัวเลขนี้ควรใช้เป็นจุดตั้งต้นสำหรับวางแผน ไม่ใช่ตัวเลขอ้างอิงที่แม่นยำ

### 3.3 Storage ที่กินพื้นที่มากที่สุด — `rule_models` (blob ใน DB)

นี่คือรายการ storage ที่มีความเสี่ยงสูงสุดต่อ Neon free-tier quota เพราะไฟล์โมเดลถูกเก็บเป็น **blob ตรงในตาราง Postgres** ไม่ใช่ไฟล์บน filesystem — `backend/app/models/rule_model.py` และ `database-design.md §4.6` ระบุเหตุผลตรงกันว่า container บน Render free tier เป็น **ephemeral disk** (ไฟล์ที่เขียนไว้จะหายเมื่อ restart/redeploy) จึงจำเป็นต้องย้ายมาเก็บใน DB แทน (เปลี่ยนจาก `file_path` เดิมใน migration แรก มาเป็น `model_json`(Text) + `weights_bin`(LargeBinary/BYTEA) ใน migration `1e25af0182dc`)

ขีดจำกัดขนาดไฟล์ที่บังคับใช้จริงใน `backend/app/services/rule_model_service.py:9-10`:

```python
MAX_MODEL_JSON_SIZE = 2 * 1024 * 1024  # 2MB
MAX_WEIGHTS_SIZE = 50 * 1024 * 1024  # 50MB
```

ครอบคลุมด้วย negative test case จริงใน test-plan.md — TC-6.1-02 (อัปโหลด model.json เกิน 2MB ต้องถูกปฏิเสธ) และ TC-6.1-03 (อัปโหลด weights.bin เกิน 50MB ต้องถูกปฏิเสธ) ข้อความ error ที่ระบบคืนจริงเมื่อเกินขนาด:

- `"ไฟล์ model.json มีขนาดใหญ่เกินกำหนด (2MB)"`
- `"ไฟล์ weights มีขนาดใหญ่เกินกำหนด (50MB)"`

| รายการ | ค่า |
|---|---|
| ขนาดสูงสุดต่อ rule model 1 ชุด | ≤ 52MB (2MB model.json + 50MB weights.bin) |
| จำนวน active rule model พร้อมกัน | สูงสุด 1 (`is_active = true` ได้ทีละ 1 record — บังคับที่ระดับ service, `database-design.md §4.6`) |
| จำนวน rule model สะสมทั้งหมด (รวม inactive/ประวัติเก่า) | ไม่มีการจำกัดจำนวนที่ระดับ schema — โตไม่จำกัดตามจำนวนครั้งที่ admin อัปโหลดโมเดลใหม่ |

**นี่คือความเสี่ยงเชิง sizing ที่ต้องจับตาที่สุดในระบบ:** Neon free tier มี storage cap จำกัด และทุกครั้งที่ admin อัปโหลด/retrain rule model ใหม่ (เช่น ปรับจูน Teachable Machine model บ่อยๆ ระหว่างพัฒนา) จะเพิ่ม blob สูงสุดถึง 52MB เข้า DB โดยตรง — ⚠️ ประมาณการ ถ้ามีการอัปโหลดโมเดลทดลอง 10-20 ครั้งตลอดโครงการ (ทั่วไปสำหรับการทดลอง iterate rule model) อาจกิน storage สะสมได้ถึง ⚠️ ประมาณการ 200MB-1GB จาก rule model เพียงอย่างเดียว ซึ่งเทียบกับตารางอื่นทั้งหมดรวมกัน (events + face_embeddings + users + drivers + trips) ที่ยังอยู่ในระดับ MB เท่านั้น ถือว่า `rule_models` เป็น storage consumer หลักของระบบ

**Fleet 10-50 คัน (⚠️ ประมาณการ):** ยุทธศาสตร์ blob-in-DB นี้เลือกมาเพื่อแก้ปัญหา ephemeral disk ของ Render free tier โดยเฉพาะ ไม่ใช่ pattern ที่ scale ดีในระยะยาว — ถ้าต้อง iterate rule model บ่อยขึ้นในบริบท fleet จริง (เช่น retrain รายเดือนต่อประเภทรถ) ควรย้ายไปใช้ object storage ภายนอก (เช่น S3-compatible storage) แทนการเก็บ blob ใน Postgres โดยตรง เพื่อไม่ให้ DB storage โตเกินควบคุมและไม่ให้ query อื่นๆ ช้าลงจาก table ที่มี BYTEA ก้อนใหญ่ปนอยู่

---

## 4. Client-Side Device Requirements

จุดสำคัญที่สุดของ resource sizing ฝั่งนี้คือ **ภาระ ML inference ทั้งหมดอยู่ที่ device ของผู้ใช้ ไม่ใช่ server** — ตรงตามข้อจำกัดใน [BRD.md § 7.2](../_Documents/BRD.md): "ไม่มี GPU cluster สำหรับ inference จำนวนมาก" และการออกแบบต้อง "รันได้บนเครื่องทั่วไป (CPU-based หรือ GPU consumer-grade)"

### 4.1 ความต้องการ browser/hardware ขั้นต่ำ

| รายการ | ความต้องการ | อ้างอิง |
|---|---|---|
| Browser API | ต้องรองรับ WebRTC `getUserMedia` (เข้าถึงกล้อง) | SRS.md §5.3 — "กล้องเว็บแคม/มือถือมาตรฐาน เข้าถึงผ่าน WebRTC `getUserMedia` API" |
| WASM | ต้องรองรับ WebAssembly สำหรับรัน MediaPipe FaceLandmarker (`@mediapipe/tasks-vision`) ฝั่ง client | driver-client/package.json dependency จริง |
| GPU | ไม่บังคับ dedicated GPU — NFR-2 ระบุชัดว่าทดสอบบน "CPU consumer-grade, ไม่มี dedicated GPU" | SRS.md §4 NFR-2 |
| Kebab performance target | ประมวลผล frame สำหรับ EAR/MAR ต้องทำได้ **≥ 10 FPS** บนเครื่องทดสอบทั่วไป | SRS.md §4 NFR-2 (REQ-2.1) |
| กล้อง | เว็บแคม/กล้องมือถือมาตรฐาน — ไม่รองรับ IR camera เฉพาะทาง | SRS.md §5.3, BRD.md §3.2 |

### 4.2 ขนาดไฟล์ที่ต้อง download ครั้งแรก (self-hosted face-api.js models)

แต่ละแอป (driver-client และ control-center) เก็บ face-api.js model files ไว้เองใน `public/face-models/` (ไม่ได้โหลดจาก CDN ภายนอก) — วัดขนาดจริงจากไฟล์:

| ไฟล์ | ขนาด (bin) | ขนาด manifest |
|---|---|---|
| `tiny_face_detector_model.bin` | 193,321 bytes (~189 KB) | 3,219 bytes |
| `face_landmark_68_model.bin` | 356,840 bytes (~349 KB) | 8,485 bytes |
| `face_recognition_model.bin` | 6,444,032 bytes (~6.1 MB) | 19,615 bytes |
| **รวมต่อแอป** | **~6.7 MB** (วัดจริงด้วย `du -sh`) | — |

ทั้ง driver-client และ control-center ต่างก็มีชุดไฟล์นี้แยกกันคนละชุด (duplicate กัน ไม่ได้ share) รวมเป็น **~13.4 MB** ต่อการโหลดครบทั้งสองแอป (แต่ผู้ใช้แต่ละคนโหลดแอปเดียว จึงรับภาระจริงแค่ ~6.7 MB/ครั้งแรก) ไฟล์เหล่านี้เป็น static asset ที่ browser cache ได้หลังโหลดครั้งแรก จึงไม่กินแบนด์วิดท์ซ้ำในเซสชันถัดไปที่ cache ยังไม่หมดอายุ

หากมีการเปิดหน้า rule-models (`/rule-models`) เพื่อดาวน์โหลด active rule model ผ่าน `GET /api/rule-models/active/model.json` และ `/active/weights.bin` (custom TFJS IOHandler ใน `useRuleModel.ts`) จะมีภาระเพิ่มสูงสุดอีก ≤ 52MB ต่อครั้ง (ตามขีดจำกัด MAX_WEIGHTS_SIZE) แต่เป็นการโหลดที่ cache ได้เช่นกันในระดับ session และไม่ใช่ทุก client ที่ต้องโหลด (เฉพาะ driver-client ที่ใช้ rule model เสริม)

### 4.3 ผลต่อ minimum device spec

เนื่องจากไม่มีการทดสอบ device spec ขั้นต่ำอย่างเป็นระบบ (⚠️ ไม่มีข้อมูลวัดจริงว่า CPU/RAM ระดับใดคือขั้นต่ำที่ทำ 10 FPS ได้ — NFR-2 ระบุเพียงเกณฑ์ผลลัพธ์ ไม่ได้ระบุ spec เครื่องอ้างอิง) สิ่งที่ยืนยันได้จากโครงสร้างระบบมีเพียง:

- ต้องเป็นเครื่องที่รองรับ WASM + WebRTC (Chrome/Edge/Firefox/Safari เวอร์ชันปัจจุบันทั่วไปรองรับอยู่แล้ว)
- ไม่ต้องมี dedicated GPU (ออกแบบมาให้ทำงานบน CPU consumer-grade)
- ⚠️ ประมาณการ: notebook/สมาร์ทโฟนระดับกลางที่ผลิตในช่วง 3-5 ปีที่ผ่านมา (เช่น CPU 4-core ขึ้นไป, RAM ≥ 4GB) น่าจะเพียงพอสำหรับรัน TinyFaceDetector + FaceLandmark68 + MediaPipe FaceLandmarker ที่ ≥10 FPS ได้ แต่**ยังไม่มีการทดสอบยืนยันตัวเลขนี้อย่างเป็นระบบ** — ควรทำ benchmark จริงบนอุปกรณ์หลากหลายรุ่นก่อนสรุปเป็น spec ขั้นต่ำที่ใช้อ้างอิงในรายงานฉบับสมบูรณ์

---

## 5. Network / Bandwidth Sizing

### 5.1 WebSocket connection count

จำนวน WebSocket connection พร้อมกันคำนวณจากสูตร:

```
Total WS connections = (จำนวน driver ที่กำลังขับอยู่ตอนนั้น) × 1   [WS /api/ws/driver]
                      + (จำนวนหน้าจอ control-center ที่เปิดอยู่) × 1   [WS /api/ws/control-center]
```

| Scale | Driver connections | Control-center connections (⚠️ ประมาณการ 1-2 จอ) | รวม |
|---|---|---|---|
| ปัจจุบัน (10-20 คน) | สูงสุด 10-20 | ⚠️ ประมาณการ 1-2 | ⚠️ ประมาณการ 11-22 connection พร้อมกัน |
| ⚠️ ประมาณการ Fleet 10-50 คัน | สูงสุด 10-50 | ⚠️ ประมาณการ 2-5 (หลายจอ operator) | ⚠️ ประมาณการ 12-55 connection พร้อมกัน |

WebSocket ทั้งสองฝั่ง reconnect อัตโนมัติเมื่อหลุด (NFR-7) แต่ reconnect ที่เกิดพร้อมกันจำนวนมาก (เช่น backend cold-start ตื่นจาก sleep) อาจสร้าง connection burst ช่วงสั้นๆ ซึ่งยังไม่เคยถูกวัดผลกระทบจริง

### 5.2 REST call frequency

ระบบไม่ได้ poll ข้อมูลผ่าน REST เป็นหลัก (ใช้ WebSocket push แทนสำหรับ event/สถานะ real-time) REST ถูกเรียกเฉพาะจุดที่เป็น action แบบ request-response:

- `POST /api/auth/login` — ครั้งเดียวต่อ session
- `POST /api/trips/start`, `POST /api/trips/{id}/end` — ต้นและท้ายทริปเท่านั้น
- `POST /api/drivers/{id}/face/verify` — ครั้งเดียวก่อนเริ่มทริป
- `POST /api/events` — ส่งทุกครั้งที่ severity เปลี่ยนระดับ (ความถี่เดียวกับที่ประมาณไว้ในหัวข้อ 3.2 คือ ⚠️ ประมาณการ 5-20 ครั้ง/driver/ชั่วโมง) — นี่คือ REST call ที่มีความถี่สูงสุดในระบบ เพราะ backend broadcast ต่อผ่าน WS ทันทีหลังรับ
- `GET /api/events?driver_id=&severity=&from=&to=` — เรียกตามการโต้ตอบของ operator ใน dashboard (ไม่ต่อเนื่อง)
- `GET /api/reports/drivers/summary`, `GET /api/reports/drivers/{driver_id}/history` (ค่า default `days=14`, รองรับ 1-90), `GET /api/reports/drivers/summary.pdf`, `GET /api/reports/events.csv` — เรียกเมื่อ operator เปิดหน้า reports หรือหน้ารายละเอียดคนขับ (`control-center/src/components/DriverDetail.tsx` ดึง history แบบ 14 วันคู่ขนานกับ events ทุกครั้งที่เปิดหน้า) ไม่ใช่ periodic poll เช่นกัน

ไม่มี endpoint ใดที่ poll เป็น interval สั้นๆ ต่อเนื่อง จึงไม่มีภาระ REST แบบ periodic ที่ต้องคำนวณ sizing เพิ่มเติมนอกจาก event submission ที่ผูกกับอัตราการเกิด severity transition ข้างต้น

### 5.3 ขนาดไฟล์ดาวน์โหลดตอนโหลดหน้าครั้งแรก

สรุปจากหัวข้อ 4.2: ~6.7 MB ต่อแอป (face-api.js models) เป็น one-time/infrequent download ต่อ client session ไม่ใช่ต้นทุนที่คูณตามจำนวน request ต่อเนื่อง — ที่ scale 10-50 คัน (⚠️ ประมาณการ) ต้นทุนแบนด์วิดท์รวมจากการโหลดแอปครั้งแรกของทุกคนอยู่ที่ ⚠️ ประมาณการ 50 × 6.7MB ≈ 335MB ตลอดทั้งช่วงที่ทุกคน onboard ครั้งแรก (ไม่ใช่ต่อวัน) ซึ่งยังอยู่ในระดับที่ Vercel free tier bandwidth cap รองรับได้สบายๆ ไม่ใช่ปัจจัยเสี่ยงหลักของระบบ

---

## 6. Infrastructure Summary

สรุปทั้ง 3 ปลายทาง deploy ตามที่ระบุใน [deployment.md](../_Documents/deployment.md) พร้อมข้อจำกัดของ free tier ปัจจุบันและแนวทางอัปเกรดถ้าต้องขยับเกิน scale prototype

| Component | Target ปัจจุบัน | Tier ปัจจุบัน | ข้อจำกัดสำคัญของ Free Tier | Upgrade path ถ้าเกิน scale prototype |
|---|---|---|---|---|
| **Driver Client** (Next.js 16) | Vercel (แยก project) | Free | Bandwidth/build minutes จำกัดตาม Vercel free plan (ไม่กระทบที่ scale ปัจจุบัน) | Vercel Pro — จำเป็นถ้า bandwidth หรือ concurrent build เกิน free cap |
| **Control Center** (Next.js 16) | Vercel (แยก project) | Free | เหมือนด้านบน | เหมือนด้านบน |
| **Backend** (FastAPI, Docker) | Render | **Free** — "พอสำหรับ demo/final project" (`deployment.md:74`) | **Cold start:** sleep หลังไม่มี request 15 นาที, ปลุกใช้เวลา 30-60 วินาที (`deployment.md:91`) — ต้อง warm `/api/health` ล่วงหน้า 1-2 นาทีก่อน demo จริงเสมอ | Render **paid "always-on" tier** (ไม่ sleep) — จำเป็นเมื่อระบบต้องพร้อมรับ alert ตลอดเวลาแบบศูนย์ควบคุมจริง ไม่ใช่แค่ demo |
| **Database** (PostgreSQL + pgvector) | Neon | Free — ใช้ instance เดียวกับ dev, ไม่แยก production (`deployment.md:141`) | Connection limit จำกัด (SQLAlchemy default pool อาจโดนตัดถ้า pool ใหญ่เกินที่ scale สูงขึ้น — `deployment.md:146`); storage cap ที่ `rule_models` blob เสี่ยงกินเร็วที่สุด (หัวข้อ 3.3) | Neon **paid tier** (storage/connection สูงขึ้น) + tune `pool_size`/`max_overflow` ใน `backend/app/core/db.py` อย่างชัดเจน + ⚠️ ประมาณการ ย้าย `rule_models.weights_bin` ไปเก็บใน object storage ภายนอกแทน blob-in-DB เมื่อ scale โตพอที่ ephemeral-disk ไม่ใช่ปัญหาอีกต่อไป (เช่นย้าย backend ไป host ที่มี persistent disk) |
| **Redis** (optional pub/sub backplane) | `docker-compose.yml` เท่านั้น (`redis:8-alpine`) — **ยังไม่มีบน production** | ยังไม่ deploy บน Render — `REDIS_URL` ยังไม่ได้ตั้งค่า | ไม่มีข้อจำกัดที่กระทบ ณ ปัจจุบันเพราะยังไม่ได้ใช้งานจริงนอก local dev; footprint เบามาก (pub/sub + presence key ชั่วคราว ไม่ persist) ดูรายละเอียดหัวข้อ 2.1 | เพิ่ม managed Redis (เช่น Render Redis add-on, Upstash free/paid tier) แล้วตั้ง `REDIS_URL` บน Render **เฉพาะเมื่อ**ขยับ backend เป็นมากกว่า 1 worker/instance — ไม่จำเป็นถ้ายังรัน 1 instance |

### สรุปภาพรวม

**Scale ปัจจุบัน (10-20 คนทดสอบ):** ระบบใช้ free tier ล้วนทั้ง 3 ปลายทาง (Render + Vercel × 2 + Neon) ต้นทุนรวม = 0 บาท และเพียงพอจริงเพราะสถาปัตยกรรมผลักภาระ ML inference ทั้งหมดไปที่ browser ของ client ไม่ใช่ server กลาง — backend จึงเป็นเพียง CRUD + WebSocket relay + auth ที่เบามาก ข้อจำกัดเดียวที่ต้องบริหารจัดการเชิงปฏิบัติการคือ cold start ของ Render free tier ซึ่งมี mitigation ที่ทดสอบแล้วจริง (warm `/api/health` ก่อน demo)

**⚠️ ประมาณการ Fleet 10-50 คัน:** จุดที่ต้องเปลี่ยนแปลงจริงหากจะขยับไปใช้งานจริงนอกบริบทวิชา คือ (1) เปลี่ยน Render จาก free เป็น always-on tier เพราะการ sleep 15 นาทีไม่เหมาะกับศูนย์ควบคุมที่ต้องมอนิเตอร์ตลอดเวลา (2) tune database connection pool อย่างชัดเจนแทนการปล่อย default (3) ย้ายกลยุทธ์เก็บ rule model file จาก blob-in-Postgres ไปเป็น object storage ภายนอก เพื่อไม่ให้ Neon storage โตเกินควบคุมจากการ iterate โมเดลบ่อยๆ (4) เพิ่ม `UVICORN_WORKERS` เกิน 1 เมื่อจำเป็น ซึ่งทำได้ทันทีเพราะโค้ดมี Redis pub/sub backplane (`backend/app/core/ws_manager.py`, เชื่อมผ่าน `REDIS_URL` ที่ docker-compose ตั้งไว้แล้ว) รองรับอยู่ก่อนแล้ว ไม่ต้องสร้างใหม่ — ส่วนภาระ CPU/compute ฝั่ง backend เองแทบไม่โตตามจำนวนคันเลย เพราะ inference หนักอยู่ที่ device ของผู้ใช้แต่ละคน ตัวที่โตตามจำนวนคันจริงๆ คือจำนวน WebSocket connection พร้อมกันและจำนวน DB connection เท่านั้น

**สิ่งที่ยังขาดและควรทำก่อนอ้างตัวเลขเหล่านี้เป็นทางการ:** ไม่มีการทำ load test/stress test ที่ scale ใดๆ มาก่อนหน้านี้ (ไม่ปรากฏใน test-plan.md) ตัวเลขในหัวข้อ 3.2 (อัตราการเกิด event), 4.3 (minimum device spec) และทุกแถวที่มี "⚠️ ประมาณการ" ในเอกสารนี้ เป็นการประมาณการจากโครงสร้างระบบเท่านั้น ไม่ใช่ผลการทดสอบภาระงานจริง — หากจะนำ DriveGuard ไปใช้งานจริงเกินระดับ prototype ควรทำ load test (จำลอง concurrent WebSocket connection และ event submission rate ตามหัวข้อ 5.1-5.2) ก่อนสรุป sizing ที่แม่นยำกว่านี้
