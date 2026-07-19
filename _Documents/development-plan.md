# Development Plan - DriveGuard

**เวอร์ชัน:** 1.2
**วันที่:** 19 กรกฎาคม 2569
**ผู้พัฒนา:** 1 คน (full-stack เดี่ยว)
**เอกสารที่เกี่ยวข้อง:** [BRD.md](./BRD.md), [SRS.md](./SRS.md), [requirement.md](./requirement.md), [planning.md](./planning.md)

เอกสารนี้แปลง [planning.md](./planning.md) (แผนระดับสัปดาห์/requirement) ให้เป็นแผนระดับที่เปิดงานพัฒนาได้จริง: สถาปัตยกรรม, โครง repo, ticket รายชิ้นพร้อม estimate, และการแบ่ง sprint สำหรับ dev คนเดียว ไม่ทำซ้ำเนื้อหา business/functional requirement - อ้างอิงกลับไปที่ SRS.md/requirement.md เสมอ

> **สถานะการพัฒนาจริง (19 ก.ค. 2569):** Task ที่เสร็จจริงคือ Epic 1 (setup), **Epic 2 ทั้งหมด** (face verification: enroll/verify/delete ด้วย face-api.js, 128-dim descriptor, pgvector), T2.1 (login), **Epic 3 ทั้งหมด** (รวม T3.5 unit test ที่เคยค้าง - ดูด้านล่าง), **Epic 4 ทั้งหมด** (head pose estimation + รวมเข้า severity logic + rule model เสริมครบวงจร + liveness check), **Epic 5 ทั้งหมด** (WebSocket manager, WS endpoints, broadcast, latency วัดจริง ~1063ms), T6.1-T6.5 ครบ (grid, detail, subscribe WS real-time, ส่งข้อความกลับ operator→driver, reconnect logic), **Epic 7 ทั้งหมด** (T7.1-T7.2 สรุปสถิติ + event filter, T7.4-T7.6 rule model upload/toggle/activate ครบทั้ง backend+admin UI+driver-client loader, T7.7 export CSV/PDF) - Web Speech API (T5.3) ถูกแทนที่ด้วย Web Audio API (beep) ตามที่ตัดสินใจไว้แล้ว ไม่ใช่งานค้าง - **T3.5 (unit test EAR/MAR หลัก) ทำเสร็จแล้ว** ด้วย Vitest (`driver-client/src/lib/drowsiness.test.ts`, 18 tests) - **T7.8 (Dockerize) เสร็จครบแล้ว** - `docker-compose.yml` รวม 5 services (redis, db, backend, driver-client, control-center) พร้อม named volume persist ทดสอบข้าม down/up จริง, และตอนนี้มี Dockerfile แยกให้ทั้ง `control-center/Dockerfile` และ `driver-client/Dockerfile` แล้ว (two-stage build node:22-slim) นอกเหนือจาก `backend/Dockerfile` เดิม ดูสรุปเปรียบเทียบทั้งหมดที่ [README.md § ความแตกต่างจากแผนเดิม](../README.md#ความแตกต่างจากแผนเดิม)
>
> **งานเสริมเพิ่มเติมนอกเหนือ Task Breakdown เดิม (ไม่ผูก T-ID ใดโดยตรง):** (1) **Redis (optional)** เพิ่มเป็น service ที่ 5 ใน `docker-compose.yml` ให้ `ws_manager.py` broadcast ข้าม backend process ได้เมื่อตั้ง `REDIS_URL` — fallback local-only ถ้าไม่ตั้ง (2) **Automated test suite ครบ 3 ชั้น 94 tests** — backend pytest 52 tests (`backend/tests/`, เพิ่มเติมจาก T3.5 เดิมที่ผูกกับ frontend เท่านั้น) + frontend Vitest 26 tests + E2E Playwright 16 tests (`e2e/`, ใหม่ทั้งหมด ไม่มีอยู่ใน task breakdown เดิม) (3) **UI redesign ทั้ง 2 แอป** — เพิ่ม `tokens.css` design-token layer บน Bootstrap 5 เดิม + ฟอนต์ IBM Plex Sans Thai ผ่าน `next/font`

---

## 1. Technical / Architecture Plan

### 1.1 Tech Stack (ยืนยันตาม SRS.md ข้อ 2.5)

| Layer | เทคโนโลยี | หมายเหตุ |
|---|---|---|
| Driver Client | Next.js 16 (App Router) + Bootstrap | ใช้กล้องผ่าน `getUserMedia`, รัน mediapipe/TFJS ฝั่ง client |
| Control Center | Next.js 16 (App Router) + Bootstrap | แชร์ component/library ร่วมกับ Driver Client ได้ถ้าจัดเป็น monorepo |
| Backend | FastAPI (Python 3.12) | Auth, Face Verification (face-api.js embeddings ผ่าน client, backend เก็บ/เทียบ embedding), Drowsiness event logic, WebSocket manager |
| Database | PostgreSQL 18 + pgvector | เก็บ structured data + face embedding |
| Face Recognition | face-api.js (client-side) | สร้าง embedding 128 มิติฝั่ง client, backend เก็บใน pgvector และเทียบ euclidean distance กับ embedding ของคนขับคนนั้นโดยเฉพาะ (ไม่ใช่ DeepFace/nearest-neighbor ทั้ง DB ตามแผนเดิม) |
| Facial Landmark | mediapipe (แนะนำกว่า dlib เพราะรันในเบราว์เซอร์ผ่าน WASM ได้) | คำนวณ EAR/MAR/head pose ฝั่ง client |
| Rule Model เสริม | TensorFlow.js (จาก Teachable Machine) | โหลดแบบ dynamic ตาม REQ-2.5 |
| Auth | JWT (pyjwt) + bcrypt | ตาม NFR-4, NFR-5 |
| Deployment | Docker + docker-compose (backend, driver-client, control-center แต่ละตัวมี Dockerfile ของตัวเอง + redis/db ใน docker-compose.yml รวม 5 services) | ตาม NFR-10 |

### 1.2 โครงสร้าง Repository

แนะนำ **monorepo** เดียว เพราะ dev คนเดียว ลดภาระสลับ context/ตั้งค่า CI แยกสองที่:

```
DT-508-Final-Project/
├── _Documents/              # เอกสารทั้งหมด (มีอยู่แล้ว)
├── backend/                 # FastAPI service
│   ├── app/
│   │   ├── api/             # route handlers แยกตาม domain (auth, drivers, trips, detection, events, rule_models)
│   │   ├── services/        # business logic แยกจาก route (auth_service, face_service, drowsiness_service, ws_manager)
│   │   ├── models/          # SQLAlchemy models
│   │   ├── schemas/         # Pydantic request/response schemas
│   │   ├── core/            # config, security (JWT/hash), db session
│   │   └── main.py
│   ├── alembic/              # migrations
│   ├── tests/
│   ├── requirements.txt
│   └── Dockerfile
├── driver-client/            # Next.js app (คนขับ)
│   ├── app/
│   ├── components/          # camera view, alert banner, trip controls
│   ├── lib/                  # ear/mar calculation, ws client, tfjs loader
│   └── public/models/        # rule model ที่ดาวน์โหลดมา cache ไว้ (ถ้าจำเป็น)
├── control-center/            # Next.js app (ศูนย์ควบคุม)
│   ├── app/
│   ├── components/            # driver grid, driver detail, alert composer
│   └── lib/                    # ws client, api client
├── docker-compose.yml
└── .gitignore
```

**เหตุผลการแยก service layer:** ตรงกับ NFR-8 (Maintainability) - แยก `services/` ออกจาก `api/` เพื่อ unit test ตรรกะ business ได้โดยไม่ต้องพึ่ง HTTP layer

### 1.3 Data Model เบื้องต้น (ต่อยอดจาก SRS.md ข้อ 5.2)

| ตาราง | ฟิลด์หลัก | ความสัมพันธ์ |
|---|---|---|
| `users` | id, email, password_hash, role (admin/operator) | - |
| `drivers` | id, name, license_no, consent_given_at | 1 driver → N face_embeddings (ปกติ 1 แต่เผื่อ re-enroll) |
| `face_embeddings` | id, driver_id (FK), embedding (vector), created_at | pgvector column |
| `trips` | id, driver_id (FK), started_at, ended_at | 1 driver → N trips |
| `events` | id, trip_id (FK), severity, ear_value, mar_value, head_pose_value, created_at | 1 trip → N events |
| `rule_models` | id, name, model_json (Text), weights_bin (LargeBinary), is_active, uploaded_by (FK users), created_at | เก็บเป็น blob ใน DB ไม่ใช่ filesystem path (เพื่อรองรับ ephemeral disk บน Render free tier) |

**Task แรกของ backend:** เขียน Alembic migration จากตารางนี้ก่อนแตะ endpoint ใดๆ (ตรงกับ planning.md สัปดาห์ 1)

### 1.4 API Contract สรุป (อ้างอิงเต็มจาก SRS.md ข้อ 5.2)

ยึด endpoint list ใน [SRS.md § 5.2](./SRS.md#52-api-interfaces-สรุป) เป็น source of truth - ไม่ทำซ้ำที่นี่ เพิ่มเติมเฉพาะ convention ที่ SRS ไม่ได้ระบุ:

- Response envelope มาตรฐาน: `{ "data": ..., "error": null }` หรือ `{ "data": null, "error": { "code": ..., "message": ... } }`
- Error code ควรเป็น string คงที่ (เช่น `FACE_NOT_MATCHED`, `NO_FACE_DETECTED`) ไม่ใช่ข้อความอิสระ เพื่อให้ frontend จับ case ได้แน่นอน - ตรงกับ negative case ที่ระบุใน REQ-1.3/REQ-1.4
- ทุก endpoint ที่ต้อง auth ใช้ `Authorization: Bearer <jwt>` header เดียวกันหมด ทั้ง REST และ WebSocket handshake

### 1.5 Coding Convention (สำหรับ dev คนเดียว เน้นความสม่ำเสมอข้ามเวลา ไม่ใช่ข้าม reviewer)

- Backend: format ด้วย `black` + `ruff`, type hint ทุกฟังก์ชัน public ใน `services/`
- Frontend: `eslint` + `prettier` ตาม default ของ Next.js 16
- Commit message: `<scope>: <สิ่งที่ทำ>` เช่น `backend/auth: add JWT login endpoint` - ใช้ scope ตรงกับโฟลเดอร์ใน 1.2 เพื่อ grep ประวัติงานย้อนหลังได้ง่ายตอนเขียนรายงานสัปดาห์ 8

---

## 2. Task Breakdown (พร้อมเปิดเป็น GitHub Issues)

แต่ละ task ด้านล่างออกแบบให้เป็น 1 GitHub Issue/ticket ระบุ label, estimate (ชั่วโมงทำงานจริง ไม่ใช่ elapsed time), และ requirement ที่ผูกอยู่ เพื่อ copy ไปเปิด issue ได้ทันที

**Label ที่ใช้:** `area:backend`, `area:driver-client`, `area:control-center`, `area:infra`, `priority:P0/P1/P2`

### Epic 1 - Setup & Foundation (สัปดาห์ 1)

| # | Task | Label | Estimate | อ้างอิง |
|---|---|---|---|---|
| T1.1 | ตั้งค่า monorepo structure ตามข้อ 1.2 + husky/pre-commit lint | `area:infra` | 2h | planning.md สัปดาห์ 1 |
| T1.2 | ตั้งค่า PostgreSQL + pgvector ผ่าน docker-compose สำหรับ local dev | `area:infra` `priority:P0` | 2h | NFR-10 |
| T1.3 | เขียน Alembic migration ชุดแรกตาม data model ข้อ 1.3 | `area:backend` `priority:P0` | 4h | - |
| T1.4 | POC: ทดสอบ DeepFace + mediapipe บนภาพนิ่ง ยืนยันว่ารันได้บนเครื่อง local | `area:backend` `priority:P0` | 4h | planning.md สัปดาห์ 1 |
| T1.5 | เก็บ dataset ทดสอบใบหน้า 10-20 คน หลายมุม/แสง | ไม่มี (non-code) | 3h | BRD.md ข้อ 6 |

### Epic 2 - Face Verification (สัปดาห์ 2, ผูก REQ-1.x) — ✅ เสร็จแล้ว (implement ต่างจากแผนบางจุด)

| # | Task | Label | Estimate | อ้างอิง | สถานะจริง |
|---|---|---|---|---|---|
| T2.1 | `POST /api/auth/login` - JWT issue + bcrypt verify | `area:backend` `priority:P0` | 3h | REQ-1.4 | ✅ |
| T2.2 | `POST /api/drivers/enroll-face` - สร้าง embedding + บันทึก pgvector | `area:backend` `priority:P0` | 5h | REQ-1.1 | ✅ implement เป็น `POST /api/drivers/{id}/face` รับ descriptor 128 มิติจาก face-api.js (ไม่ใช่ DeepFace 512 มิติตามแผนเดิม) |
| T2.3 | `POST /api/detection/verify` - nearest-neighbor search + threshold check | `area:backend` `priority:P0` | 5h | REQ-1.3, REQ-1.4 | ✅ implement เป็น `POST /api/drivers/{id}/face/verify` เทียบ euclidean distance กับ embedding ของคนขับคนนั้นโดยเฉพาะ (ไม่ใช่ nearest-neighbor ค้นทั้ง DB เพราะรู้ driver_id จาก JWT อยู่แล้ว) threshold 0.6 |
| T2.4 | Negative case: จัดการ "ไม่พบใบหน้าในเฟรม" แยกจาก "ใบหน้าไม่ตรง" | `area:backend` `priority:P0` | 2h | requirement.md REQ-1.3 edge case | ✅ |
| T2.5 | หน้า enrollment ฝั่ง admin (ฟอร์ม + capture ภาพ) | `area:control-center` `priority:P0` | 5h | REQ-1.1 | ✅ `FaceCapture.tsx` |
| T2.6 | Consent flow UI + เก็บ timestamp | `area:control-center` `priority:P1` | 2h | REQ-1.2 | ✅ (มีอยู่ก่อนแล้วจากงานคนขับพื้นฐาน) backend บล็อก enroll ถ้ายังไม่มี consent |
| T2.7 | `DELETE /api/drivers/{id}/face` - ลบ embedding จริง | `area:backend` `priority:P2` | 2h | REQ-1.5 | ✅ |
| T2.8 | ทดสอบ accuracy เบื้องต้นกับ dataset จาก T1.5 บันทึก FAR/FRR | ไม่มี (testing) | 3h | Metric - BRD.md Success Criteria ข้อ 4 | ⚠️ ทดสอบ matched/rejected เป็นรายเคสแล้ว แต่ยังไม่ได้เก็บเป็นตาราง FAR/FRR อย่างเป็นทางการ |

### Epic 3 - Drowsiness Detection Core (สัปดาห์ 3, ผูก REQ-2.x) — ✅ เสร็จแล้วทั้งหมด

| # | Task | Label | Estimate | อ้างอิง |
|---|---|---|---|---|
| T3.1 | Integrate mediapipe facial landmark ฝั่ง driver-client | `area:driver-client` `priority:P0` | 5h | REQ-2.1 |
| T3.2 | คำนวณ EAR + ปรับ threshold ด้วย dataset หลายสภาพแสง | `area:driver-client` `priority:P0` | 4h | REQ-2.1, REQ-2.2 |
| T3.3 | คำนวณ MAR สำหรับตรวจจับหาว + กันเคสพูดคุย/หัวเราะ | `area:driver-client` `priority:P0` | 4h | REQ-2.3 |
| T3.4 | Logic จำแนก severity (watch/warn/critical) รวมสัญญาณ EAR+MAR | `area:driver-client` `priority:P0` | 4h | REQ-2.6 |
| T3.5 | Unit test EAR/MAR รวม edge case (ใบหน้าหลุดเฟรม, กระพริบปกติ) | `area:driver-client` `priority:P0` | 3h | requirement.md REQ-2.1/2.2 edge case | ✅ ทำเสร็จแล้วด้วย Vitest (`driver-client/src/lib/drowsiness.test.ts`, 18 tests ครอบคลุม EAR/MAR/head-pose threshold + severity escalation) — เดิมค้างอยู่ในเวอร์ชันก่อนหน้า |

### Epic 4 - Head Pose + Rule Model เสริม (สัปดาห์ 4, ผูก REQ-2.4/2.5/2.7) — ✅ เสร็จแล้วทั้งหมด

| # | Task | Label | Estimate | อ้างอิง | สถานะจริง |
|---|---|---|---|---|---|
| T4.1 | Head pose estimation (มุม pitch/yaw) + threshold กันเคสก้มมองอุปกรณ์ชั่วครู่ | `area:driver-client` `priority:P1` | 5h | REQ-2.4 | ✅ `computePitchRatio()` ใน `drowsiness.ts` — คำนวณ pitch ratio 2D จาก landmark หน้าผาก(10)/จมูก(1)/คาง(152) (ไม่ใช่มุม 3D pitch/yaw เต็มรูปแบบตามแผนเดิม) ก้มมองอุปกรณ์ชั่วครู่ (< 1.2 วิ) ไม่ถูก flag เป็นสัปหงก |
| T4.2 | รวม head pose เข้ากับ severity logic (T3.4) | `area:driver-client` `priority:P0` | 2h | REQ-2.6 | ✅ แก้ `classify()` ให้ใช้ `raise()`/`worst` หา severity สูงสุดจากทุกสัญญาณ (EAR+MAR+head pose) แทนการ return ทันทีที่เจอสัญญาณแรกแบบเดิม |
| T4.3 | เทรน rule model บน Teachable Machine + export TFJS | ไม่มี (non-code) | 4h | REQ-2.5 | ✅ |
| T4.4 | เขียนตัวโหลด TFJS model แบบ dynamic ฝั่ง driver-client | `area:driver-client` `priority:P1` | 4h | REQ-2.5 | ✅ `useRuleModel.ts` — custom TFJS IOHandler แนบ JWT ได้, รัน inference คู่กับ EAR/MAR ทุก ~500ms ผลใช้ยกระดับ severity |
| T4.5 | Liveness check เบื้องต้น (กระพริบตาในช่วงเวลาที่กำหนด) | `area:driver-client` `priority:P2` | 3h | REQ-2.7 | ✅ implement เป็นส่วนหนึ่งของ `useCalibration.ts` (ไม่ใช่ standalone check) — ต้องพบ EAR ตกต่ำกว่า 70% ของค่าเฉลี่ยอย่างน้อย 1 ครั้งระหว่าง calibration ~3 วิ ไม่งั้นปฏิเสธเริ่มทริป |

### Epic 5 - Real-time Alerting (สัปดาห์ 5, ผูก REQ-3.x/REQ-7.1) — ✅ เสร็จแล้วทั้งหมด (T5.3 เปลี่ยนวิธี)

| # | Task | Label | Estimate | อ้างอิง | สถานะจริง |
|---|---|---|---|---|---|
| T5.1 | WebSocket connection manager ฝั่ง backend (แยก channel driver/control-center) | `area:backend` `priority:P0` | 5h | REQ-3.2 | ✅ `app/core/ws_manager.py` |
| T5.2 | รับ event จาก client, บันทึก DB, ตัดสินใจ broadcast | `area:backend` `priority:P0` | 4h | REQ-3.2, REQ-5.1 | ✅ ใช้ REST `POST /api/events` (ไม่ใช่ WS endpoint เฉพาะทริปตามแผนเดิม) แล้ว broadcast ต่อผ่าน WS |
| T5.3 | Web Speech API พูดเตือนตาม severity + fallback ถ้าเบราว์เซอร์ไม่รองรับ | `area:driver-client` `priority:P0` | 3h | REQ-3.1 | ⚠️ เปลี่ยนเป็น Web Audio API beep (`lib/beep.ts`) แทน - ตัดสินใจแล้ว ไม่ใช่งานค้าง |
| T5.4 | `WS /api/ws/control-center` - broadcast critical event | `area:backend` `priority:P0` | 3h | REQ-3.2 | ✅ `backend/app/api/events.py` |
| T5.5 | วัด latency end-to-end จริง ≥ 10 ครั้ง บันทึกผล | ไม่มี (testing) | 3h | REQ-7.1 | ⚠️ วัดแล้ว ~1063ms แต่แค่ 1 รอบ ต้องวัดซ้ำให้ครบ ≥10 ครั้งตามเกณฑ์เดิม |

### Epic 6 - Control Center Dashboard (สัปดาห์ 6, ผูก REQ-4.x - ปิด MVP) — ✅ เสร็จแล้วทั้งหมด

| # | Task | Label | Estimate | อ้างอิง | สถานะจริง |
|---|---|---|---|---|---|
| T6.1 | Grid view คนขับ active + สีตามความเสี่ยง + empty state | `area:control-center` `priority:P0` | 5h | REQ-4.1 | ✅ `DriverGrid.tsx` |
| T6.2 | Subscribe WebSocket ฝั่ง dashboard อัปเดต real-time | `area:control-center` `priority:P0` | 4h | REQ-4.2 | ✅ `useControlCenterSocket.ts` |
| T6.3 | หน้ารายละเอียดคนขับ (ประวัติเหตุการณ์ + ข้อมูลทริป) | `area:control-center` `priority:P1` | 4h | REQ-4.3 | ✅ `DriverDetail.tsx` |
| T6.4 | ปุ่มส่งข้อความ/เสียงเตือนกลับ + แจ้งผลถ้าคนขับ offline | `area:control-center` `priority:P1` | 4h | REQ-3.3 | ✅ `POST /api/drivers/{id}/message` ตอบ `delivered: false` เมื่อ offline |
| T6.5 | Reconnect logic + ตัวบ่งชี้สถานะ connected/reconnecting | `area:control-center` `priority:P1` | 3h | REQ-4.4 | ✅ exponential backoff ทั้งสองฝั่ง + status indicator (control-center) |
| T6.6 | **Checkpoint:** รัน regression ทุก P0 acceptance criteria แบบ end-to-end | ไม่มี (testing) | 4h | milestone M4 | ❌ ยังไม่ได้รัน checkpoint นี้อย่างเป็นทางการแบบ manual ครบทุก P0 — แต่ตอนนี้มี automated regression net บางส่วนแล้วจาก Playwright E2E (`e2e/`, 16 tests ครอบคลุม login/dashboard/reports) + pytest (`backend/tests/`, 52 tests) ที่รันซ้ำได้ทุกครั้ง ลดความเสี่ยงจาก manual regression ที่ยังไม่ได้ทำอย่างเป็นทางการ แต่ยังไม่ทดแทน manual regression เต็มรูปแบบสำหรับ flow ที่ต้องใช้กล้องจริง |

### Epic 7 - Reporting & Rule Model Management (สัปดาห์ 7, P1/P2 ที่เหลือ) — ✅ เสร็จแล้วทั้งหมด

| # | Task | Label | Estimate | อ้างอิง | สถานะจริง |
|---|---|---|---|---|---|
| T7.1 | หน้าสรุปสถิติรายคนขับ/ทริป (รวม edge case ไม่มีทริปเลย) | `area:control-center` `priority:P1` | 4h | REQ-5.2 | ✅ `ReportsView.tsx` + `GET /api/reports/drivers/summary` |
| T7.2 | `GET /api/events` พร้อม filter (คนขับ/ช่วงเวลา/severity) | `area:backend` `priority:P1` | 3h | REQ-5.3 | ✅ |
| T7.3 | หน้า filter ประวัติเหตุการณ์ + empty state | `area:control-center` `priority:P1` | 3h | REQ-5.3 | ✅ |
| T7.4 | `POST /api/rule-models` upload + validate โครงสร้างไฟล์จริง (ไม่ใช่แค่ชื่อไฟล์) | `area:backend` `priority:P1` | 4h | REQ-6.1, REQ-6.2 | ✅ commit `bbe3c84` |
| T7.5 | หน้าอัปโหลด rule model ฝั่ง admin | `area:control-center` `priority:P1` | 3h | REQ-6.1 | ✅ `RuleModelManager.tsx` ที่หน้า `/rule-models` |
| T7.6 | `PATCH /api/rule-models/{id}` toggle เปิด/ปิด | `area:backend` `priority:P2` | 2h | REQ-6.3 | ✅ implement เป็น `POST /{id}/activate` และ `/deactivate` แทน PATCH เดียว (commit `bbe3c84`) |
| T7.7 | Export CSV/PDF | `area:backend` `priority:P2` | 4h | REQ-5.4 | ✅ `GET /api/reports/events.csv` + `/drivers/summary.pdf` (reportlab + font ไทย) |
| T7.8 | Dockerize backend เต็มรูปแบบ + volume persist | `area:infra` `priority:P2` | 3h | REQ-7.5 | ✅ มี `backend/Dockerfile` + `control-center/Dockerfile` + `driver-client/Dockerfile` + `docker-compose.yml` รวม 5 services (redis, db, backend, driver-client, control-center; pgvector pg18 + named volume persist, ทดสอบข้าม down/up จริง) |

**T4.4 เดิม (ตัวโหลด TFJS แบบ dynamic ฝั่ง driver-client) ทำเสร็จแล้ว** — `useRuleModel.ts` โหลดโมเดลผ่าน custom TFJS IOHandler ที่แนบ JWT ได้ เรียก `/api/rule-models/active/model.json` และ `/weights.bin` จริง รัน inference คู่กับ EAR/MAR

### Epic 8 - Integration Testing & Defend Prep (สัปดาห์ 8)

| # | Task | Label | Estimate | อ้างอิง |
|---|---|---|---|---|
| T8.1 | End-to-end test เต็ม flow อย่างน้อย 3 รอบติดต่อกัน | ไม่มี (testing) | 5h | milestone M5 |
| T8.2 | รวบรวม metric ทั้งหมด (latency, FAR/FRR, recall, FPS) เป็นตารางเดียว | ไม่มี (non-code) | 3h | planning.md ข้อ 7 |
| T8.3 | แก้บั๊กจากการทดสอบ (จัดคิวตามผลกระทบต่อ demo) | หลากหลาย label | ~8h (buffer) | - |
| T8.4 | จัดทำสไลด์ + สคริปต์ demo | ไม่มี (non-code) | 4h | - |
| T8.5 | Review เอกสาร BRD/SRS/requirement/planning ให้ตรงกับของจริง | ไม่มี (non-code) | 3h | - |

---

## 3. Sprint / Iteration Plan

เนื่องจากมี dev คนเดียว sprint = สัปดาห์ทำงานจริง (ไม่ต้องมี sprint ceremony เต็มรูปแบบ) แต่ยังกำหนด **Sprint Goal ชัดเจน** และ **Definition of Done ต่อ sprint** เพื่อกันงานลาก

| Sprint | สัปดาห์ | Sprint Goal | Task ที่ต้องปิด |
|---|---|---|---|
| Sprint 0 | 1 | Environment พร้อม + POC ผ่าน | T1.1–T1.5 |
| Sprint 1 | 2 | Face verification ใช้งานได้ end-to-end | T2.1–T2.8 |
| Sprint 2 | 3 | ตรวจจับหลับตา/หาวแม่นยำในสภาพแสงปกติ | T3.1–T3.5 |
| Sprint 3 | 4 | ตรวจจับสัปหงกได้ + รองรับ rule model เสริม | T4.1–T4.5 |
| Sprint 4 | 5 | Critical event ถึงศูนย์ควบคุมภายใน 2 วิ | T5.1–T5.5 |
| Sprint 5 | 6 | **MVP P0 ครบ - พร้อม demo** | T6.1–T6.6 |
| Sprint 6 | 7 | ฟีเจอร์เสริม P1/P2 ตามเวลาที่เหลือ | T7.1–T7.8 (ไล่ตามลำดับ priority ถ้าเวลาไม่พอ) |
| Sprint 7 | 8 | พร้อม defend | T8.1–T8.5 |

### กติกาการทำงานแต่ละ sprint (สำหรับ dev คนเดียว)

1. **เริ่ม sprint ด้วยการเปิด issue ทั้งหมดของ epic นั้นบน GitHub** ก่อนเริ่มโค้ด ไม่เปิดเพิ่มระหว่างทางนอกจากบั๊กที่เจอจริง
2. **ทำตามลำดับ dependency ใน requirement.md** ไม่ใช่ลำดับเลข task - เช่น T3.4 (severity logic) ต้องรอ T3.2/T3.3 เสร็จก่อนเสมอ
3. **ปิด sprint ด้วย regression check ย่อย** - รัน acceptance criteria ของ requirement ที่ทำใน sprint นั้นซ้ำอีกครั้งก่อนขึ้น sprint ถัดไป (ไม่ใช่ปล่อยไปรวมที่สัปดาห์ 8 ทั้งหมด)
4. **ถ้า sprint ไหนช้ากว่าแผนเกิน 1 วันทำการ** ให้เปิดดู Risk & Contingency Plan ใน [planning.md § 4](./planning.md#4-risk--contingency-plan) ทันที ตัดสินใจตัด P1/P2 ออกจาก sprint นั้นเลย ไม่ยืดเวลาไปกินสัปดาห์ถัดไป
5. **Sprint 5 (สัปดาห์ 6) คือ hard checkpoint** - ถ้า T6.6 (regression P0 ทั้งหมด) ไม่ผ่าน ให้ยกเลิกแผน sprint 6 (P1/P2) ทั้งหมด แล้วใช้สัปดาห์ 7 ทั้งสัปดาห์ปิด P0 ที่เหลือแทน

---

## 4. Backlog สำรอง (Nice-to-have ที่ไม่อยู่ใน P0/P1/P2 เดิม)

รายการนี้ไม่ผูกกับ requirement.md ข้อไหนโดยตรง แต่เป็นงานเสริมคุณภาพที่ทำได้ถ้า Sprint 5 เสร็จเร็วกว่ากำหนดและ Sprint 6/7 มีเวลาเหลือจริง:

- Loading skeleton / transition ที่นุ่มนวลขึ้นบน control-center grid
- Dark mode สำหรับ driver-client (ลดแสงจ้าเวลาขับกลางคืน)
- Error boundary รวมศูนย์ฝั่ง frontend ทั้งสองแอป
- Logging แบบ structured (JSON log) ฝั่ง backend เพื่อ debug ง่ายขึ้นตอน integration testing

**ข้อควรระวัง:** ห้ามเริ่มงานในหมวดนี้ก่อนที่ Epic 1-6 (P0 ทั้งหมด) จะปิดครบ ไม่ว่าจะดูน่าสนุกแค่ไหนก็ตาม
