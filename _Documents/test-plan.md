# Test Plan - DriveGuard

**เวอร์ชัน:** 1.3
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [requirement.md](./requirement.md), [SRS.md](./SRS.md), [database-design.md](./database-design.md)

เอกสารนี้ประกอบด้วย **Test Scenario** (ภาพรวม flow ที่ต้องทดสอบ), **Test Case** (ขั้นตอนละเอียดพร้อมข้อมูลทดสอบและผลลัพธ์ที่คาดหวัง), และ **Test Data** ทุกรายการอ้างอิงกลับไปยัง REQ-ID ใน [requirement.md](./requirement.md) เพื่อยืนยัน traceability ระหว่าง requirement → test

**สถานะโค้ด ณ วันที่เขียนเอกสารนี้:** อ้างอิงจากการอ่านโค้ดจริงใน `backend/app/api/`, `backend/app/services/`, `driver-client/src/`, `control-center/src/` — endpoint/error message/ปุ่มที่ระบุในเอกสารนี้เป็นของจริงในโค้ด ไม่ใช่ spec ตั้งต้น หากโค้ดมีการแก้ไขหลังจากนี้ ให้ตรวจสอบและอัปเดตเอกสารนี้ตามไปด้วย

> **อัปเดต v1.3 — มี automated test suite จริงแล้ว (ก่อนหน้านี้เป็น manual test plan ล้วน):** Test case ทั้งหมดด้านล่าง (TC-1.x ถึง TC-7.x) ยังคงเป็น**เอกสารอ้างอิงเชิง manual/exploratory testing** ที่ใช้ตอน demo หรือ regression ด้วยมือ แต่ตอนนี้มี **automated test suite ครอบคลุม 3 ชั้นจริงแล้ว รวม 94 tests**: (1) **Backend** — `backend/tests/` 52 pytest tests (`test_auth.py` 6, `test_authz.py` 10 รวม IDOR regression, `test_face_recognition.py` 8 รวม enroll/verify/delete ด้วย euclidean distance, `test_trips_and_events.py` 8, `test_rule_models.py` 7, `test_reports_export.py` 13 รวม CSV/PDF) รันด้วย pgvector test database แยกจาก dev/Neon โดยเฉพาะ ใช้ transaction-rollback-per-test (แต่ละ test รันในทรานแซกชันที่ rollback ทิ้งเมื่อจบ ไม่ทิ้งข้อมูลค้างข้าม test) — ดู [§ 2.1 ทดสอบ backend อัตโนมัติ](#21-สภาพแวดล้อมทดสอบอัตโนมัติ-backend-pytest) (2) **Frontend unit tests** — `driver-client/src/lib/*.test.ts` ด้วย Vitest 26 tests (`drowsiness.test.ts` 18 ครอบคลุม EAR/MAR/head-pose threshold + severity escalation state machine, `eventQueue.test.ts` 8 ครอบคลุม offline retry queue) (3) **E2E** — `e2e/` ด้วย Playwright 16 tests ครอบคลุม login ทั้ง 3 role (admin/operator/driver), operator dashboard, drivers management, reports export, driver-client login/ready-screen — **ตั้งใจไม่ automate** flow กล้อง/face-verify/liveness/drowsiness-detection เพราะต้องใช้กล้องจริง (ยังคงทดสอบด้วยมือเท่านั้นตามที่ระบุใน [§ 1 ขอบเขตการทดสอบ](#1-ขอบเขตการทดสอบ) — เป็นขอบเขตที่ตกลงกันไว้แล้ว ไม่ใช่ gap) รายละเอียดวิธีรันแต่ละชุดอยู่ที่ [§ 2.1-2.3](#2-สภาพแวดล้อมทดสอบ-test-environment)

---

## สารบัญ

- [1. ขอบเขตการทดสอบ](#1-ขอบเขตการทดสอบ)
- [2. สภาพแวดล้อมทดสอบ (Test Environment)](#2-สภาพแวดล้อมทดสอบ-test-environment)
  - [2.1 Backend (pytest)](#21-สภาพแวดล้อมทดสอบอัตโนมัติ-backend-pytest)
  - [2.2 Frontend unit (Vitest)](#22-สภาพแวดล้อมทดสอบอัตโนมัติ-frontend-unit-vitest)
  - [2.3 E2E (Playwright)](#23-สภาพแวดล้อมทดสอบอัตโนมัติ-e2e-playwright)
- [3. Test Data ชุดหลัก](#3-test-data-ชุดหลัก)
- [4. Test Scenarios (ภาพรวม End-to-End)](#4-test-scenarios-ภาพรวม-end-to-end)
- [5. Test Cases แบบละเอียด](#5-test-cases-แบบละเอียด)
  - [TC กลุ่ม 1: Authentication & Driver Enrollment](#tc-กลุ่ม-1-authentication--driver-enrollment)
  - [TC กลุ่ม 2: Drowsiness Detection Core](#tc-กลุ่ม-2-drowsiness-detection-core)
  - [TC กลุ่ม 3: Alerting](#tc-กลุ่ม-3-alerting)
  - [TC กลุ่ม 4: Control Center Dashboard](#tc-กลุ่ม-4-control-center-dashboard)
  - [TC กลุ่ม 5: Data & Reporting](#tc-กลุ่ม-5-data--reporting)
  - [TC กลุ่ม 6: Rule Model Management](#tc-กลุ่ม-6-rule-model-management)
  - [TC กลุ่ม 7: Non-Functional](#tc-กลุ่ม-7-non-functional)
- [6. Traceability Matrix (REQ → Test Case)](#6-traceability-matrix-req--test-case)

---

## 1. ขอบเขตการทดสอบ

ทดสอบ 3 ส่วนของระบบร่วมกัน: `backend` (FastAPI, มี automated pytest suite + ทดสอบเสริมผ่าน `curl`/Postman), `driver-client` (Next.js, มี Vitest unit test สำหรับ logic ล้วน + Playwright E2E สำหรับ login/ready-screen + ทดสอบผ่านเบราว์เซอร์จริงด้วยกล้องสำหรับ flow ที่เหลือ), `control-center` (Next.js, มี Playwright E2E + ทดสอบผ่านเบราว์เซอร์จริง) — ครอบคลุมทุก REQ ใน [requirement.md](./requirement.md) (ไม่มี REQ ที่ยังไม่ implement เหลือแล้ว — ดู [requirement.md § สถานะการพัฒนาจริงเทียบรายข้อ](./requirement.md#สถานะการพัฒนาจริงเทียบรายข้อ))

**สรุปชั้นการทดสอบอัตโนมัติ (94 automated tests รวม):**

| ชั้น | เครื่องมือ | จำนวน test | ที่ตั้งไฟล์ |
|---|---|---|---|
| Backend API/service | pytest | 52 | `backend/tests/` |
| Frontend unit (logic ล้วน) | Vitest | 26 | `driver-client/src/lib/*.test.ts` |
| End-to-end (browser) | Playwright | 16 | `e2e/tests/` |

**ไม่อยู่ในขอบเขต:** load testing ระดับ production scale, penetration testing เชิงลึก, การทดสอบบนอุปกรณ์มือถือทุกรุ่น (ทดสอบ responsive เบื้องต้นเท่านั้น) — และ **โดยตั้งใจ ไม่ automate flow ที่ต้องใช้กล้องจริง** (face enroll/verify, liveness check, EAR/MAR/head-pose drowsiness detection แบบ end-to-end ในเบราว์เซอร์) เพราะ Playwright ไม่มีกล้องจริงให้ป้อนภาพสด (`getUserMedia` จำลองด้วยไฟล์วิดีโอได้ในทางเทคนิค แต่ไม่สะท้อนพฤติกรรมจริงของ mediapipe/face-api.js) — เป็น **ขอบเขตที่ตกลงกันไว้แล้วอย่างชัดเจน ไม่ใช่ช่องว่างที่ยังไม่ได้ทำ** flow เหล่านี้ยังคงต้องทดสอบด้วยมือผ่านกล้องจริงตาม TC กลุ่ม 1 (บางส่วน)/2/3 (บางส่วน) ด้านล่างเสมอ

---

## 2. สภาพแวดล้อมทดสอบ (Test Environment)

| รายการ | ค่า |
|---|---|
| Backend | `http://localhost:8000` (รันตาม README.md § เริ่มต้นใช้งาน) |
| Driver Client | `http://localhost:3000` |
| Control Center | `http://localhost:3002` |
| Database (dev/manual test) | PostgreSQL local หรือ Neon (มี `pgvector` extension) พร้อม seed ผ่าน `python -m app.seed` |
| กล้อง | เว็บแคมจริง (ทดสอบ face verify / EAR-MAR ต้องใช้กล้องจริง จำลองด้วยภาพนิ่งไม่ได้เพราะต้องมี live video stream — และเป็นเหตุผลที่ flow เหล่านี้ไม่ถูก automate ใน E2E ด้วย) |
| เบราว์เซอร์ที่แนะนำ | Chrome/Edge ล่าสุด (รองรับ `getUserMedia`/WASM เต็มรูปแบบ) |

### 2.1 สภาพแวดล้อมทดสอบอัตโนมัติ — backend (pytest)

`backend/tests/` ใช้ **PostgreSQL + pgvector แยกฐานข้อมูลต่างหาก** จาก dev/Neon โดยเฉพาะ (กันข้อมูลทดสอบไปปนกับข้อมูล dev จริง) แต่ละ test รันอยู่ใน **DB transaction ที่ rollback ทิ้งเมื่อจบ test เสมอ** (transaction-rollback-per-test ผ่าน fixture ใน `conftest.py`) ทำให้ทุก test เป็นอิสระต่อกัน ไม่ต้อง teardown ข้อมูลเอง และรันซ้ำได้โดยไม่สะสมขยะ

```bash
cd backend
pytest                     # รันทั้งหมด 52 tests
pytest tests/test_authz.py # รันเฉพาะไฟล์ (เช่น IDOR/authorization regression)
```

ครอบคลุม: auth (login/JWT), authorization/IDOR regression (กันคนขับปลอม event ใส่ทริปคนอื่น, กัน driver อ่าน report คนอื่น ฯลฯ), face embedding enroll/verify/delete (เทียบ euclidean distance จริง), trip lifecycle, event validation, rule model upload/validate/activate, reports CSV/PDF export

### 2.2 สภาพแวดล้อมทดสอบอัตโนมัติ — frontend unit (Vitest)

```bash
cd driver-client
npm run test        # หรือ vitest run — รัน 26 tests ใน src/lib/*.test.ts
```

ครอบคลุม logic ล้วนที่ไม่ต้องพึ่ง browser API จริง (ไม่ต้อง mock กล้อง): เกณฑ์ threshold ของ EAR/MAR/head-pose ใน `classify()`, state machine ของการยกระดับ severity (escalation), และ `eventQueue.ts` (คิว retry เมื่อออฟไลน์)

### 2.3 สภาพแวดล้อมทดสอบอัตโนมัติ — E2E (Playwright)

```bash
cd e2e
npx playwright test          # รัน 16 tests ทั้งหมด
npx playwright test driver-client   # เฉพาะ driver-client
npx playwright test control-center  # เฉพาะ control-center
```

ครอบคลุม: login ทั้ง 3 role (admin/operator/driver) รวม negative case (role ผิด, password ผิด, session persist ข้าม reload, logout), operator dashboard (แสดงการ์ดคนขับ, คลิกดูรายละเอียด), drivers management page, reports export (CSV + PDF), driver-client ready screen หลัง login — **ไม่ครอบคลุม** ขั้นตอนกล้อง/face-verify/liveness/drowsiness-detection ตามที่ระบุใน § 1

---

## 3. Test Data ชุดหลัก

### 3.1 บัญชีผู้ใช้ (seed จาก `python -m app.seed`)

| Email | Password | Role |
|---|---|---|
| `admin@driveguard.app` | `admin123` | admin |
| `operator@driveguard.app` | `operator123` | operator |

### 3.2 ข้อมูลคนขับสำหรับทดสอบ (สร้างผ่าน DriverManager ก่อนเริ่มเทส)

| ชื่อ | เลขใบขับขี่ | Email | Password | consent | ใช้ในเคส |
|---|---|---|---|---|---|
| สมชาย ใจดี | `DL-TEST-001` | `somchai@test.local` | `driver123` | ✅ ติ๊ก | flow หลัก, face enroll/verify |
| สมหญิง รักขับ | `DL-TEST-002` | `somying@test.local` | `driver123` | ✅ ติ๊ก | คนขับคนที่ 2 (ทดสอบ cross-driver 403, dashboard หลายคัน) |
| สมศักดิ์ ไม่ยินยอม | `DL-TEST-003` | `somsak@test.local` | `driver123` | ❌ ไม่ติ๊ก | ทดสอบ REQ-1.2 negative case |
| สมหมาย ซ้ำใบขับขี่ | `DL-TEST-001` (ซ้ำ) | - | - | - | ทดสอบ duplicate license_no |

### 3.3 ข้อมูลใบหน้า

| รายการ | คำอธิบาย |
|---|---|
| ภาพใบหน้า A | ใบหน้าจริงของผู้ทดสอบ 1 (ใช้ enroll ให้ "สมชาย") |
| ภาพใบหน้า B | ใบหน้าจริงของผู้ทดสอบ 2 ที่ไม่ใช่คนเดียวกับ A (ใช้ verify แบบผิดคน) |
| เฟรมไม่มีใบหน้า | ปิดกล้อง/หันหน้าออกนอกเฟรม/ปิดไฟห้องมืดสนิท |

### 3.4 ไฟล์ rule model สำหรับทดสอบ

| ไฟล์ | คำอธิบาย | ใช้ในเคส |
|---|---|---|
| `valid-model.json` + `valid-weights.bin` | โมเดล TFJS ที่ export จาก Teachable Machine จริง (มี `modelTopology` และ `weightsManifest` ครบ, weights < 50MB) | อัปโหลดสำเร็จ |
| `invalid-not-json.json` | ไฟล์ text ธรรมดาที่ไม่ใช่ JSON เลย (เช่น `"this is not json {{{"`) | REQ-6.2 negative — parse ไม่สำเร็จ |
| `invalid-missing-topology.json` | JSON ที่ถูกต้องแต่ไม่มี key `modelTopology` (เช่น `{"foo": "bar"}`) | REQ-6.2 negative — โครงสร้างไม่ครบ |
| `invalid-missing-weights-manifest.json` | มี `modelTopology` แต่ไม่มี/ `weightsManifest` ไม่ใช่ array | REQ-6.2 negative |
| `oversized-model.json` | ไฟล์ขนาด > 2MB | REQ-6.1 negative |
| `oversized-weights.bin` | ไฟล์ขนาด > 50MB | REQ-6.1 negative |
| `empty-weights.bin` | ไฟล์ขนาด 0 byte | REQ-6.2 negative |

### 3.5 ค่าคงที่ที่ใช้อ้างอิงผลลัพธ์

| ค่า | ที่มา |
|---|---|
| `FACE_EMBEDDING_DIM = 128` | `backend/app/models/face_embedding.py` |
| `MATCH_THRESHOLD = 0.6` (euclidean distance) | `backend/app/services/face_embedding_service.py` — `distance < 0.6` = matched |
| No-response escalation timeout = **8 วินาที** | `driver-client/src/lib/drowsiness.ts` (`shouldEscalateNoResponse`) |
| Calibration duration = **~3 วินาที** | `driver-client` UI ข้อความ "โปรดลืมตาปกติ มองกล้องตรงๆ ~3 วินาที" — ใช้วัด baseline EAR + pitch พร้อมตรวจ liveness ในช่วงเดียวกัน |
| WARN beep cooldown = 4000ms, CRITICAL beep cooldown = 1500ms | `driver-client/src/lib/beep.ts` |
| Model upload limit: `model.json` ≤ 2MB, `weights.bin` ≤ 50MB | `backend/app/services/rule_model_service.py` |
| `PITCH_NOD_RATIO = 0.82` (สัปหงกเมื่อ pitch ต่ำกว่า 82% ของ baseline), warn ≥ 18 เฟรม (~1.2 วิ), critical ≥ 30 เฟรม (~2 วิ) | `driver-client/src/lib/drowsiness.ts` |
| `BLINK_RATIO = 0.7` (liveness ผ่านถ้า EAR ตกต่ำกว่า 70% ของค่าเฉลี่ยที่เก็บมาอย่างน้อย 1 ครั้งระหว่าง calibration) | `driver-client/src/lib/useCalibration.ts` |
| Latency เป้าหมาย critical event → control-center | ≤ 2 วินาที (REQ-7.1) |

---

## 4. Test Scenarios (ภาพรวม End-to-End)

| Scenario ID | ชื่อ | คำอธิบายสั้น | REQ ที่ครอบคลุม |
|---|---|---|---|
| SC-01 | Admin ลงทะเบียนคนขับใหม่ครบวงจร (ข้อมูล + บัญชี + ใบหน้า) | Admin เพิ่มคนขับ → ผูกบัญชี login → ลงทะเบียนใบหน้า → คนขับ login ได้ | REQ-1.1, 1.2, 1.4 |
| SC-02 | คนขับเริ่มทริปแบบเต็มรูปแบบ (2FA + ตรวจจับ + แจ้งเตือน + บันทึก) | Login → verify หน้า → calibrate → ตรวจจับง่วง → beep → event ส่งไป backend → broadcast ไป control-center | REQ-1.3, 2.1-2.3, 2.6, 3.1-3.2, 5.1, 7.1 |
| SC-03 | คนขับไม่ตอบสนองต่อการเตือน → escalate อัตโนมัติ | severity ค้างที่ warn เกิน 8 วิ → เป็น critical เอง | REQ-3.4 |
| SC-04 | Operator มอนิเตอร์และตอบโต้เหตุการณ์วิกฤต | เห็น event real-time บน dashboard → ส่งข้อความกลับคนขับ | REQ-3.3, 4.1, 4.2, 4.3 |
| SC-05 | คนขับจบทริปและ Admin/Operator ดูรายงานย้อนหลัง | จบทริป → ดูสรุปสถิติ → filter เหตุการณ์ → export CSV/PDF | REQ-5.2, 5.3, 5.4 |
| SC-06 | Admin จัดการ Rule Model ครบวงจร | อัปโหลดโมเดล → เปิดใช้งาน → คนขับใช้งานจริงระหว่างทริป → ปิดใช้งาน | REQ-2.5, 6.1, 6.2, 6.3 |
| SC-07 | ลบข้อมูลใบหน้าตามคำขอ (Right to be Forgotten) | Admin ลบ face embedding → คนขับ verify ด้วยหน้าเดิมไม่ผ่านอีกต่อไป | REQ-1.5 |
| SC-08 | WebSocket หลุดกลางทาง → reconnect อัตโนมัติ | ปิด backend/เน็ตกลางทาง → เปิดกลับมา → client reconnect เอง | REQ-4.4 |
| SC-09 | Security: ป้องกันการปลอมตัว/เข้าถึงข้ามสิทธิ์ | คนขับพยายามยืนยันใบหน้าแทนคนอื่น, non-admin เรียก endpoint admin, token หมดอายุ | REQ-1.3 (negative), 7.2, 7.4 |

---

## 5. Test Cases แบบละเอียด

รูปแบบแต่ละเคส: **Precondition → Steps → Test Data → Expected Result → REQ Ref**

### TC กลุ่ม 1: Authentication & Driver Enrollment

#### TC-1.1-01 — Admin เพิ่มคนขับใหม่สำเร็จ
- **Precondition:** login เป็น admin (`admin@driveguard.app`)
- **Steps:**
  1. เปิด control-center → หน้า Drivers (DriverManager)
  2. กรอกฟอร์ม "ลงทะเบียนคนขับใหม่": ชื่อ, เลขใบขับขี่, email, password, ติ๊ก checkbox ยินยอม
  3. กดปุ่ม **"ลงทะเบียน"**
- **Test Data:** ชื่อ = "สมชาย ใจดี", เลขใบขับขี่ = `DL-TEST-001`, email = `somchai@test.local`, password = `driver123`, consent = ติ๊ก
- **Expected Result:** `POST /api/drivers` ตอบ `201`; แถวคนขับใหม่ปรากฏในตารางทันที; `consent_given_at` มีค่า timestamp ไม่ใช่ null
- **REQ Ref:** REQ-1.1

#### TC-1.1-02 — [Negative] เพิ่มคนขับด้วยเลขใบขับขี่ซ้ำ
- **Precondition:** มีคนขับ `DL-TEST-001` อยู่แล้ว (จาก TC-1.1-01)
- **Steps:** ทำซ้ำ TC-1.1-01 ด้วยเลขใบขับขี่เดิม
- **Test Data:** เลขใบขับขี่ = `DL-TEST-001` (ซ้ำ), email ใหม่
- **Expected Result:** `POST /api/drivers` ตอบ `400`, `detail: "เลขใบขับขี่นี้มีอยู่ในระบบแล้ว"`; ไม่มีแถวใหม่ถูกสร้าง
- **REQ Ref:** REQ-1.1

#### TC-1.1-03 — [Negative] เพิ่มคนขับด้วย email ซ้ำ
- **Steps:** ทำซ้ำ TC-1.1-01 ด้วย email เดิมแต่เลขใบขับขี่ใหม่
- **Test Data:** email = `somchai@test.local` (ซ้ำ), เลขใบขับขี่ = `DL-TEST-999`
- **Expected Result:** `400`, `detail: "อีเมลนี้มีผู้ใช้งานในระบบแล้ว"`
- **REQ Ref:** REQ-1.1

#### TC-1.2-01 — Consent บังคับก่อนบันทึกใบหน้า
- **Precondition:** มีคนขับ "สมศักดิ์ ไม่ยินยอม" ที่ `consent_given_at IS NULL` (สร้างโดยไม่ติ๊ก checkbox ตอนลงทะเบียน)
- **Steps:**
  1. เปิด DriverManager → กดปุ่ม **"ลงทะเบียนใบหน้า"** ที่แถวคนขับนี้
  2. เปิดกล้อง ถ่ายภาพใบหน้า A → กดยืนยัน
- **Test Data:** driver = "สมศักดิ์ ไม่ยินยอม" (`consent_given_at = NULL`)
- **Expected Result:** `POST /api/drivers/{id}/face` ตอบ `400`, `detail: "ต้องได้รับความยินยอมจากคนขับก่อนบันทึกใบหน้า"`; ไม่มี record ใน `face_embeddings`
- **REQ Ref:** REQ-1.2

#### TC-1.1/1.2-04 — ลงทะเบียนใบหน้าสำเร็จ (มี consent แล้ว)
- **Precondition:** คนขับ "สมชาย ใจดี" มี `consent_given_at` แล้ว
- **Steps:**
  1. DriverManager → กดปุ่ม **"ลงทะเบียนใบหน้า"** ที่แถวสมชาย
  2. เปิดกล้อง จับภาพใบหน้า A ชัดเจน แสงเพียงพอ → ยืนยัน
- **Test Data:** ภาพใบหน้า A
- **Expected Result:** `POST /api/drivers/{id}/face` ตอบ `201 {"ok": true}`; `GET /api/drivers/{id}` คืน `has_face_embedding: true`; แถวในตารางแสดง badge "ลงทะเบียนแล้ว"
- **REQ Ref:** REQ-1.1, REQ-7.3

#### TC-1.1-05 — [Negative] ลงทะเบียนใบหน้าตอนไม่พบใบหน้าในเฟรม
- **Steps:** เปิดกล้องแล้วหันหน้าออกนอกเฟรม/ปิดไฟมืดสนิท → กดถ่ายภาพ
- **Test Data:** เฟรมไม่มีใบหน้า
- **Expected Result:** Client (`face-api.js`) ตรวจไม่พบใบหน้า → แสดงข้อความ error ที่ระบุสาเหตุ ("ไม่พบใบหน้าในภาพ") ก่อนจะยิง request ไป backend เลย ไม่มี record ถูกสร้าง
- **REQ Ref:** REQ-1.1 (Negative/Edge Case)

#### TC-1.3-01 — คนขับ Login สำเร็จ + ยืนยันใบหน้าผ่าน → เริ่มทริปได้
- **Precondition:** สมชาย มี login account + face embedding แล้ว (จาก TC-1.1-04)
- **Steps:**
  1. เปิด driver-client → กรอก email = `somchai@test.local`, password = `driver123` → กด **"เข้าสู่ระบบ"**
  2. กดปุ่ม **"เริ่มทริป + เปิดกล้อง"**
  3. ระบบพาไปหน้า FaceVerifyScreen ("ยืนยันตัวตนด้วยใบหน้า") → มองกล้องตรงๆ (ใบหน้า A คนเดียวกับตอน enroll) → กด **"ยืนยันใบหน้า"**
- **Test Data:** email/password ของสมชาย, ใบหน้า A (คนเดียวกับที่ enroll ไว้)
- **Expected Result:** `POST /api/drivers/{id}/face/verify` ตอบ `matched: true, distance < 0.6`; หน้าจอเปลี่ยนไปที่ "กำลังปรับเทียบ" (calibration) แล้วเข้าสู่ทริปจริง (`POST /api/trips/start` ตอบ `201`)
- **REQ Ref:** REQ-1.3, REQ-1.4

#### TC-1.3-02 — [Negative] ยืนยันใบหน้าไม่ตรงกับที่ลงทะเบียนไว้
- **Precondition:** เหมือน TC-1.3-01 แต่ใช้คนละใบหน้า
- **Steps:** ทำ TC-1.3-01 ถึงขั้นตอนที่ 3 แต่ใช้ **ใบหน้า B** (คนละคนกับตอน enroll) แทน
- **Test Data:** ใบหน้า B
- **Expected Result:** `matched: false, distance ≥ 0.6`; แสดงข้อความ "ใบหน้าไม่ตรงกับที่ลงทะเบียนไว้ — กรุณาลองใหม่ หรือติดต่อ admin"; ทริปยังไม่เริ่ม (ยังอยู่หน้า verify)
- **REQ Ref:** REQ-1.3 (Negative)

#### TC-1.3-03 — [Negative] ไม่พบใบหน้าในเฟรมตอนยืนยัน
- **Steps:** ที่หน้า FaceVerifyScreen หันหน้าออกนอกเฟรมหรือปิดไฟมืด → กด **"ยืนยันใบหน้า"**
- **Expected Result:** แสดงข้อความ **"ไม่พบใบหน้าในกล้อง — มองกล้องตรงๆ ในที่แสงเพียงพอ"** — ข้อความต้องแยกชัดเจนจากกรณี "ใบหน้าไม่ตรง" ใน TC-1.3-02; ไม่มี request ไป `/face/verify` เลย (client เช็คก่อนส่ง)
- **REQ Ref:** REQ-1.3 (Negative/Edge Case — ระบุชัดว่าต้องแยกข้อความ 2 กรณี)

#### TC-1.3-04 — [Security] คนขับพยายามยืนยันใบหน้าแทน driver_id คนอื่น
- **Precondition:** login เป็นคนขับ "สมชาย" (มี JWT ของ driver_id ตัวเอง)
- **Steps:** เรียก `POST /api/drivers/{สมหญิง_id}/face/verify` ตรงๆ ด้วย token ของสมชาย (เช่นผ่าน curl/Postman แก้ URL เอง)
- **Test Data:** `driver_id` ใน URL = ของสมหญิง, JWT = ของสมชาย
- **Expected Result:** `403`, `detail: "ยืนยันใบหน้าได้เฉพาะบัญชีของตัวเองเท่านั้น"`
- **REQ Ref:** REQ-1.3 (Security — ป้องกัน spoofing)

#### TC-1.4-01 — Login ผิด password
- **Steps:** กรอก email ถูกต้องแต่ password ผิด → กด login
- **Test Data:** email = `admin@driveguard.app`, password = `wrongpass`
- **Expected Result:** `401`, `detail: "อีเมลหรือรหัสผ่านไม่ถูกต้อง"` — ข้อความต้อง**เหมือนกัน**กับกรณี email ไม่มีในระบบ (กัน user enumeration)
- **REQ Ref:** REQ-1.4, REQ-7.2

#### TC-1.4-02 — [Negative] Login ด้วย email ที่ไม่มีในระบบ
- **Test Data:** email = `notexist@test.local`, password = `anything`
- **Expected Result:** `401`, `detail: "อีเมลหรือรหัสผ่านไม่ถูกต้อง"` (ข้อความเดียวกับ TC-1.4-01 เป๊ะ)
- **REQ Ref:** REQ-1.4

#### TC-1.5-01 — ลบข้อมูลใบหน้าตามคำขอ (Right to be Forgotten)
- **Precondition:** สมชายมี face embedding แล้ว (จาก TC-1.1-04)
- **Steps:**
  1. Admin เปิด DriverManager → แถวสมชาย กดปุ่ม **"ลบใบหน้า"** → ยืนยัน
  2. คนขับ (สมชาย) เข้าสู่ระบบ → กด "เริ่มทริป" → ระบบควร**ข้าม**ขั้น face verify ไปเลย (ไม่มี embedding ให้ verify)
- **Expected Result:** ขั้นตอน 1: `DELETE /api/drivers/{id}/face` ตอบ `204`, `has_face_embedding` กลายเป็น `false`; ขั้นตอน 2: ทริปเริ่มได้ทันทีโดยไม่ต้องยืนยันหน้า (ตาม logic `fetchHasFaceEmbedding` ใน `DriverScreen.tsx`)
- **REQ Ref:** REQ-1.5

#### TC-1.5-02 — [Negative] ลบใบหน้าซ้ำ (ไม่มีอะไรให้ลบ)
- **Precondition:** ทำ TC-1.5-01 ไปแล้ว (ไม่มี embedding เหลือ)
- **Steps:** เรียก `DELETE /api/drivers/{id}/face` ซ้ำอีกครั้ง
- **Expected Result:** `404`, `detail: "ไม่พบข้อมูลใบหน้าของคนขับรายนี้"`
- **REQ Ref:** REQ-1.5

#### TC-1.5-03 — ยืนยันด้วยใบหน้าเดิมหลังลบแล้วต้องไม่ผ่าน
- **Precondition:** ทำ TC-1.5-01 แล้ว (ลบ embedding ของสมชายแล้ว) แต่สมมติมีการ enroll ใหม่ให้คนขับคนอื่นเพื่อทดสอบ หรือย้อนกลับไป enroll สมชายใหม่แล้วลบอีกครั้งก่อนทดสอบข้อนี้
- **Steps:** เรียก `POST /api/drivers/{id}/face/verify` ด้วยใบหน้า A (embedding เดิมที่เคยลงทะเบียน)
- **Expected Result:** `matched: false, distance: null` (ไม่มี stored embedding ให้เทียบ) — ไม่ error 500, ตอบเป็น "ไม่ตรง" อย่างสุภาพ
- **REQ Ref:** REQ-1.5 (Negative/Edge Case)

---

### TC กลุ่ม 2: Drowsiness Detection Core

#### TC-2.1-01 — คำนวณ EAR แบบ real-time ระหว่างทริป
- **Precondition:** อยู่ในทริป (phase = active) กล้องเปิดปกติ มองตรง
- **Steps:** สังเกตค่า EAR ที่แสดงบนหน้าจอต่อเนื่องขณะขยับหน้าเล็กน้อย
- **Expected Result:** ค่า EAR อัปเดตต่อเนื่อง (ไม่ค้าง) ที่ ≥ 10 FPS โดยประมาณ (สังเกตด้วยตาว่าไม่กระตุก)
- **REQ Ref:** REQ-2.1

#### TC-2.1-02 — [Negative] ใบหน้าหลุดจากเฟรมกล้องชั่วคราว
- **Steps:** ระหว่างทริป หันหน้าออกนอกเฟรมกล้อง 2-3 วินาที แล้วหันกลับเข้าเฟรม
- **Expected Result:** แอปไม่ crash, ไม่มี error message ค้างจอ, ค่า EAR กลับมาคำนวณต่อได้ปกติทันทีที่ใบหน้ากลับเข้าเฟรม
- **REQ Ref:** REQ-2.1 (Negative/Edge Case)

#### TC-2.2-01 — ตรวจจับหลับตานาน (EAR ต่ำต่อเนื่อง)
- **Precondition:** ผ่าน calibration แล้ว (baseline EAR วัดจากตาปกติของผู้ทดสอบ)
- **Steps:** หลับตาค้างไว้นานกว่าเกณฑ์ threshold ต่อเนื่อง (ดูตาราง SRS.md ภาคผนวก A: หลับตา 2-4 วิ = warn, > 4 วิ = critical)
- **Test Data:** หลับตาค้าง 3 วินาที
- **Expected Result:** severity เปลี่ยนเป็น `warn` (หรือสูงกว่า) ภายในเวลาที่สอดคล้องกับเกณฑ์
- **REQ Ref:** REQ-2.2

#### TC-2.2-02 — [Negative] กระพริบตาปกติต้องไม่ถูก flag
- **Steps:** กระพริบตาปกติ (< 1 วินาที) ต่อเนื่องหลายครั้งระหว่างทริป
- **Expected Result:** severity ยังคงเป็น `normal` ไม่กระโดดไป `watch`/`warn` จากการกระพริบตาปกติ (false positive ต้องไม่เกิด)
- **REQ Ref:** REQ-2.2 (Negative/Edge Case)

#### TC-2.3-01 — ตรวจจับการหาว (MAR สูง)
- **Steps:** อ้าปากหาวจริงจัง (อ้ากว้าง ค้างไว้ ~1-2 วินาที)
- **Expected Result:** ระบบ flag เหตุการณ์ "หาว" เมื่อ MAR เกิน threshold ที่กำหนด
- **REQ Ref:** REQ-2.3

#### TC-2.3-02 — [Negative] พูดคุย/หัวเราะปกติต้องไม่ถูก flag เป็นหาวถี่เกินไป
- **Steps:** พูดคุย/หัวเราะตามปกติต่อเนื่อง 30 วินาที
- **Expected Result:** ไม่ flag เป็น "หาว" ผิดพลาดบ่อยเกินไปจนกลายเป็น severity สูงขึ้นเรื่อยๆ (baseline การพูดคุยไม่ควร trigger MAR threshold เดียวกับการหาวจริง)
- **REQ Ref:** REQ-2.3 (Negative/Edge Case)

#### TC-2.4-01 — ตรวจจับสัปหงก (ก้มหน้าค้างนาน)
- **Precondition:** ผ่าน calibration แล้ว (baseline pitch วัดตอนมองตรงของผู้ทดสอบ)
- **Steps:** ก้มหน้าลงค้างไว้ต่อเนื่อง ~1.5 วินาที (เกินเกณฑ์ warn ที่ 18 เฟรม ≈ 1.2 วิ)
- **Test Data:** ก้มหน้าจนมุมก้มลดสัดส่วน pitch ต่ำกว่า 82% ของ baseline (`PITCH_NOD_RATIO`) ค้างไว้ ~1.5 วิ
- **Expected Result:** severity ขึ้นเป็น `warn`; ถ้าก้มค้างต่อจน ~2 วิ (30 เฟรม) severity ขึ้นเป็น `critical`
- **REQ Ref:** REQ-2.4

#### TC-2.4-02 — [Negative] ก้มมองอุปกรณ์ชั่วครู่ต้องไม่ถูก flag เป็นสัปหงก
- **Steps:** ก้มหน้ามองอุปกรณ์/แผงหน้าปัดสั้นๆ (< 1 วินาที) แล้วเงยกลับขึ้นมองตรงทันที ทำซ้ำหลายครั้ง
- **Expected Result:** severity ไม่ขึ้นถึง `warn` จากการก้มสั้นๆ นี้ (นับต่อเนื่อง < 18 เฟรม ยังไม่ถึงเกณฑ์ warn) — ป้องกัน false positive จากการก้มมองมาตรวัด/มือถือปกติ
- **REQ Ref:** REQ-2.4 (Negative/Edge Case)

#### TC-2.6-01 — จำแนก severity เดี่ยว (สัญญาณเดียว → watch)
- **Steps:** สร้างสัญญาณ EAR ต่ำระดับ watch เพียงอย่างเดียว (หลับตา 1-2 วิ)
- **Expected Result:** severity = `watch`
- **REQ Ref:** REQ-2.6

#### TC-2.6-02 — จำแนก severity รวมสัญญาณ (EAR+MAR+head pose พร้อมกัน → severity สูงขึ้น)
- **Steps:** ทำให้เกิดทั้งหลับตานาน (warn-level), หาว, และก้มหน้า (สัปหงก) พร้อมกันหรือใกล้เคียงกันในช่วงเวลาเดียว
- **Expected Result:** severity ที่ได้คือ**ค่าสูงสุด**ในบรรดาทุกสัญญาณที่ตรวจพบ (`classify()` ใช้ `raise()`/`worst` หา severity สูงสุดจากทุกสัญญาณ ไม่ใช่ return ทันทีที่เจอสัญญาณแรกแบบเดิม) — ทดสอบยืนยันว่าสัญญาณที่มาทีหลังไม่ทำให้ severity ตกลงถ้าสัญญาณก่อนหน้ารุนแรงกว่า
- **REQ Ref:** REQ-2.6 (Negative/Edge Case — การรวมสัญญาณ)

#### TC-2.5-01 — Rule model เสริมยกระดับ severity เมื่อ predict > 0.5
- **Precondition:** admin เปิดใช้งาน (activate) rule model ที่ trained ให้ output > 0.5 เมื่อ input EAR/MAR สอดคล้องกับพฤติกรรมเป้าหมาย (ดู TC-6.3-01)
- **Steps:** เข้าทริปโดยมี rule model active → ทำให้เกิดสัญญาณ EAR/MAR ที่ severity คำนวณจาก EAR/MAR อย่างเดียวได้ `watch`
- **Expected Result:** severity ถูกยกระดับขึ้นอีก 1 ขั้น (เช่น `watch` → `warn`) เพราะ `predictRuleModel()` คืนค่า > 0.5 — สังเกต network request ไปที่ `/api/rule-models/active/model.json`/`weights.bin` สำเร็จ
- **REQ Ref:** REQ-2.5

#### TC-2.5-02 — [Negative] ไม่มี rule model active → fallback เหลือ EAR/MAR
- **Precondition:** ไม่มี rule model ใดๆ active อยู่ (deactivate ทั้งหมด)
- **Steps:** เข้าทริปตามปกติ
- **Expected Result:** ไม่มี error/crash; severity คำนวณจาก EAR/MAR อย่างเดียว (ไม่มีการยกระดับเพิ่ม); `GET /api/rule-models/active/model.json` ตอบ `404` แต่ client จับ error เงียบๆ (fallback)
- **REQ Ref:** REQ-2.5 (Negative/Edge Case)

#### TC-2.7-01 — Liveness check ผ่าน (กระพริบตาจริงระหว่าง calibration)
- **Precondition:** กดเริ่มทริปแล้ว อยู่ในช่วง calibration (~3 วินาที, มองกล้องตรงๆ)
- **Steps:** ระหว่าง calibration กระพริบตาตามปกติอย่างน้อย 1 ครั้ง
- **Expected Result:** `livenessPassed = true`; หลัง calibration จบ phase เปลี่ยนเป็น `active` ตามปกติ ไม่มีข้อความปฏิเสธ
- **REQ Ref:** REQ-2.7

#### TC-2.7-02 — [Negative] Liveness check ไม่ผ่าน (ไม่มีการกระพริบตาเลย)
- **Precondition:** กดเริ่มทริป อยู่ในช่วง calibration
- **Steps:** เพ่งมองกล้องนิ่งๆ โดยไม่กระพริบตาเลยตลอดช่วง calibration ~3 วินาที (หรือจำลองด้วยภาพนิ่ง/วิดีโอค้างจ่อกล้อง)
- **Test Data:** EAR คงที่ตลอดช่วง calibration ไม่มีค่าตกต่ำกว่า 70% ของค่าเฉลี่ย (`BLINK_RATIO`)
- **Expected Result:** `livenessPassed = false` → ระบบเรียก `endTrip()` จบทริปที่เพิ่งสร้างไว้ทันที ปิดกล้อง กลับไปที่ phase `ready` พร้อมข้อความ **"ตรวจไม่พบการกระพริบตา — เพื่อความปลอดภัยต้องเป็นคนจริงหน้ากล้อง (ห้ามใช้รูปถ่าย) กรุณาเริ่มทริปใหม่และกระพริบตาตามปกติ"** — ต้องไม่เข้าสู่ phase `active` เด็ดขาด
- **REQ Ref:** REQ-2.7 (Negative/Edge Case)

---

### TC กลุ่ม 3: Alerting

#### TC-3.1-01 — เสียงเตือนเล่นเมื่อ severity ≥ warn
- **Steps:** ทำให้ severity ขึ้นถึง `warn`
- **Expected Result:** ได้ยินเสียง beep ทันที (WARN_PATTERN) ผ่าน Web Audio API — cooldown 4000ms ก่อนเล่นซ้ำรอบถัดไปถ้า severity ยังเป็น warn ต่อเนื่อง
- **REQ Ref:** REQ-3.1 *(หมายเหตุ: implement เป็นเสียง beep ไม่ใช่เสียงพูด Web Speech API ตามที่ระบุเดิมใน requirement.md — เป็นการตัดสินใจเปลี่ยนแล้ว ไม่ใช่ bug)*

#### TC-3.1-02 — เสียงเตือนระดับ critical เข้มข้นกว่า warn
- **Steps:** ทำให้ severity ขึ้นถึง `critical`
- **Expected Result:** ได้ยินเสียง beep รูปแบบ CRITICAL_PATTERN (cooldown สั้นกว่า 1500ms เล่นถี่กว่า warn)
- **REQ Ref:** REQ-3.1

#### TC-3.2-01 — Event ระดับ critical ถูกส่งและปรากฏที่ control-center ภายใน 2 วินาที
- **Precondition:** เปิด control-center dashboard ค้างไว้ (subscribe WS แล้ว), เปิด driver-client อยู่ในทริป
- **Steps:**
  1. จับเวลาเริ่มต้นตอนที่ severity ขึ้นเป็น `critical` ที่ driver-client
  2. สังเกตเวลาที่การ์ดคนขับใน control-center เปลี่ยนสีเป็นแดง
- **Expected Result:** `POST /api/events` (severity=critical) → backend บันทึก DB → broadcast ผ่าน `WS /api/ws/control-center` → การ์ดเปลี่ยนสถานะ **ภายใน ≤ 2 วินาที** จากจุดที่ severity เปลี่ยนที่ driver-client (ทดสอบซ้ำอย่างน้อย 10 ครั้งเพื่อยืนยัน consistency ตาม REQ-7.1)
- **REQ Ref:** REQ-3.2, REQ-7.1

#### TC-3.3-01 — Operator ส่งข้อความถึงคนขับที่ online สำเร็จ
- **Precondition:** คนขับ (สมชาย) อยู่ในทริป, เปิด driver-client ค้างไว้ (WS `/api/ws/driver` เชื่อมต่ออยู่)
- **Steps:**
  1. Operator เปิดหน้า DriverDetail ของสมชาย → พิมพ์ข้อความ + เลือกระดับ (เช่น "warn") → กดส่ง
- **Test Data:** ข้อความ = "โปรดหยุดพักรถ 10 นาที", severity = "warn"
- **Expected Result:** `POST /api/drivers/{id}/message` ตอบ `delivered: true`; driver-client แสดง/เล่นเสียงข้อความทันที (OPERATOR_MESSAGE_PATTERN)
- **REQ Ref:** REQ-3.3

#### TC-3.3-02 — [Negative] Operator ส่งข้อความถึงคนขับที่ offline
- **Precondition:** คนขับปิดแอป/ไม่ได้ login (ไม่มี WS connection ค้างอยู่)
- **Steps:** ทำ TC-3.3-01 ซ้ำกับคนขับที่ offline
- **Expected Result:** `POST /api/drivers/{id}/message` ตอบ `delivered: false`; UI ฝั่ง operator ต้องแสดงชัดเจนว่า**ส่งไม่สำเร็จ** ไม่ใช่แสดงว่าสำเร็จทั้งที่ยังไม่ถึง
- **REQ Ref:** REQ-3.3 (Negative/Edge Case)

#### TC-3.4-01 — Escalate อัตโนมัติเมื่อไม่ตอบสนองต่อ warn เกิน 8 วินาที
- **Precondition:** severity ขึ้นเป็น `warn` แล้ว
- **Steps:** คงพฤติกรรม (หลับตา/หาว) ต่อเนื่องโดยไม่ให้ severity กลับสู่ `normal`/`watch` เลยเป็นเวลา > 8 วินาที
- **Test Data:** เวลาที่ทดสอบ t+0s (เริ่ม warn), t+5s (ยังเป็น warn), t+8s (ยังไม่ตอบสนอง)
- **Expected Result:** ที่ t+8s severity ถูก escalate เป็น `critical` เองโดยอัตโนมัติ แม้ EAR/MAR จะยังอยู่ระดับ warn เดิมไม่ได้แย่ลง
- **REQ Ref:** REQ-3.4

#### TC-3.4-02 — [Negative] ไม่ escalate ถ้าคนขับตอบสนอง (กลับสู่ normal) ก่อนครบ 8 วิ
- **Steps:** severity ขึ้นเป็น warn → ก่อนครบ 8 วิ ให้ลืมตา/นั่งตัวตรงจนค่า EAR/MAR กลับสู่ normal
- **Test Data:** t+0s (warn), t+5s (กลับสู่ normal)
- **Expected Result:** ไม่ escalate เป็น critical (นิยาม "response" = severity หลุดจาก warn ได้จริงอย่างน้อยครั้งเดียว)
- **REQ Ref:** REQ-3.4 (Negative/Edge Case)

---

### TC กลุ่ม 4: Control Center Dashboard

#### TC-4.1-01 — แสดงคนขับทั้งหมดพร้อมสีตามความเสี่ยง
- **Precondition:** มีคนขับ 2 คนกำลังอยู่ในทริป (สมชาย severity=normal, สมหญิง severity=warn)
- **Steps:** เปิด control-center หน้า dashboard grid
- **Expected Result:** เห็นการ์ดทั้ง 2 คน สีตรงกับ severity ล่าสุด (สมชาย=เขียว, สมหญิง=เหลือง)
- **REQ Ref:** REQ-4.1

#### TC-4.1-02 — [Negative] ไม่มีคนขับ online เลย
- **Precondition:** ไม่มีคนขับคนใดอยู่ในทริป active
- **Steps:** เปิด dashboard
- **Expected Result:** แสดง empty state ที่สื่อความหมายชัดเจน (ข้อความบอกว่ายังไม่มีคนขับ online) ไม่ใช่หน้าว่างเปล่า
- **REQ Ref:** REQ-4.1 (Negative/Edge Case)

#### TC-4.2-01 — อัปเดตสถานะ real-time โดยไม่ต้อง refresh
- **Steps:** เปิด dashboard ค้างไว้ → จากอีกเบราว์เซอร์ ทำให้คนขับคนหนึ่ง severity เปลี่ยน
- **Expected Result:** การ์ดของคนขับนั้นเปลี่ยนสี/ตัวเลขทันทีโดยไม่ต้องกด refresh หน้า
- **REQ Ref:** REQ-4.2

#### TC-4.2-02 — การ์ดหายไปจาก active grid เมื่อคนขับจบทริป
- **Steps:** คนขับกด **"จบทริป"** ระหว่างที่ dashboard เปิดค้างอยู่
- **Expected Result:** การ์ดของคนขับนั้นหายไปจาก active grid โดยอัตโนมัติ ไม่ต้อง refresh
- **REQ Ref:** REQ-4.2 (Negative/Edge Case)

#### TC-4.3-01 — คลิกดูรายละเอียดคนขับรายบุคคล
- **Steps:** คลิกที่การ์ดคนขับ → เข้าหน้า DriverDetail
- **Expected Result:** เห็นประวัติเหตุการณ์ของทริปปัจจุบัน + ข้อมูลทริป (เวลาเริ่ม, จำนวนเหตุการณ์สะสม)
- **REQ Ref:** REQ-4.3

#### TC-4.3-02 — [Negative] คนขับยังไม่มีเหตุการณ์ใดๆ ในทริปปัจจุบัน
- **Precondition:** คนขับเพิ่งเริ่มทริป ยังไม่มี severity เกิน normal เลย
- **Steps:** เข้าหน้า DriverDetail ของคนขับคนนั้น
- **Expected Result:** แสดงข้อความว่า "ยังไม่มีเหตุการณ์" ไม่ใช่ error หรือหน้าเปล่าที่ดูเหมือนบั๊ก
- **REQ Ref:** REQ-4.3 (Negative/Edge Case)

#### TC-4.4-01 — WebSocket reconnect อัตโนมัติเมื่อหลุดการเชื่อมต่อ
- **Precondition:** control-center เปิดอยู่ เชื่อมต่อ WS สำเร็จ (แสดง "เชื่อมต่อแล้ว")
- **Steps:**
  1. ปิด backend process (จำลองเน็ตหลุด/server ล่ม)
  2. สังเกต indicator เปลี่ยนเป็น "กำลังเชื่อมต่อใหม่"
  3. เปิด backend กลับมา
- **Expected Result:** ระหว่างหลุด indicator แสดงสถานะ reconnecting ชัดเจน; เมื่อ backend กลับมา online, client reconnect เองภายในไม่กี่วินาที (exponential backoff 1s→2s→4s→...สูงสุด 15s) โดยไม่ต้อง refresh หน้าเว็บ
- **REQ Ref:** REQ-4.4

#### TC-4.4-02 — Broadcast ไม่ล้มเมื่อมี client เชื่อมต่อ/ตัดการเชื่อมต่อพร้อมกันขณะ broadcast กำลังทำงาน
- **Precondition:** เปิด control-center หลายแท็บ/เบราว์เซอร์พร้อมกัน (อย่างน้อย 3 connection ไปยัง `WS /api/ws/control-center`)
- **Steps:** ขณะที่ driver กำลังส่ง event ต่อเนื่องถี่ๆ (severity เปลี่ยนบ่อย) ให้เปิด/ปิดแท็บ control-center อีกอันเพิ่มเข้ามาระหว่างนั้น (จำลอง connect/disconnect แทรกกลางระหว่าง broadcast loop กำลัง await ส่งข้อความ)
- **Expected Result:** ไม่มี error `RuntimeError: Set changed size during iteration` ฝั่ง backend; connection ที่เหลือทุกตัวยังได้รับ broadcast ครบถ้วนไม่มีตัวไหนหลุด/ล้มทั้งชุด (`ws_manager.py` iterate บน snapshot ของ connection set ไม่ใช่ set ตัวจริงระหว่าง broadcast)
- **REQ Ref:** REQ-4.2, REQ-4.4 (Concurrency/Reliability)

#### TC-4.4-03 — [Scale-readiness] Broadcast ข้าม backend process ผ่าน Redis pub/sub
- **Precondition:** รัน backend **2 process แยกกัน** (เช่น 2 terminal, คนละ port) โดยตั้ง `REDIS_URL` ชี้ไป Redis instance เดียวกันทั้งคู่ (`docker compose up redis` หรือ Redis local) — control-center เปิด 1 แท็บต่อไปยัง process A, driver-client login และส่ง event ไปยัง process B
- **Steps:** ทำให้ severity ของคนขับขึ้นเป็น `warn`/`critical` ผ่าน process B (ที่ driver-client ต่ออยู่) แล้วสังเกตว่า control-center ที่ต่อกับ process A เห็น event นั้นหรือไม่
- **Expected Result:** control-center เห็น event ทันทีแม้ event เกิดขึ้นและถูกบันทึกที่คนละ backend process กัน — ยืนยันว่า `ws_manager.py` publish/subscribe ผ่าน Redis สำเร็จข้าม process จริง (ทดสอบยืนยันแล้วด้วย 2-process จริง ไม่ใช่แค่ mock) — **หมายเหตุ:** Redis เป็น pub/sub backplane สำหรับ scale-readiness เท่านั้น ไม่ใช่ requirement ที่ต้องมีสำหรับการทำงานปกติแบบ single-worker (ถ้าไม่ตั้ง `REDIS_URL` ระบบ fallback เป็น local-only broadcast เหมือนเดิมทุกประการ ตาม TC-4.4-02)
- **REQ Ref:** REQ-4.2 (Scale-readiness — ไม่ผูก REQ-ID เดิมโดยตรง เป็น infra เสริมที่ไม่กระทบ backward compatibility)

---

### TC กลุ่ม 5: Data & Reporting

#### TC-5.1-01 — บันทึกเหตุการณ์ลง PostgreSQL ครบถ้วน
- **Steps:** ทำให้เกิด event (เช่น severity=warn) ระหว่างทริป → query ฐานข้อมูลตรง (`SELECT * FROM events ORDER BY created_at DESC LIMIT 1`)
- **Expected Result:** record ที่เจอมี `trip_id`, `severity`, `ear_value`, `mar_value`, `created_at` ตรงกับเหตุการณ์ที่เกิดจริง
- **REQ Ref:** REQ-5.1

#### TC-5.2-01 — สรุปสถิติรายคนขับแสดงถูกต้อง
- **Precondition:** สมชายมี 2 ทริป, ทริปแรกมี 3 event (2 watch, 1 warn), ทริปสองยังไม่มี event
- **Steps:** เปิดหน้า `/reports` → ดูแถวสรุปของสมชาย
- **Expected Result:** `trip_count = 2`, `event_count = 3`, `watch_count = 2`, `warn_count = 1`, `critical_count = 0` ตรงกับข้อมูลจริง
- **REQ Ref:** REQ-5.2

#### TC-5.2-02 — [Negative] คนขับที่ยังไม่เคยมีทริปเลยแสดงสถิติเป็น 0
- **Precondition:** มีคนขับใหม่ที่ยังไม่เคยเริ่มทริป
- **Steps:** เปิดหน้า `/reports`
- **Expected Result:** แถวของคนขับคนนี้แสดง `trip_count = 0, event_count = 0` (ไม่ error, ไม่ใช่ค่าว่าง/null ที่ทำให้ตารางพัง — ยืนยัน LEFT JOIN ทำงานถูกต้อง)
- **REQ Ref:** REQ-5.2 (Negative/Edge Case)

#### TC-5.2-03 — ดูสรุปรายวันย้อนหลัง 14 วันของคนขับรายบุคคล
- **Precondition:** login เป็น operator/admin; สมชายมี event กระจายในช่วง 14 วันที่ผ่านมา
- **Steps:** เปิดหน้า DriverDetail ของสมชาย (`control-center/src/app/drivers/[id]/page.tsx`) → ดูส่วน "สรุปรายวันย้อนหลัง 14 วัน"
- **Test Data:** `GET /api/reports/drivers/{driver_id}/history?days=14`
- **Expected Result:** `200` คืน `DriverHistory { driver_id, driver_name, days[] }` ครบ 14 วันไม่มีวันขาดหาย (เติม 0 ให้วันที่ไม่มีข้อมูล); การ์ดสรุปวันนี้เทียบเมื่อวานแสดง diff ▲/▼ ถูกต้อง; ตารางย้อนหลังเรียงใหม่→เก่า พร้อม highlight สีแดงในคอลัมน์ Critical เมื่อ > 0
- **REQ Ref:** REQ-5.2

#### TC-5.2-04 — [Negative] `days` นอกช่วงที่รองรับ (1-90)
- **Steps:** เรียก `GET /api/reports/drivers/{driver_id}/history?days=0` และ `?days=91`
- **Expected Result:** ทั้งสองกรณีตอบ `400`, `detail: "days ต้องอยู่ระหว่าง 1-90"`
- **REQ Ref:** REQ-5.2 (Negative/Edge Case)

#### TC-5.2-05 — [Negative] เรียกประวัติของคนขับที่ไม่มีอยู่จริง
- **Steps:** เรียก `GET /api/reports/drivers/{driver_id}/history` ด้วย `driver_id` ที่ไม่มีในระบบ
- **Expected Result:** `404`, `detail: "ไม่พบคนขับรายนี้"`
- **REQ Ref:** REQ-5.2 (Negative/Edge Case)

#### TC-5.3-01 — Filter ประวัติเหตุการณ์ตามเงื่อนไข
- **Precondition:** login เป็น operator หรือ admin (`GET /api/events` ปฏิเสธ role driver — ดู TC-7.4-04)
- **Steps:** ที่หน้า DriverDetail หรือ event list ตั้ง filter `severity=critical` + ช่วงวันที่เฉพาะ
- **Test Data:** `GET /api/events?driver_id={สมชาย_id}&severity=critical&date_from=2026-07-19&date_to=2026-07-19`
- **Expected Result:** ผลลัพธ์มีเฉพาะ event ที่ตรงเงื่อนไขทั้งหมด (severity=critical และอยู่ในช่วงวันที่ระบุ)
- **REQ Ref:** REQ-5.3

#### TC-5.3-02 — [Negative] Filter แล้วไม่มีผลลัพธ์
- **Steps:** ตั้ง filter ที่ไม่มีข้อมูลตรงเงื่อนไขแน่นอน (เช่น วันที่ในอนาคต)
- **Expected Result:** แสดง empty state ("ไม่พบเหตุการณ์ตามเงื่อนไข") ไม่ใช่ error หรือหน้าโหลดค้าง
- **REQ Ref:** REQ-5.3 (Negative/Edge Case)

#### TC-5.4-01 — Export CSV เหตุการณ์ทั้งหมด
- **Steps:** หน้า `/reports` กดปุ่ม export CSV
- **Expected Result:** `GET /api/reports/events.csv` ดาวน์โหลดไฟล์ `driveguard-events.csv` เปิดได้ถูกต้อง มีข้อมูลตรงกับที่ query ได้จาก `/api/events`
- **REQ Ref:** REQ-5.4

#### TC-5.4-02 — Export PDF สรุปสถิติรายคนขับ (รองรับภาษาไทย)
- **Steps:** หน้า `/reports` กดปุ่ม export PDF
- **Expected Result:** `GET /api/reports/drivers/summary.pdf` ดาวน์โหลดไฟล์ `driveguard-driver-summary.pdf`; เปิดไฟล์แล้วชื่อคนขับภาษาไทย (เช่น "สมชาย ใจดี") render ถูกต้อง ไม่เป็นกล่องสี่เหลี่ยม (□□□)
- **REQ Ref:** REQ-5.4

---

### TC กลุ่ม 6: Rule Model Management

#### TC-6.1-01 — Admin อัปโหลดโมเดล TFJS สำเร็จ
- **Precondition:** login เป็น admin, มีไฟล์ `valid-model.json` + `valid-weights.bin`
- **Steps:** เปิดหน้า `/rule-models` → กรอกชื่อโมเดล → เลือกไฟล์ทั้งสอง → กด **"อัปโหลด"**
- **Test Data:** name = "Drowsy Detector v1", ไฟล์ = `valid-model.json` + `valid-weights.bin`
- **Expected Result:** `POST /api/rule-models` ตอบ `201`; โมเดลปรากฏใน list ทันที (`is_active: false` เริ่มต้น)
- **REQ Ref:** REQ-6.1

#### TC-6.1-02 — [Negative] อัปโหลด model.json ขนาดเกิน 2MB
- **Test Data:** `oversized-model.json` (> 2MB)
- **Expected Result:** `400`, `detail: "ไฟล์ model.json มีขนาดใหญ่เกินกำหนด (2MB)"` — ปฏิเสธก่อน upload เสร็จสมบูรณ์
- **REQ Ref:** REQ-6.1 (Negative/Edge Case)

#### TC-6.1-03 — [Negative] อัปโหลด weights.bin ขนาดเกิน 50MB
- **Test Data:** `oversized-weights.bin` (> 50MB)
- **Expected Result:** `400`, `detail: "ไฟล์ weights มีขนาดใหญ่เกินกำหนด (50MB)"`
- **REQ Ref:** REQ-6.1 (Negative/Edge Case)

#### TC-6.2-01 — [Negative] model.json ไม่ใช่ไฟล์ JSON ที่ถูกต้อง (parse ไม่ผ่าน)
- **Test Data:** `invalid-not-json.json`
- **Expected Result:** `400`, `detail: "model.json ไม่ใช่ไฟล์ JSON ที่ถูกต้อง (parse ไม่สำเร็จ)"`
- **REQ Ref:** REQ-6.2

#### TC-6.2-02 — [Negative] model.json เป็น JSON ถูกต้องแต่ไม่มีฟิลด์ `modelTopology`
- **Test Data:** `invalid-missing-topology.json` (เช่น `{"foo": "bar"}`)
- **Expected Result:** `400`, `detail` ระบุว่าไม่มีฟิลด์ `modelTopology` — ยืนยันว่าระบบตรวจ**เนื้อหาไฟล์จริง** ไม่ใช่แค่ชื่อไฟล์ตามที่ negative case กำหนด
- **REQ Ref:** REQ-6.2 (Negative/Edge Case — สำคัญ: ต้องพิสูจน์ว่าไม่ได้เช็คแค่ชื่อไฟล์)

#### TC-6.2-03 — [Negative] model.json ไม่มี/มี `weightsManifest` ผิดรูปแบบ
- **Test Data:** `invalid-missing-weights-manifest.json`
- **Expected Result:** `400`, `detail` ระบุว่าไม่มีฟิลด์ `weightsManifest` ที่ถูกต้อง
- **REQ Ref:** REQ-6.2

#### TC-6.2-04 — [Negative] weights.bin ว่างเปล่า (0 byte)
- **Test Data:** `empty-weights.bin`
- **Expected Result:** `400`, `detail: "ไฟล์ weights ว่างเปล่า"`
- **REQ Ref:** REQ-6.2

#### TC-6.3-01 — เปิดใช้งาน (activate) rule model
- **Precondition:** มีโมเดล A และ B ในระบบ ทั้งคู่ `is_active: false`
- **Steps:** กดปุ่ม **"เปิดใช้งาน"** ที่โมเดล A
- **Expected Result:** `POST /api/rule-models/{A_id}/activate` ตอบ `200`, `is_active: true`; `GET /api/rule-models/active/model.json` ตอบไฟล์ของโมเดล A ได้
- **REQ Ref:** REQ-6.3

#### TC-6.3-02 — เปิดใช้งานโมเดลใหม่ต้องปิดตัวเก่าอัตโนมัติ
- **Precondition:** โมเดล A active อยู่ (จาก TC-6.3-01)
- **Steps:** กดปุ่ม **"เปิดใช้งาน"** ที่โมเดล B
- **Expected Result:** โมเดล B กลายเป็น `is_active: true`, โมเดล A เปลี่ยนเป็น `is_active: false` โดยอัตโนมัติ (มีได้แค่ 1 ตัว active พร้อมกันเสมอ) — UI แสดงปุ่มโมเดล A เปลี่ยนกลับเป็น "เปิดใช้งาน"
- **REQ Ref:** REQ-6.3

#### TC-6.3-03 — ปิดใช้งานโมเดลที่ driver-client กำลังใช้อยู่ไม่ทำให้ error
- **Precondition:** driver-client อยู่ในทริป active และกำลังใช้ rule model B (active) รัน inference อยู่
- **Steps:** admin กด **"ปิดใช้งาน"** ที่โมเดล B ระหว่างที่ทริปยังดำเนินอยู่
- **Expected Result:** driver-client ไม่ crash/error ทันที — ทริปดำเนินต่อโดย fallback เหลือ EAR/MAR (โมเดลที่ยังโหลดค้างใน memory อาจยังทำงานต่อจนจบ session หรือ predict ครั้งถัดไปล้มเหลวแบบเงียบ ไม่กระทบ core detection)
- **REQ Ref:** REQ-6.3 (Negative/Edge Case)

---

### TC กลุ่ม 7: Non-Functional

#### TC-7.1-01 — วัด latency critical event ≤ 2 วินาที (ทดสอบซ้ำ 10 ครั้ง)
- **Steps:** ทำ TC-3.2-01 ซ้ำ 10 รอบ บันทึกเวลาทุกครั้ง
- **Expected Result:** ทุกรอบ latency ≤ 2 วินาที ค่าเฉลี่ยบันทึกไว้เป็นตัวเลข benchmark อย่างเป็นทางการ (ไม่ใช่แค่ 1 รอบเหมือนที่บันทึกไว้ใน requirement.md ปัจจุบัน — ~1063ms จากการทดสอบครั้งแรกเท่านั้น)
- **REQ Ref:** REQ-7.1

#### TC-7.2-01 — Password ต้อง hash ไม่ใช่ plaintext
- **Steps:** สร้างคนขับใหม่ด้วย password ที่รู้ค่า → query ตรงจาก DB `SELECT password_hash FROM users WHERE email = ...`
- **Test Data:** password = `driver123`
- **Expected Result:** ค่าที่เก็บใน `password_hash` เป็น bcrypt hash (ขึ้นต้นด้วย `$2b$`) ไม่ใช่ `driver123` เปล่าๆ
- **REQ Ref:** REQ-7.2

#### TC-7.2-02 — [Negative] Hash ที่คล้ายกันมากต้องไม่ผ่าน (ไม่ใช่ substring match)
- **Steps:** สมัคร password = `driver123`, พยายาม login ด้วย `driver1234` หรือ `driver12`
- **Expected Result:** `401` ทั้งคู่ (bcrypt เทียบ hash แบบเต็ม ไม่ใช่ prefix/substring)
- **REQ Ref:** REQ-7.2

#### TC-7.3-01 — Face embedding เก็บเป็น vector ไม่เก็บภาพดิบ
- **Steps:** query schema จริง `\d face_embeddings` หรือ `information_schema.columns` ของตาราง `face_embeddings`
- **Expected Result:** ไม่มีคอลัมน์ชนิด `bytea`/`blob` ที่เก็บภาพ; คอลัมน์ `embedding` เป็น `vector(128)` เท่านั้น
- **REQ Ref:** REQ-7.3

#### TC-7.4-01 — เรียก endpoint โดยไม่มี token ต้องถูกปฏิเสธ
- **Steps:** เรียก `GET /api/drivers` โดยไม่แนบ `Authorization` header
- **Expected Result:** `401`, `detail: "ต้องเข้าสู่ระบบก่อน"`
- **REQ Ref:** REQ-7.4

#### TC-7.4-02 — [Negative] Token ที่หมดอายุแล้วต้องถูกปฏิเสธ
- **Precondition:** มี JWT ที่หมดอายุแล้ว (`JWT_EXPIRE_MINUTES` ผ่านไปแล้ว หรือแก้ system clock เพื่อทดสอบ)
- **Steps:** เรียก endpoint ใดๆ ที่ต้อง auth ด้วย token หมดอายุ
- **Expected Result:** `401`, `detail: "token ไม่ถูกต้องหรือหมดอายุ"` (ไม่ใช่แค่เช็คว่ามี token ส่งมาหรือไม่ ต้องตรวจสอบวันหมดอายุจริง)
- **REQ Ref:** REQ-7.4

#### TC-7.4-03 — [Security] Non-admin เรียก endpoint ที่ต้องการสิทธิ์ admin
- **Precondition:** login เป็น operator (ไม่ใช่ admin)
- **Steps:** เรียก `POST /api/drivers` (admin only) ด้วย token operator
- **Expected Result:** `403`, `detail: "ต้องมีสิทธิ์ admin"`
- **REQ Ref:** REQ-7.4 (ต่อยอดจาก Auth/Authorization)

#### TC-7.4-04 — [Security/IDOR] คนขับพยายามบันทึก event ปลอมลงทริปของคนขับคนอื่น
- **Precondition:** login เป็นคนขับ "สมชาย" (JWT มี `driver_id` ของสมชาย), มีทริป active ของ "สมหญิง" อยู่ (คนละคน)
- **Steps:** เรียก `POST /api/events` ตรงๆ ด้วย token ของสมชาย แต่ใส่ `trip_id` เป็นทริปของสมหญิง (เช่นผ่าน curl/Postman)
- **Test Data:** `trip_id` = ทริปของสมหญิง, `severity` = "critical", JWT = ของสมชาย
- **Expected Result:** `403`, `detail: "ไม่มีสิทธิ์บันทึกเหตุการณ์ลงทริปของคนขับรายอื่น"` — ต้องไม่มี record ถูกสร้างใน `events` (กัน driver คนหนึ่งปลอม critical event ใส่ทริปคนอื่นเพื่อก่อกวน/บิดเบือนรายงาน)
- **REQ Ref:** REQ-7.4 (Security — IDOR)

#### TC-7.4-05 — [Security] Driver พยายามอ่านประวัติเหตุการณ์ของคนขับคนอื่นผ่าน `GET /api/events`
- **Precondition:** login เป็นคนขับ "สมชาย"
- **Steps:** เรียก `GET /api/events?driver_id={สมหญิง_id}` ด้วย token ของสมชาย
- **Expected Result:** `403`, `detail: "ต้องมีสิทธิ์ admin หรือ operator"` — เฉพาะ operator/admin เท่านั้นที่ query เหตุการณ์ข้าม driver ได้ (แก้ไขจากเดิมที่ทุก role ที่ login แล้วเรียกได้)
- **REQ Ref:** REQ-7.4 (Security — Broken Access Control)

#### TC-7.4-06 — [Security] Deploy production ด้วย JWT secret เริ่มต้น (fail closed)
- **Precondition:** ตั้ง `ENVIRONMENT=production` ใน `.env` แต่ **ไม่ได้เปลี่ยน** `JWT_SECRET` จากค่า default (`dev-only-secret-change-me-in-production`)
- **Steps:** สตาร์ท backend (`uvicorn app.main:app`)
- **Expected Result:** backend **ไม่ start** — raise `RuntimeError` พร้อมข้อความอธิบายว่าต้องตั้ง `JWT_SECRET` เป็นค่าลับจริงก่อน deploy (กันเผลอ deploy production ด้วย secret ที่ commit อยู่ใน repo ซึ่งใครก็ปลอม JWT admin ได้)
- **REQ Ref:** REQ-7.4 (Security — fail-closed configuration check)

#### TC-7.4-07 — [Security] Driver พยายามเรียกดูรายงาน/export ผ่าน `/api/reports/*`
- **Precondition:** login เป็นคนขับ "สมชาย"
- **Steps:** เรียก `GET /api/reports/drivers/summary`, `GET /api/reports/drivers/summary.pdf`, และ `GET /api/reports/events.csv` ด้วย token ของสมชาย ทั้ง 3 endpoint
- **Expected Result:** ทั้ง 3 endpoint ตอบ `403` เหมือนกัน — เฉพาะ operator/admin เท่านั้นที่เข้าถึงรายงานสรุป/export ได้ (แก้ไขจากเดิมที่ใช้ `require_auth` เฉยๆ ทำให้ driver เรียกได้)
- **REQ Ref:** REQ-7.4 (Security — Broken Access Control)

---

## 6. Traceability Matrix (REQ → Test Case)

| REQ ID | Test Case ที่ครอบคลุม |
|---|---|
| REQ-1.1 | TC-1.1-01, TC-1.1-02, TC-1.1-03, TC-1.1-04, TC-1.1-05 |
| REQ-1.2 | TC-1.2-01, TC-1.1-04 |
| REQ-1.3 | TC-1.3-01, TC-1.3-02, TC-1.3-03, TC-1.3-04 |
| REQ-1.4 | TC-1.3-01, TC-1.4-01, TC-1.4-02 |
| REQ-1.5 | TC-1.5-01, TC-1.5-02, TC-1.5-03 |
| REQ-2.1 | TC-2.1-01, TC-2.1-02 |
| REQ-2.2 | TC-2.2-01, TC-2.2-02 |
| REQ-2.3 | TC-2.3-01, TC-2.3-02 |
| REQ-2.4 | TC-2.4-01, TC-2.4-02 |
| REQ-2.5 | TC-2.5-01, TC-2.5-02 |
| REQ-2.6 | TC-2.6-01, TC-2.6-02 |
| REQ-2.7 | TC-2.7-01, TC-2.7-02 |
| REQ-3.1 | TC-3.1-01, TC-3.1-02 |
| REQ-3.2 | TC-3.2-01 |
| REQ-3.3 | TC-3.3-01, TC-3.3-02 |
| REQ-3.4 | TC-3.4-01, TC-3.4-02 |
| REQ-4.1 | TC-4.1-01, TC-4.1-02 |
| REQ-4.2 | TC-4.2-01, TC-4.2-02 |
| REQ-4.3 | TC-4.3-01, TC-4.3-02 |
| REQ-4.4 | TC-4.4-01, TC-4.4-02 |
| REQ-5.1 | TC-5.1-01 |
| REQ-5.2 | TC-5.2-01, TC-5.2-02, TC-5.2-03, TC-5.2-04, TC-5.2-05 |
| REQ-5.3 | TC-5.3-01, TC-5.3-02 |
| REQ-5.4 | TC-5.4-01, TC-5.4-02 |
| REQ-6.1 | TC-6.1-01, TC-6.1-02, TC-6.1-03 |
| REQ-6.2 | TC-6.2-01, TC-6.2-02, TC-6.2-03, TC-6.2-04 |
| REQ-6.3 | TC-6.3-01, TC-6.3-02, TC-6.3-03 |
| REQ-7.1 | TC-3.2-01, TC-7.1-01 |
| REQ-7.2 | TC-7.2-01, TC-7.2-02 |
| REQ-7.3 | TC-1.1-04, TC-7.3-01 |
| REQ-7.4 | TC-7.4-01, TC-7.4-02, TC-7.4-03, TC-7.4-04, TC-7.4-05, TC-7.4-06, TC-7.4-07 |
| REQ-7.5 | *(✅ — มี `docker-compose.yml` (pgvector pg18 + named volume); ทดสอบจริง: `docker compose up` รัน migration ครบ, insert data, `down`/`up` ข้อมูลยังอยู่ ตาม deployment.md § 7)* |

**หมายเหตุ:** REQ-2.4 (head pose) และ REQ-2.7 (liveness check) implement ครบแล้ว (ดู [requirement.md § สถานะการพัฒนาจริงเทียบรายข้อ](./requirement.md#สถานะการพัฒนาจริงเทียบรายข้อ)) — ทุก REQ-ID ใน requirement.md มี test case ครอบคลุมแล้วอย่างน้อย 1 กรณี ไม่มีข้อใดขาด test case อีกต่อไป

**สรุปว่า test case ไหนมี automated test คู่ขนานแล้ว (94 automated tests รวม — ดู § 2.1-2.3):** ส่วนใหญ่ของ TC กลุ่ม 1 (auth/authz), 5 (reporting), 6 (rule model), 7 (security/non-functional) มี pytest คู่ขนานใน `backend/tests/` แล้ว (โดยเฉพาะ TC-7.4-xx ทั้งหมดตรงกับ `test_authz.py`) — TC กลุ่ม 2/3 บางส่วน (threshold ของ EAR/MAR/head-pose, escalation logic, event queue) มี Vitest คู่ขนานใน `driver-client/src/lib/*.test.ts` — TC ที่เกี่ยวกับ login/dashboard/drivers-management/reports export มี Playwright E2E คู่ขนาน — TC ที่เกี่ยวกับกล้องจริง (enroll/verify ใบหน้า, liveness, drowsiness detection แบบ end-to-end ในเบราว์เซอร์) **ยังคงเป็น manual-only ตามขอบเขตที่ตกลงไว้** (ดู § 1) ไม่มีแผนจะ automate ในอนาคตอันใกล้เพราะข้อจำกัดของการจำลองกล้องจริง
