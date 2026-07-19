# Database Design - DriveGuard

**เวอร์ชัน:** 1.2
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [SRS.md](./SRS.md), [requirement.md](./requirement.md), [deployment.md](./deployment.md)

เอกสารนี้อธิบายโครงสร้างฐานข้อมูล (schema), ความสัมพันธ์ระหว่างตาราง (relationships), และ data dictionary ของ DriveGuard โดยอ้างอิงตรงจากโค้ดจริงใน `backend/app/models/` และ Alembic migration ทั้ง 4 ไฟล์ใน `backend/alembic/versions/` (ไม่ใช่จากแผนตั้งต้น) — ถ้าเอกสารนี้ขัดกับโค้ด ให้ยึดโค้ดเป็นหลักเสมอ

### ประวัติการแก้ไข (Revision History)

| เวอร์ชัน | วันที่ | รายละเอียดการเปลี่ยนแปลง |
|---|---|---|
| 1.0 | 19 ก.ค. 2569 | ฉบับแรก สร้างจากการอ่านโค้ด SQLAlchemy models + Alembic migration จริงทั้งหมด |
| 1.1 | 19 ก.ค. 2569 | อัปเดต `events.head_pose_value` — บันทึกค่า pitch ratio จริงแล้วตั้งแต่ head pose detection (REQ-2.4) implement เสร็จ (ก่อนหน้านี้เป็น `NULL` เสมอ) |
| 1.2 | 19 ก.ค. 2569 | เพิ่มหมายเหตุเรื่อง test database แยกต่างหาก (§ 5) ที่ใช้รัน automated pytest suite (`backend/tests/`, 52 tests) และหมายเหตุว่า Redis (เพิ่มเป็น service ใหม่ใน docker-compose) ไม่เกี่ยวข้องกับ schema นี้เพราะเป็น pub/sub backplane ล้วนๆ ไม่เก็บข้อมูลถาวร (§ 5) |

---

## 1. ภาพรวม

ฐานข้อมูลใช้ **PostgreSQL 15+** พร้อม extension **`pgvector`** (สำหรับเก็บ face embedding เป็น vector) จัดการ schema ผ่าน **SQLAlchemy 2.0** (ORM/models) และ **Alembic** (migration) ทั้งหมด 6 ตาราง:

| ตาราง | หน้าที่หลัก |
|---|---|
| `users` | บัญชี login (admin/operator/driver) |
| `drivers` | ข้อมูลคนขับ |
| `face_embeddings` | face descriptor สำหรับยืนยันตัวตน |
| `trips` | ทริปการทำงานของคนขับแต่ละคน |
| `events` | เหตุการณ์ความง่วงที่ตรวจพบระหว่างทริป |
| `rule_models` | โมเดล TensorFlow.js เสริมที่ admin อัปโหลด |

Primary key ของทุกตารางเป็น **UUID** (สร้างฝั่ง Python ด้วย `uuid.uuid4()` ไม่ใช่ DB sequence) — เหตุผล: หลีกเลี่ยงการเดา ID ต่อเนื่องได้ (เช่น เดา driver ID อื่นจาก ID ตัวเอง) และรองรับการสร้าง record จากหลาย service/instance พร้อมกันโดยไม่ชนกัน

---

## 2. ER Diagram

```mermaid
erDiagram
    USERS ||--o| DRIVERS : "driver_id (1:1 optional)"
    DRIVERS ||--o| FACE_EMBEDDINGS : "1 คน มี embedding ล่าสุดได้ 1 ชุด"
    DRIVERS ||--o{ TRIPS : "1 คนขับ หลายทริป"
    TRIPS ||--o{ EVENTS : "1 ทริป หลายเหตุการณ์"
    USERS ||--o{ RULE_MODELS : "uploaded_by (nullable)"

    USERS {
        uuid id PK
        string email UK "unique, indexed"
        string password_hash
        string role "admin | operator | driver"
        uuid driver_id FK "nullable, unique -> drivers.id"
        timestamptz created_at
    }

    DRIVERS {
        uuid id PK
        string name
        string license_no UK "unique"
        timestamptz consent_given_at "nullable"
    }

    FACE_EMBEDDINGS {
        uuid id PK
        uuid driver_id FK "-> drivers.id, CASCADE"
        vector_128 embedding "pgvector, 128-dim"
        timestamptz created_at
    }

    TRIPS {
        uuid id PK
        uuid driver_id FK "-> drivers.id, CASCADE"
        timestamptz started_at
        timestamptz ended_at "nullable = ทริปยังไม่จบ"
    }

    EVENTS {
        uuid id PK
        uuid trip_id FK "-> trips.id, CASCADE"
        string severity "watch | warn | critical"
        float ear_value "nullable"
        float mar_value "nullable"
        float head_pose_value "nullable, pitch ratio (0=ก้มสุด, ~0.5=มองตรง)"
        timestamptz created_at
    }

    RULE_MODELS {
        uuid id PK
        string name
        text model_json "TFJS model.json content"
        bytea weights_bin "TFJS weights binary blob"
        boolean is_active "มีได้แค่ 1 ตัว active พร้อมกัน"
        uuid uploaded_by FK "-> users.id, SET NULL, nullable"
        timestamptz created_at
    }
```

**หมายเหตุการอ่าน diagram:** เส้น `||--o|` = หนึ่งต่อหนึ่ง (optional ฝั่งขวา), `||--o{` = หนึ่งต่อกลาย (optional/zero-or-more ฝั่งขวา) — ทุกความสัมพันธ์ในระบบนี้เป็น one-to-many หรือ one-to-one เท่านั้น ไม่มี many-to-many

---

## 3. ความสัมพันธ์ระหว่างตาราง (Relationships)

| จาก | ถึง | ชนิด | Foreign Key | ON DELETE | คำอธิบาย |
|---|---|---|---|---|---|
| `users` | `drivers` | 1:1 (optional) | `users.driver_id` → `drivers.id` | `CASCADE` | ผูกบัญชี login เข้ากับ driver record เมื่อ `role = 'driver'`; `driver_id` เป็น `UNIQUE` จึงมี user ผูกกับ driver คนหนึ่งได้สูงสุด 1 บัญชี; ถ้าลบ driver บัญชี login ของคนขับคนนั้นถูกลบตามไปด้วย |
| `face_embeddings` | `drivers` | N:1 | `face_embeddings.driver_id` → `drivers.id` | `CASCADE` | แม้ schema จะอนุญาตให้คนขับคนหนึ่งมีได้หลาย embedding แต่ **business logic บังคับให้เหลือ 1 record ล่าสุดต่อคนขับเสมอ** (`enroll_face()` ใน `face_embedding_service.py` ลบ record เก่าทิ้งก่อนสร้างใหม่ทุกครั้ง); ลบ driver แล้ว embedding หายไปด้วย |
| `trips` | `drivers` | N:1 | `trips.driver_id` → `drivers.id` | `CASCADE` | คนขับ 1 คนมีได้หลายทริป (ประวัติสะสม); ลบ driver แล้วทริปทั้งหมดถูกลบตาม |
| `events` | `trips` | N:1 | `events.trip_id` → `trips.id` | `CASCADE` | ทริป 1 ทริปมีได้หลายเหตุการณ์ความง่วง; ลบทริปแล้ว event ทั้งหมดของทริปนั้นถูกลบตาม |
| `rule_models` | `users` | N:1 (optional) | `rule_models.uploaded_by` → `users.id` | `SET NULL` | บันทึกว่า admin คนไหนอัปโหลดโมเดล; ถ้าลบ user ที่อัปโหลดไว้ โมเดลยังอยู่แต่ `uploaded_by` กลายเป็น `NULL` (ไม่ cascade ลบโมเดล) |

**ทำไมไม่ cascade `uploaded_by` แบบเดียวกับความสัมพันธ์อื่น:** rule model เป็น asset ของระบบที่ควรอยู่ต่อแม้ผู้อัปโหลดจะถูกลบออกจากระบบ (เช่น admin ลาออก) ต่างจาก `driver_id` ที่ผูกกับข้อมูลส่วนบุคคลของคนขับโดยตรง ซึ่งควรถูกลบทิ้งไปพร้อมกันเพื่อไม่ให้เหลือข้อมูลกำพร้า (orphaned data)

---

## 4. Data Dictionary

### 4.1 `users`

บัญชี login ของทุก role (admin, operator, driver) ใช้กลไก authentication เดียวกัน

| คอลัมน์ | ชนิดข้อมูล | Nullable | Default | คำอธิบาย |
|---|---|---|---|---|
| `id` | UUID | ไม่ | `uuid4()` | Primary key |
| `email` | VARCHAR | ไม่ | - | ใช้ login, `UNIQUE` + มี index (`ix_users_email`) เพื่อ lookup เร็ว |
| `password_hash` | VARCHAR | ไม่ | - | hash ด้วย `bcrypt` — ไม่เก็บ plaintext เด็ดขาด |
| `role` | VARCHAR | ไม่ | - | ค่าที่ใช้จริง: `"admin"`, `"operator"`, `"driver"` (ไม่มี DB-level enum/check constraint — ตรวจสอบที่ระดับ application) |
| `driver_id` | UUID | ใช่ | `NULL` | FK → `drivers.id`; มีค่าเฉพาะ `role = "driver"`; `UNIQUE` (driver 1 คน ผูกได้ 1 บัญชี) |
| `created_at` | TIMESTAMPTZ | ไม่ | `now()` | เวลาสร้างบัญชี (server-side default) |

**Index:** `ix_users_email` (unique) บน `email`

---

### 4.2 `drivers`

ข้อมูลพื้นฐานของคนขับ แยกจาก `users` เพราะคนขับอาจถูกเพิ่มเข้าระบบก่อนมีบัญชี login (admin กรอกข้อมูลคนขับไว้ก่อน แล้วค่อยผูกบัญชีทีหลังผ่าน `POST /api/drivers/{id}/account`)

| คอลัมน์ | ชนิดข้อมูล | Nullable | Default | คำอธิบาย |
|---|---|---|---|---|
| `id` | UUID | ไม่ | `uuid4()` | Primary key |
| `name` | VARCHAR | ไม่ | - | ชื่อ-นามสกุลคนขับ |
| `license_no` | VARCHAR | ไม่ | - | เลขใบขับขี่ `UNIQUE` — กันลงทะเบียนคนขับซ้ำด้วยใบขับขี่เดียวกัน |
| `consent_given_at` | TIMESTAMPTZ | ใช่ | `NULL` | เวลาที่คนขับให้ความยินยอมเก็บข้อมูล (PDPA); `NULL` = ยังไม่ยินยอม → backend บล็อกการ enroll ใบหน้า |

**ไม่มี** `email` เป็นคอลัมน์ในตารางนี้โดยตรง — อีเมล login (ถ้ามี) อยู่ใน `users.email` ผ่านความสัมพันธ์ `users.driver_id`; layer service (`_attach_email()` ใน `driver_service.py`) join มาแนบให้ตอนคืนค่า API เท่านั้น ไม่ได้ persist ซ้ำ

---

### 4.3 `face_embeddings`

เก็บ face descriptor สำหรับยืนยันตัวตนคนขับก่อนเริ่มทริป (2FA คู่กับ login)

| คอลัมน์ | ชนิดข้อมูล | Nullable | Default | คำอธิบาย |
|---|---|---|---|---|
| `id` | UUID | ไม่ | `uuid4()` | Primary key |
| `driver_id` | UUID | ไม่ | - | FK → `drivers.id`, `ON DELETE CASCADE` |
| `embedding` | `VECTOR(128)` (pgvector) | ไม่ | - | Face descriptor 128 มิติจาก `face-api.js` (FaceRecognitionNet) — **ไม่ใช่ภาพดิบ** (REQ-7.3); เปลี่ยนจาก 512 มิติ (แผนเดิม DeepFace) เป็น 128 มิติ ผ่าน migration `d402fc3f74a5` |
| `created_at` | TIMESTAMPTZ | ไม่ | `now()` | เวลาลงทะเบียน/ลงทะเบียนซ้ำล่าสุด |

**กติการะดับ business logic (ไม่ใช่ DB constraint):** คนขับ 1 คนมี embedding ที่ใช้งานจริงได้แค่ 1 ชุดล่าสุดเท่านั้น — `enroll_face()` ลบ record เก่าของ driver นั้นทิ้งก่อนสร้างใหม่เสมอ (ดู `backend/app/services/face_embedding_service.py`) ดังนั้นแม้ schema จะไม่มี `UNIQUE` constraint บน `driver_id` แต่ในทางปฏิบัติจะมีอย่างมาก 1 row ต่อ driver เสมอ

**การเทียบใบหน้า:** ใช้ **euclidean distance** ระหว่าง embedding ที่ส่งมากับที่บันทึกไว้ **ของคนขับคนเดียวกันเท่านั้น** (`WHERE driver_id = :driver_id`) — ไม่ใช่ nearest-neighbor search ข้าม driver ทั้งตาราง เพราะรู้ตัวตนคนขับจาก JWT อยู่แล้วก่อนยืนยันหน้า (threshold = 0.6)

---

### 4.4 `trips`

ช่วงเวลาการทำงานหนึ่งรอบของคนขับ

| คอลัมน์ | ชนิดข้อมูล | Nullable | Default | คำอธิบาย |
|---|---|---|---|---|
| `id` | UUID | ไม่ | `uuid4()` | Primary key |
| `driver_id` | UUID | ไม่ | - | FK → `drivers.id`, `ON DELETE CASCADE` |
| `started_at` | TIMESTAMPTZ | ไม่ | `now()` | เวลาเริ่มทริป |
| `ended_at` | TIMESTAMPTZ | ใช่ | `NULL` | เวลาจบทริป; `NULL` = ทริปยังดำเนินอยู่ (active) |

**Logic resume:** เมื่อคนขับกด "เริ่มทริป" ถ้ามีทริปที่ `ended_at IS NULL` อยู่แล้วสำหรับ driver นั้น ระบบจะ resume ทริปเดิมแทนการสร้างใหม่ (กันเปิดทริปซ้อนกันจากการ refresh หน้า/หลุดการเชื่อมต่อ)

---

### 4.5 `events`

เหตุการณ์ความง่วงแต่ละครั้งที่ตรวจพบระหว่างทริป — ตารางที่มีจำนวน row มากที่สุดในระบบ (insert ทุกครั้งที่ severity เปลี่ยนระดับ)

| คอลัมน์ | ชนิดข้อมูล | Nullable | Default | คำอธิบาย |
|---|---|---|---|---|
| `id` | UUID | ไม่ | `uuid4()` | Primary key |
| `trip_id` | UUID | ไม่ | - | FK → `trips.id`, `ON DELETE CASCADE` |
| `severity` | VARCHAR | ไม่ | - | ค่าที่ใช้จริง: `"watch"`, `"warn"`, `"critical"` (ไม่มี DB-level enum) |
| `ear_value` | FLOAT | ใช่ | `NULL` | ค่า Eye Aspect Ratio ขณะเกิดเหตุการณ์ |
| `mar_value` | FLOAT | ใช่ | `NULL` | ค่า Mouth Aspect Ratio ขณะเกิดเหตุการณ์ |
| `head_pose_value` | FLOAT | ใช่ | `NULL` | ค่า pitch ratio (มุมก้ม/เอียงศีรษะ, REQ-2.4) จาก `computePitchRatio()` ฝั่ง client — สัดส่วนระยะจมูก→คาง เทียบ หน้าผาก→คาง (~0.5 = มองตรง, ยิ่งน้อย = ยิ่งก้ม) บันทึกค่าจริงทุก event ตั้งแต่ implement head pose แล้ว (ก่อนหน้านี้เป็น `NULL` เสมอ) |
| `created_at` | TIMESTAMPTZ | ไม่ | `now()` | เวลาที่เหตุการณ์เกิดขึ้นจริง (ใช้คำนวณ latency real-time ด้วย) |

**ไม่มีคอลัมน์ `driver_id` โดยตรง** — หา driver ของ event ได้ผ่าน `events.trip_id → trips.driver_id` เท่านั้น (normalized, ไม่ denormalize เพื่อลดความเสี่ยงข้อมูลไม่ตรงกันถ้า trip ถูกย้าย driver ในอนาคต)

---

### 4.6 `rule_models`

โมเดล TensorFlow.js เสริม (เทรนจาก Teachable Machine) ที่ admin อัปโหลดผ่านหน้า `/rule-models`

| คอลัมน์ | ชนิดข้อมูล | Nullable | Default | คำอธิบาย |
|---|---|---|---|---|
| `id` | UUID | ไม่ | `uuid4()` | Primary key |
| `name` | VARCHAR | ไม่ | - | ชื่อโมเดลที่ admin ตั้ง (ไม่ unique — อัปโหลดชื่อซ้ำได้) |
| `model_json` | TEXT | ไม่ | - | เนื้อหาไฟล์ `model.json` ของ TFJS (JSON string ทั้งไฟล์) |
| `weights_bin` | BYTEA | ไม่ | - | เนื้อหาไฟล์ weights แบบ binary (`LargeBinary`) |
| `is_active` | BOOLEAN | ไม่ | `false` | มีได้สูงสุด **1 record ที่ `is_active = true` พร้อมกัน** (บังคับที่ระดับ service — เปิดตัวใหม่จะปิดตัวเก่าอัตโนมัติ ไม่มี DB constraint บังคับ) |
| `uploaded_by` | UUID | ใช่ | `NULL` | FK → `users.id`, `ON DELETE SET NULL` |
| `created_at` | TIMESTAMPTZ | ไม่ | `now()` | เวลาอัปโหลด |

**ทำไมเก็บเป็น blob ใน DB แทน path ไปยัง filesystem:** migration แรก (`eedafcdb03e7`) เดิมมี `file_path` แต่ถูกแก้ใน migration ถัดมา (`1e25af0182dc`) ให้เก็บเป็น `model_json`(Text) + `weights_bin`(LargeBinary) แทน เพราะ container บน Render free tier เป็น **ephemeral disk** — ไฟล์ที่เขียนลง filesystem จะหายทุกครั้งที่ redeploy/restart ถ้าใช้ `file_path` โมเดลที่อัปโหลดไว้จะหายไปพร้อมกัน

**Endpoint ที่เกี่ยวข้อง:** `GET /api/rule-models/active/model.json` และ `/active/weights.bin` อ่านค่าจากสองคอลัมน์นี้โดยตรงแล้ว serve กลับไปให้ driver-client โหลดผ่าน custom TFJS IOHandler (`useRuleModel.ts`)

---

## 5. PostgreSQL Extension ที่ต้องเปิดใช้งาน

| Extension | ใช้ที่ตาราง/คอลัมน์ | คำสั่งเปิดใช้งาน |
|---|---|---|
| `vector` (pgvector) | `face_embeddings.embedding` | `CREATE EXTENSION IF NOT EXISTS vector` (รันอัตโนมัติในตอนต้นของ migration แรก `eedafcdb03e7`) |

ถ้าใช้ [Neon](https://neon.tech) เป็น database เชื่อมต่อ — extension `pgvector` มีให้ใช้งานในตัวอยู่แล้ว ไม่ต้องติดตั้งเพิ่ม (ดู [deployment.md § 4](./deployment.md))

**Test database แยกต่างหาก:** automated backend test suite (`backend/tests/`, 52 pytest tests — ดู [test-plan.md § 2.1](./test-plan.md#21-สภาพแวดล้อมทดสอบอัตโนมัติ-backend-pytest)) รันกับ PostgreSQL + pgvector **คนละฐานข้อมูล** จาก dev/Neon โดยเฉพาะ ป้องกันไม่ให้ข้อมูลทดสอบไปปนกับข้อมูล dev จริง แต่ละ test รันในทรานแซกชันที่ rollback ทิ้งเมื่อจบเสมอ (transaction-rollback-per-test) จึงไม่ทิ้งข้อมูลค้างในฐานข้อมูลทดสอบข้าม test schema เดียวกับที่ระบุในเอกสารนี้ทุกประการ (ผ่าน Alembic migration ชุดเดียวกัน)

**Redis ไม่เกี่ยวข้องกับ schema นี้:** `docker-compose.yml` เพิ่ม service `redis` สำหรับให้ `ws_manager.py` ใช้เป็น pub/sub backplane ของ WebSocket broadcast ข้าม backend process (ดู [deployment.md § 7.1](./deployment.md#71-redis--pubsub-backplane-สำหรับ-websocket-broadcast-ข้าม-process-optional-scale-readiness)) — Redis ใช้เป็น message broker ชั่วคราวเท่านั้น **ไม่เก็บข้อมูลถาวรใดๆ** ที่เกี่ยวข้องกับ schema ในเอกสารนี้ ไม่มีตาราง/schema เพิ่มเติมจาก Redis

---

## 6. ประวัติ Migration (Alembic)

เรียงตามลำดับที่ apply จริง (`down_revision` ต่อกันเป็น chain เดียว ไม่มี branch):

| ลำดับ | Revision ID | วันที่สร้าง | การเปลี่ยนแปลง |
|---|---|---|---|
| 1 | `eedafcdb03e7` | 18 ก.ค. 2569 | สร้าง schema เริ่มต้นทั้ง 6 ตาราง + เปิด extension `vector`; `face_embeddings.embedding` เริ่มต้นที่ `VECTOR(512)` (ตามแผน DeepFace เดิม); `rule_models` เริ่มต้นด้วยคอลัมน์ `file_path` |
| 2 | `5fc29a8e1196` | 18 ก.ค. 2569 | เพิ่มคอลัมน์ `users.driver_id` (nullable, unique, FK → `drivers.id` CASCADE) รองรับ driver self-login |
| 3 | `1e25af0182dc` | 18 ก.ค. 2569 | เปลี่ยน `rule_models` จากเก็บ `file_path` (filesystem) เป็น `model_json`(Text) + `weights_bin`(LargeBinary) เก็บเป็น blob ใน DB แทน — แก้ปัญหา ephemeral disk บน Render |
| 4 | `d402fc3f74a5` | 19 ก.ค. 2569 | เปลี่ยน `face_embeddings.embedding` จาก `VECTOR(512)` เป็น `VECTOR(128)` — สลับจากแผน DeepFace (512 มิติ) มาใช้ face-api.js (128 มิติ) จริง |

รันคำสั่งต่อไปนี้จาก `backend/` (เปิด virtualenv ก่อน) เพื่ออัปเดตฐานข้อมูลให้เป็นเวอร์ชันล่าสุด:

```bash
alembic upgrade head
```

---

## 7. ข้อควรระวัง / ช่องว่างที่รู้อยู่แล้ว

- **`events.head_pose_value`** บันทึกค่าจริงแล้วตั้งแต่ head pose detection (REQ-2.4) implement เสร็จ — event ที่บันทึกก่อนหน้านั้น (ก่อนแก้โค้ด) จะยังเป็น `NULL` อยู่ในฐานข้อมูล ถือเป็นข้อมูลเก่าตามช่วงเวลา ไม่ใช่ข้อบ่งชี้ว่าฟีเจอร์ยังไม่ทำงาน
- **`users.role`** และ **`events.severity`** เป็น `VARCHAR` ธรรมดา ไม่มี DB-level `CHECK`/`ENUM` constraint บังคับค่าที่ถูกต้อง — การตรวจสอบทำที่ระดับ Pydantic schema/application logic เท่านั้น หากมี bug ที่เขียนค่าอื่นเข้าไปตรงๆ ผ่าน SQL DB จะไม่ปฏิเสธ
- **`rule_models.is_active` แบบ "มีได้แค่ 1 ตัว active"** ก็เช่นกัน บังคับที่ระดับ service (`activate()` ปิดตัวอื่นทั้งหมดก่อนเปิดตัวใหม่) ไม่ใช่ DB constraint — ถ้ามี process อื่นเขียนตรงเข้า DB ข้าม service layer อาจทำให้มีมากกว่า 1 ตัว active พร้อมกันได้ในทางทฤษฎี
- **ไม่มี soft-delete** ในตารางไหนเลย — `DELETE` ทุกจุด (ลบ driver, ลบ face embedding, ลบ rule model) เป็นการลบถาวรจริงในฐานข้อมูล สอดคล้องกับ REQ-1.5 (right to be forgotten) ที่ต้องการให้ลบข้อมูลใบหน้าแบบถาวรจริง ไม่ใช่ flag ซ่อนไว้
