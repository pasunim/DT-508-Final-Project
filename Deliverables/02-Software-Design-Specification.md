# Software Design Specification (SDS) + Requirement Traceability Matrix - DriveGuard

**เวอร์ชัน:** 1.0
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [SRS.md](../_Documents/SRS.md), [requirement.md](../_Documents/requirement.md), [06-Database-Design.md](./06-Database-Design.md), [README.md](../README.md)

### ประวัติการแก้ไข (Revision History)

| เวอร์ชัน | วันที่ | รายละเอียดการเปลี่ยนแปลง |
|---|---|---|
| 1.0 | 19 ก.ค. 2569 | ฉบับแรก สร้างจากการอ่านโค้ดจริงใน `backend/`, `driver-client/`, `control-center/` เทียบกับ [requirement.md](../_Documents/requirement.md) v2.7 และ [SRS.md](../_Documents/SRS.md) v2.1 |

---

## สารบัญ

1. [ภาพรวมและวัตถุประสงค์](#1-ภาพรวมและวัตถุประสงค์)
2. [การแบ่งโมดูล (Module Decomposition)](#2-การแบ่งโมดูล-module-decomposition)
3. [การตัดสินใจด้านออกแบบ (Design Decisions & Rationale)](#3-การตัดสินใจด้านออกแบบ-design-decisions--rationale)
4. [Requirement Traceability Matrix](#4-requirement-traceability-matrix)
5. [บทสรุปและเอกสารที่เกี่ยวข้อง](#5-บทสรุปและเอกสารที่เกี่ยวข้อง)

---

## 1. ภาพรวมและวัตถุประสงค์

เอกสารนี้อธิบาย **การออกแบบซอฟต์แวร์ (Software Design)** ของระบบ DriveGuard ในระดับที่เชื่อมโยงจาก requirement แต่ละข้อไปยังโมดูล/ไฟล์/endpoint ที่ implement จริง เพื่อให้ผู้ตรวจสอบสามารถ trace ย้อนกลับได้ว่า requirement ข้อใดถูกตอบสนองด้วยส่วนใดของโค้ด และทดสอบด้วย test case ใด

วัตถุประสงค์หลัก 3 ข้อ:

1. **แตกระบบเป็นโมดูล** ตามความรับผิดชอบ (responsibility) แยกตาม 3 ส่วนของ monorepo คือ `backend/` (FastAPI), `driver-client/` (Next.js ฝั่งคนขับ), `control-center/` (Next.js ฝั่งศูนย์ควบคุม) — ดูโครงสร้างเต็มใน [README.md § โครงสร้าง Repository](../README.md#โครงสร้าง-repository)
2. **บันทึกเหตุผลของการตัดสินใจออกแบบ** ที่ทำให้ implementation จริงต่างจากแผนตั้งต้นใน [SRS.md](../_Documents/SRS.md)/[requirement.md](../_Documents/requirement.md) — อ้างอิงจาก [README.md § ความแตกต่างจากแผนเดิม](../README.md#ความแตกต่างจากแผนเดิม)
3. **สร้าง Requirement Traceability Matrix (RTM)** ฉบับสมบูรณ์ ครอบคลุมทุกข้อตั้งแต่ REQ-1.1 ถึง REQ-7.5 (34 ข้อ) เชื่อมโยง REQ-ID → โมดูลออกแบบ → ไฟล์ที่ implement จริง → API endpoint (ถ้ามี) → สถานะ → test case ใน [test-plan.md](../_Documents/test-plan.md)

เอกสารนี้ไม่ทำซ้ำเนื้อหาของเอกสารอื่น: โครงสร้างตาราง/schema ของฐานข้อมูลอยู่ใน [06-Database-Design.md](./06-Database-Design.md) ทั้งหมด และ diagram สถาปัตยกรรม/component เต็มรูปแบบอยู่ใน deliverable ลำดับที่ 3 (System Architecture) เอกสารนี้เน้นเฉพาะ "การแตกโมดูล" และ "การ trace requirement → code" เท่านั้น

**หลักการอ่านสถานะ:** สัญลักษณ์ ✅ = ทำแล้วครบตาม acceptance criteria, ⚠️ = ทำบางส่วนหรือ implement ต่างจากที่ระบุไว้เดิม (มีเหตุผลกำกับ), ❌ = ยังไม่ได้ทำ ตัวเลขและสถานะทั้งหมดในเอกสารนี้คัดลอกตรงจาก [requirement.md § สถานะการพัฒนาจริงเทียบรายข้อ](../_Documents/requirement.md#สถานะการพัฒนาจริงเทียบรายข้อ) (อัปเดตล่าสุด 19 ก.ค. 2569) ไม่มีการตีความหรือปรับสถานะเพิ่มเติมในเอกสารนี้

---

## 2. การแบ่งโมดูล (Module Decomposition)

ระบบแบ่งเป็น 3 แอปพลิเคชันอิสระที่สื่อสารกันผ่าน REST + WebSocket (JWT) ภายในแต่ละแอปแบ่งเป็นโมดูลย่อยตามความรับผิดชอบดังตาราง

### 2.1 Backend (FastAPI) — `backend/app/`

| โมดูล | ความรับผิดชอบ | ไฟล์หลัก | REQ-ID ที่ตอบสนอง |
|---|---|---|---|
| **Auth** | ออก/ตรวจสอบ JWT, login, hashing รหัสผ่าน | `services/auth_service.py`, `api/auth.py`, `core/security.py` | REQ-1.4, REQ-7.2, REQ-7.4 |
| **Driver Management** | CRUD ข้อมูลคนขับ, ผูกบัญชี login ย้อนหลัง, reset password | `services/driver_service.py`, `api/drivers.py` | REQ-1.1, REQ-1.4 |
| **Face Embedding** | Enroll/verify/delete face embedding (128 มิติ), บังคับ consent ก่อนบันทึก | `services/face_embedding_service.py`, `schemas/face_embedding.py`, `api/drivers.py` (route enroll/verify/delete) | REQ-1.1, REQ-1.2, REQ-1.3, REQ-1.5, REQ-7.3 |
| **Trip Management** | เริ่ม/จบทริป ผูกกับ `driver_id` จาก JWT | `services/trip_service.py`, `api/trips.py` | REQ-1.3, REQ-4.3 |
| **Event Logging & Broadcast** | บันทึกเหตุการณ์ความง่วงลง PostgreSQL, ตรวจสอบ ownership (IDOR guard), broadcast ผ่าน WebSocket, query/filter | `services/event_service.py`, `api/events.py` | REQ-3.2, REQ-3.4 (ฝั่งบันทึก), REQ-5.1, REQ-5.3, REQ-7.4 |
| **Operator Messaging** | ส่งข้อความ/ระดับความสำคัญจาก operator ถึงคนขับที่ระบุผ่าน WebSocket | `api/drivers.py` (route `/message`), `core/ws_manager.py` (`DriverConnectionManager`) | REQ-3.3 |
| **WebSocket Connection Management** | จัดการ connection ของ control-center (broadcast แบบ 1-ต่อ-หลาย) และ driver (per-driver, multi-tab) | `core/ws_manager.py` | REQ-3.2, REQ-3.3, REQ-4.2, REQ-4.4 |
| **Reporting** | สรุปสถิติรายคนขับ, export CSV/PDF (bundle ฟอนต์ไทย) | `services/report_service.py`, `api/reports.py`, `assets/fonts/NotoSansThai-Regular.ttf` | REQ-5.2, REQ-5.4 |
| **Rule Model Management** | อัปโหลด/validate/activate/deactivate/serve โมเดล TFJS (เก็บเป็น blob ใน DB) | `services/rule_model_service.py`, `api/rule_models.py` | REQ-2.5, REQ-6.1, REQ-6.2, REQ-6.3 |
| **Core/Infrastructure** | Config + fail-closed startup check, DB session, dependency injection (auth guard) | `core/config.py`, `core/db.py`, `core/deps.py` | REQ-7.4, REQ-7.5 |

### 2.2 Driver Client (Next.js) — `driver-client/src/`

| โมดูล | ความรับผิดชอบ | ไฟล์หลัก | REQ-ID ที่ตอบสนอง |
|---|---|---|---|
| **API Client** | เรียก REST endpoint ของ backend พร้อมแนบ JWT | `lib/api.ts` | REQ-1.4, REQ-3.2 |
| **Face Verification** | สกัด face descriptor 128 มิติในเบราว์เซอร์ด้วย face-api.js แล้วส่งยืนยันก่อนเริ่มทริป | `lib/useFaceRecognition.ts`, `components/FaceVerifyScreen.tsx`, `public/face-models/` | REQ-1.3 |
| **Face/Landmark Detection** | จับจุด landmark บนใบหน้าทุกเฟรมด้วย MediaPipe FaceLandmarker (WASM) | `lib/useFaceLandmarker.ts` | REQ-2.1 |
| **Drowsiness Classification** | คำนวณ EAR/MAR, state machine จำแนก severity, auto-escalate เมื่อไม่ตอบสนอง | `lib/drowsiness.ts` | REQ-2.1, REQ-2.2, REQ-2.3, REQ-2.6, REQ-3.4 |
| **EAR Calibration** | วัด baseline EAR เฉพาะบุคคลก่อนเริ่มตรวจจับจริง (นอกขอบเขต requirement เดิม) | `lib/useCalibration.ts` | เสริม REQ-2.2 (ไม่มี REQ-ID ตรง) |
| **Rule Model Inference** | โหลดโมเดล TFJS ที่ active ผ่าน custom IOHandler ที่แนบ JWT ได้ รัน inference คู่กับ EAR/MAR | `lib/useRuleModel.ts` | REQ-2.5 |
| **Alerting** | เล่นเสียงเตือน (beep) เมื่อ severity ≥ warn | `lib/beep.ts` | REQ-3.1 |
| **Driver Messaging (inbound)** | Subscribe WebSocket รับข้อความจาก operator | `lib/useDriverMessageSocket.ts` | REQ-3.3 |
| **Driver Screen (UI)** | ประกอบทุกโมดูลข้างต้นเป็นหน้าจอเดียว: login → face verify → start trip → live detection → end trip | `components/DriverScreen.tsx` | REQ-1.3, REQ-1.4, REQ-2.1–2.6, REQ-3.1–3.4 |

### 2.3 Control Center (Next.js) — `control-center/src/`

| โมดูล | ความรับผิดชอบ | ไฟล์หลัก | REQ-ID ที่ตอบสนอง |
|---|---|---|---|
| **API Client** | เรียก REST endpoint ของ backend พร้อมแนบ JWT | `lib/api.ts` | REQ-1.4 |
| **Auth Guard** | ป้องกันการเข้าถึงหน้าที่ต้อง login/role ก่อนแสดงผล | `lib/useAuthGuard.ts` | REQ-1.4, REQ-7.4 |
| **Real-time Dashboard Socket** | Subscribe `WS /api/ws/control-center`, auto-reconnect แบบ exponential backoff | `lib/useControlCenterSocket.ts` | REQ-4.2, REQ-4.4 |
| **Severity Mapping** | แปลงค่า severity เป็นสี/label สำหรับแสดงผล | `lib/severity.ts` | REQ-4.1 |
| **Driver Grid** | แสดง grid สถานะคนขับทุกคนที่ active พร้อมสีตามความเสี่ยง | `components/DriverGrid.tsx` | REQ-4.1, REQ-4.2 |
| **Driver Detail** | ประวัติเหตุการณ์ + ข้อมูลทริปปัจจุบันของคนขับรายบุคคล + pagination | `components/DriverDetail.tsx` | REQ-4.3, REQ-5.3 |
| **Driver Manager (CRUD)** | Admin เพิ่ม/ลบคนขับ, จัดการ consent | `components/DriverManager.tsx` | REQ-1.1, REQ-1.2, REQ-1.5 |
| **Face Capture (enrollment)** | ถ่ายภาพ/สกัด descriptor 128 มิติในเบราว์เซอร์เพื่อลงทะเบียนใบหน้า | `components/FaceCapture.tsx`, `lib/useFaceRecognition.ts`, `public/face-models/` | REQ-1.1, REQ-1.2, REQ-7.3 |
| **Reports View** | แสดงสรุปสถิติ + ปุ่ม export CSV/PDF | `components/ReportsView.tsx` | REQ-5.2, REQ-5.3, REQ-5.4 |
| **Rule Model Manager** | อัปโหลด/activate/deactivate rule model ผ่าน UI | `components/RuleModelManager.tsx`, `app/rule-models/` | REQ-6.1, REQ-6.2, REQ-6.3 |
| **Login** | ฟอร์ม login สำหรับ admin/operator | `components/LoginForm.tsx` | REQ-1.4 |

> รายชื่อไฟล์ครบทั้งหมดในแต่ละไดเรกทอรี (รวมไฟล์ theme/UX ที่ไม่มี REQ-ID เกี่ยวข้อง เช่น `ThemeProvider.tsx`, `ThemeToggle.tsx`) อยู่ใน [README.md § โครงสร้าง Repository](../README.md#โครงสร้าง-repository) — ตารางข้างต้นแสดงเฉพาะโมดูลที่ตอบสนอง requirement โดยตรง

---

## 3. การตัดสินใจด้านออกแบบ (Design Decisions & Rationale)

หัวข้อนี้สรุปการตัดสินใจออกแบบที่สำคัญซึ่งทำให้ implementation จริงต่างจากแผนตั้งต้นใน [SRS.md](../_Documents/SRS.md) พร้อมเหตุผลประกอบ อ้างอิงจาก [README.md § ความแตกต่างจากแผนเดิม](../README.md#ความแตกต่างจากแผนเดิม) เป็นแหล่งความจริงหลัก

### 3.1 face-api.js (128 มิติ) แทน DeepFace (512 มิติ)

**แผนเดิม:** ยืนยันตัวตนด้วยใบหน้าโดยใช้ DeepFace ประมวลผลฝั่ง backend เทียบแบบ pgvector nearest-neighbor ค้นหาทั้งฐานข้อมูล

**สิ่งที่ทำจริง:** ใช้ `face-api.js` (TinyFaceDetector + FaceLandmark68 + FaceRecognitionNet) รันฝั่ง **browser** ทั้งตอนลงทะเบียน (`control-center/FaceCapture.tsx`) และยืนยันตัวตน (`driver-client/FaceVerifyScreen.tsx`) สกัดเป็น descriptor 128 มิติ ส่งเฉพาะ vector ไปให้ backend เทียบด้วย euclidean distance กับ embedding **ของคนขับคนเดียว** (`face_embedding_service.py::verify_face()`, threshold = 0.6) ไม่ใช่ nearest-neighbor ค้นทั้งตาราง เพราะ backend รู้ `driver_id` จาก JWT อยู่แล้วก่อนเรียก verify

**เหตุผล:**
- ลดภาระประมวลผลฝั่ง backend/server (ไม่ต้องรัน deep learning model หนักบน server ที่มี resource จำกัดบน Render free tier)
- self-host weight files (~7MB) ที่ `public/face-models/` ทั้งสองแอป ทำให้ใช้งาน offline/ไม่พึ่ง CDN ภายนอกได้ เหมือนแนวทางเดียวกับ MediaPipe FaceLandmarker
- เนื่องจากรู้ `driver_id` จาก JWT อยู่แล้ว (คนขับ login ด้วยบัญชีตัวเองก่อน) การยืนยันใบหน้าจึงเป็น **2FA ชั้นที่สอง** ต่อจาก login ไม่ใช่กลไกระบุตัวตนหลักแบบเดิม ทำให้ไม่จำเป็นต้องค้นหาแบบ nearest-neighbor ทั้งฐานข้อมูล — เทียบกับ embedding เดียวของ driver คนนั้นพอ ลด false-match risk ด้วย

**ผลกระทบต่อ database-design:** ตาราง `face_embeddings` เก็บ `embedding VECTOR(128)` (ไม่ใช่ 512) ดู migration `d402fc3f74a5_face_embedding_dim_512_to_128_for_face_.py` และรายละเอียดเต็มใน [06-Database-Design.md](./06-Database-Design.md)

### 3.2 REST + WebSocket แบบ hybrid แทน WebSocket ล้วน

**แผนเดิม:** ส่ง event ผ่าน `WS /ws/detection/{trip_id}` โดยตรงจาก driver-client ไป backend

**สิ่งที่ทำจริง:** driver-client ยังคงส่ง event ผ่าน **REST** (`POST /api/events`) เหมือนเดิม endpoint `WS /ws/detection/{trip_id}` ไม่เคยถูกสร้างขึ้นจริง แต่เมื่อ backend บันทึก event ลง DB สำเร็จ จะ **broadcast ต่อทันทีผ่าน WebSocket** (`WS /api/ws/control-center`) ไปยัง client ของศูนย์ควบคุมทุกตัวที่ subscribe อยู่ ส่วนการส่งข้อความกลับจาก operator ถึงคนขับใช้ WebSocket อีกช่องหนึ่งแยกต่างหาก (`WS /api/ws/driver`)

**เหตุผล:**
- REST endpoint (`POST /api/events`) ง่ายต่อการ validate, log, และ retry กว่าการรับ event ผ่าน WebSocket โดยตรง — และยังคงความเรียบง่ายของ client (ไม่ต้องจัดการ WebSocket state สำหรับการส่ง event ทางเดียว)
- WebSocket ใช้เฉพาะทิศทางที่จำเป็นต้อง push แบบ real-time จริง ๆ คือ backend → control-center (event ใหม่) และ backend → driver (ข้อความจาก operator) ซึ่งเป็นทิศทางที่ REST polling ทำไม่ได้อย่างมีประสิทธิภาพ
- วัด latency จริงจาก driver ส่ง event (REST) ถึง control-center ได้รับ (WS) เฉลี่ย ~1063ms ผ่านเกณฑ์ REQ-7.1 (≤ 2 วินาที) แม้จะผ่าน REST ก่อนหนึ่งชั้น — ดังนั้น hybrid model นี้ไม่กระทบ latency requirement อย่างมีนัยสำคัญ
- แยก `ControlCenterManager` (broadcast แบบ 1-ต่อ-หลาย) และ `DriverConnectionManager` (per-driver, รองรับ multi-tab/device) เป็นคนละ manager ใน `core/ws_manager.py` เพื่อไม่ให้ logic ของสอง channel ปนกัน

**⚠️ ข้อจำกัดที่ต้องระบุอย่างตรงไปตรงมา:** ตัวเลข latency ~1063ms วัดจากการทดสอบเพียง **1 รอบ** เท่านั้น (ตาม [requirement.md](../_Documents/requirement.md) บรรทัดสถานะ REQ-7.1) ยังไม่ได้ทำ benchmark ซ้ำหลายรอบภายใต้เครือข่ายจริงหรือภายใต้ load — ดูรายละเอียดที่ [หัวข้อ 4 REQ-7.1](#4-requirement-traceability-matrix)

### 3.3 Rule Model เก็บเป็น blob ใน PostgreSQL แทน filesystem

**แผนเดิม:** เก็บไฟล์โมเดล TFJS ที่อัปโหลด (`model.json`, `weights.bin`) เป็นไฟล์บน filesystem ผูกกับ `file_path` ในฐานข้อมูล

**สิ่งที่ทำจริง:** เก็บเนื้อหาไฟล์เป็น blob ตรงในตาราง `rule_models` — คอลัมน์ `model_json` (Text) และ `weights_bin` (LargeBinary) ผ่าน `rule_model_service.py` โดยตรง ไม่มี `file_path`/filesystem storage เลย

**เหตุผล:**
- Backend deploy บน **Render free tier ซึ่งเป็น ephemeral disk** — ไฟล์ที่เขียนลง filesystem จะหายไปทุกครั้งที่ container redeploy หรือ restart การเก็บเป็น blob ใน PostgreSQL (ซึ่ง persist ผ่าน Neon) จึงเป็นทางเลือกเดียวที่รับประกันว่าโมเดลจะไม่หายหลัง deploy ใหม่
- `_validate_model_json()` / `_validate_weights()` ตรวจสอบเนื้อหาไฟล์จริง (parse JSON ได้จริง + มีฟิลด์ `modelTopology`/`weightsManifest`) ไม่ใช่แค่ตรวจชื่อไฟล์ ทำให้ blob ที่บันทึกลง DB รับประกันได้ว่าเป็นโมเดลที่ใช้งานได้จริง (ตอบสนอง REQ-6.2 negative case ที่ระบุว่าไฟล์ชื่อถูกต้องแต่เนื้อหาเสียก็ต้องถูกปฏิเสธ)
- ผลข้างเคียงคือต้องเขียน **custom TFJS IOHandler** (`driver-client/src/lib/useRuleModel.ts`) แทนการเรียก `tf.loadLayersModel(url)` ตรง ๆ เพราะ endpoint ที่ serve โมเดล (`GET /api/rule-models/active/model.json`, `.../weights.bin`) ต้องแนบ JWT header ซึ่ง TFJS ไม่รองรับการแนบ custom header ผ่าน string URL แบบปกติ — เป็นต้นทุนทางวิศวกรรมที่ยอมรับได้เพื่อแลกกับความปลอดภัยของ endpoint

### 3.4 เสียง beep (Web Audio API) แทน Web Speech API

**แผนเดิม:** เล่นเสียงพูดเตือนด้วย Web Speech API เมื่อ severity ≥ warn

**สิ่งที่ทำจริง:** เล่นเสียง beep ผ่าน Web Audio API (`AudioContext` + `OscillatorNode`) ใน `driver-client/src/lib/beep.ts`

**เหตุผล:** เป็นการตัดสินใจเปลี่ยนแผนโดยตั้งใจ (ผู้ใช้ขอเปลี่ยนเองระหว่างพัฒนา) ไม่ใช่งานที่ยังค้างอยู่ — บันทึกไว้ใน [requirement.md](../_Documents/requirement.md) ว่า REQ-3.1 เป็น ⚠️ ตามนิยามเดิมเท่านั้น แต่ในทางปฏิบัติทำงานครบตาม acceptance criteria (ได้ยินเสียงเตือนจริงเมื่อ severity ≥ warn) เพียงแต่เป็นเสียง beep ไม่ใช่เสียงพูด รายละเอียดเพิ่มเติมดูที่ [หัวข้อ 4 REQ-3.1](#4-requirement-traceability-matrix)

### 3.5 Face recognition เป็น 2FA เสริม ไม่ใช่กลไกยืนยันตัวตนหลัก

ต่อเนื่องจาก 3.1: สถาปัตยกรรมยืนยันตัวตนที่ implement จริงคือ **login (JWT) เป็นชั้นหลัก → face verify เป็นชั้นเสริม (เฉพาะคนขับที่ลงทะเบียนใบหน้าไว้แล้ว)** คนขับที่ยังไม่ได้ลงทะเบียนใบหน้าจะข้ามขั้นตอนนี้ไปเลย การออกแบบนี้ทำให้ระบบยังใช้งานได้แม้ยังไม่ได้ enroll ใบหน้าคนขับทุกคน (rollout แบบค่อยเป็นค่อยไป) และคง `driver_id` จาก JWT เป็นกลไกหลักในการป้องกันการปลอมแปลง (เช่น การป้องกัน IDOR ที่ `POST /api/events`) ไว้เหมือนเดิม

---

## 4. Requirement Traceability Matrix

ตารางนี้ครอบคลุมทุก REQ-ID ใน [requirement.md](../_Documents/requirement.md) (REQ-1.1 ถึง REQ-7.5 รวม 34 ข้อ) เชื่อมโยงจาก requirement → โมดูลออกแบบ (หัวข้อ 2) → ไฟล์ implement จริง → API endpoint (ถ้ามี) → สถานะ → test case ที่เกี่ยวข้องใน [test-plan.md](../_Documents/test-plan.md)

### 4.1 Authentication & Driver Enrollment

| REQ-ID | Requirement (ย่อ) | โมดูล/Component | ไฟล์ที่ Implement | API Endpoint | สถานะ | Test Case Ref |
|---|---|---|---|---|---|---|
| REQ-1.1 | Admin เพิ่มคนขับใหม่ (ชื่อ/เลขใบขับขี่/ภาพใบหน้า) | Driver Management, Face Embedding, Face Capture | `backend/app/services/driver_service.py`, `backend/app/services/face_embedding_service.py::enroll_face()`, `control-center/src/components/FaceCapture.tsx`, `control-center/src/components/DriverManager.tsx` | `POST /api/drivers`, `POST /api/drivers/{id}/face` | ✅ | TC-1.1-01, TC-1.1-02, TC-1.1-03, TC-1.1/1.2-04, TC-1.1-05 |
| REQ-1.2 | ขอ consent ก่อนบันทึกใบหน้า | Face Embedding, Driver Manager (checkbox) | `backend/app/services/face_embedding_service.py::enroll_face()` (เช็ค `consent_given_at is None`), `control-center/src/components/DriverManager.tsx` | `POST /api/drivers/{id}/face` (400 ถ้าไม่มี consent) | ✅ | TC-1.2-01, TC-1.1/1.2-04 |
| REQ-1.3 | ยืนยันตัวตนคนขับด้วยใบหน้าก่อนเริ่มทริป | Face Verification (driver-client), Face Embedding (backend) | `backend/app/services/face_embedding_service.py::verify_face()`, `backend/app/api/drivers.py::post_verify_face`, `driver-client/src/components/FaceVerifyScreen.tsx`, `driver-client/src/lib/useFaceRecognition.ts` | `POST /api/drivers/{id}/face/verify` | ✅ | TC-1.3-01, TC-1.3-02, TC-1.3-03, TC-1.3-04 |
| REQ-1.4 | Login ด้วย email/password สำหรับ admin/operator (+ driver) | Auth (backend), Login (control-center), Driver Screen login (driver-client) | `backend/app/services/auth_service.py`, `backend/app/api/auth.py::login`, `control-center/src/components/LoginForm.tsx` | `POST /api/auth/login`, `POST /api/drivers/{id}/account`, `POST /api/drivers/{id}/reset-password` | ✅ | TC-1.4-01, TC-1.4-02 |
| REQ-1.5 | ลบข้อมูลใบหน้าตามคำขอ (right to be forgotten) | Face Embedding | `backend/app/services/face_embedding_service.py::delete_face_embedding()`, `backend/app/api/drivers.py::remove_face` | `DELETE /api/drivers/{id}/face` | ✅ | TC-1.5-01, TC-1.5-02, TC-1.5-03 |

### 4.2 Drowsiness Detection Core

| REQ-ID | Requirement (ย่อ) | โมดูล/Component | ไฟล์ที่ Implement | API Endpoint | สถานะ | Test Case Ref |
|---|---|---|---|---|---|---|
| REQ-2.1 | คำนวณ EAR จาก facial landmark แบบ real-time | Face/Landmark Detection, Drowsiness Classification | `driver-client/src/lib/useFaceLandmarker.ts`, `driver-client/src/lib/drowsiness.ts::computeEAR()` | ไม่มี (client-side ล้วน) | ✅ | TC-2.1-01, TC-2.1-02 |
| REQ-2.2 | ตรวจจับตาปิดต่อเนื่อง (EAR ต่ำกว่า threshold นาน N frame) | Drowsiness Classification | `driver-client/src/lib/drowsiness.ts::classify()` (`EAR_CLOSED_RATIO = 0.75`, `DEFAULT_BASELINE_EAR = 0.28`) | ไม่มี | ✅ | TC-2.2-01, TC-2.2-02 |
| REQ-2.3 | คำนวณ MAR เพื่อตรวจจับการหาว | Drowsiness Classification | `driver-client/src/lib/drowsiness.ts::computeMAR()` (`MAR_YAWN_THRESHOLD = 0.6`) | ไม่มี | ✅ | TC-2.3-01, TC-2.3-02 |
| REQ-2.4 | ตรวจจับมุมก้ม/เอียงศีรษะ (head pose) | — (ไม่มีโมดูลรองรับ) | ไม่มี — คอลัมน์ `events.head_pose_value` มีอยู่ในฐานข้อมูลแต่เป็น NULL เสมอ | ไม่มี | ❌ | ไม่มี (ไม่มี test case เพราะยังไม่ implement) |
| REQ-2.5 | รองรับโหลด rule model เสริมจาก Teachable Machine (TFJS) | Rule Model Inference (driver-client), Rule Model Management (backend) | `driver-client/src/lib/useRuleModel.ts` (custom TFJS IOHandler แนบ JWT), `backend/app/services/rule_model_service.py` | `GET /api/rule-models/active/model.json`, `GET /api/rule-models/active/weights.bin` | ✅ | TC-2.5-01, TC-2.5-02 |
| REQ-2.6 | จำแนกระดับความรุนแรง (watch/warn/critical) | Drowsiness Classification | `driver-client/src/lib/drowsiness.ts::classify()` | ไม่มี | ⚠️ | TC-2.6-01, TC-2.6-02 — ⚠️ **ช่องว่างหลักฐาน:** รวมเฉพาะสัญญาณ EAR+MAR (+ rule model เสริมยกระดับ 1 ขั้น) ยังไม่รวม head pose ตามที่ SRS ระบุ เพราะ REQ-2.4 ยังไม่ implement |
| REQ-2.7 | Liveness check เบื้องต้น (กันภาพนิ่ง) | — (ไม่มีโมดูลรองรับ) | ไม่มี | ไม่มี | ❌ | ไม่มี (ไม่มี test case เพราะยังไม่ implement) |

### 4.3 Alerting

| REQ-ID | Requirement (ย่อ) | โมดูล/Component | ไฟล์ที่ Implement | API Endpoint | สถานะ | Test Case Ref |
|---|---|---|---|---|---|---|
| REQ-3.1 | เล่นเสียงเตือนเมื่อ severity ≥ warn ผ่าน Web Speech API | Alerting | `driver-client/src/lib/beep.ts` (Web Audio API — ใช้ beep แทน Web Speech API โดยตั้งใจ ดู[หัวข้อ 3.4](#34-เสียง-beep-web-audio-api-แทน-web-speech-api)) | ไม่มี | ⚠️ | TC-3.1-01, TC-3.1-02 |
| REQ-3.2 | ส่ง event ไปยัง backend เมื่อระดับ critical ขึ้นไป | Event Logging & Broadcast, WebSocket Connection Management | `backend/app/services/event_service.py::create_event()`, `backend/app/api/events.py`, `backend/app/core/ws_manager.py` | `POST /api/events` (REST) → broadcast `WS /api/ws/control-center` | ✅ | TC-3.2-01 |
| REQ-3.3 | Operator ส่งข้อความ/เสียงเตือนกลับไปยังคนขับที่ระบุ | Operator Messaging, Driver Messaging (inbound) | `backend/app/api/drivers.py` (route `/message`), `backend/app/core/ws_manager.py` (`DriverConnectionManager`), `driver-client/src/lib/useDriverMessageSocket.ts` | `POST /api/drivers/{id}/message` → push `WS /api/ws/driver` | ✅ | TC-3.3-01, TC-3.3-02 |
| REQ-3.4 | แจ้งเตือนซ้ำ/escalate หากคนขับไม่ตอบสนอง | Drowsiness Classification | `driver-client/src/lib/drowsiness.ts::shouldEscalateNoResponse()` (`NO_RESPONSE_ESCALATE_MS = 8000`) | ไม่มี (client-side logic) | ✅ | TC-3.4-01, TC-3.4-02 |

### 4.4 Control Center Dashboard

| REQ-ID | Requirement (ย่อ) | โมดูล/Component | ไฟล์ที่ Implement | API Endpoint | สถานะ | Test Case Ref |
|---|---|---|---|---|---|---|
| REQ-4.1 | แสดงสถานะคนขับทุกคนที่ active เป็น grid พร้อมสีตามความเสี่ยง | Driver Grid, Severity Mapping | `control-center/src/components/DriverGrid.tsx`, `control-center/src/lib/severity.ts` | `GET /api/drivers` (initial load) | ✅ | TC-4.1-01, TC-4.1-02 |
| REQ-4.2 | อัปเดตสถานะแบบ real-time (WebSocket) | Real-time Dashboard Socket | `control-center/src/lib/useControlCenterSocket.ts`, `backend/app/core/ws_manager.py` | `WS /api/ws/control-center` | ✅ | TC-4.2-01, TC-4.2-02 |
| REQ-4.3 | คลิกดูรายละเอียดคนขับรายบุคคล | Driver Detail | `control-center/src/components/DriverDetail.tsx` | `GET /api/events?driver_id=...` | ✅ | TC-4.3-01, TC-4.3-02 |
| REQ-4.4 | WebSocket reconnect อัตโนมัติเมื่อหลุดการเชื่อมต่อ | Real-time Dashboard Socket | `control-center/src/lib/useControlCenterSocket.ts` (exponential backoff 1s→2s→4s→...สูงสุด 15s) | `WS /api/ws/control-center` | ✅ | TC-4.4-01 |

### 4.5 Data & Reporting

| REQ-ID | Requirement (ย่อ) | โมดูล/Component | ไฟล์ที่ Implement | API Endpoint | สถานะ | Test Case Ref |
|---|---|---|---|---|---|---|
| REQ-5.1 | บันทึกทุกเหตุการณ์ลง PostgreSQL พร้อม timestamp/EAR-MAR/severity | Event Logging & Broadcast | `backend/app/services/event_service.py::create_event()` | `POST /api/events` | ✅ | TC-5.1-01 |
| REQ-5.2 | สรุปสถิติรายคนขับ (จำนวนเหตุการณ์/ทริป) | Reporting, Reports View | `backend/app/services/report_service.py`, `control-center/src/components/ReportsView.tsx` | `GET /api/reports/drivers/summary` (LEFT JOIN — คนขับไม่มีทริปแสดง 0) | ✅ | TC-5.2-01, TC-5.2-02 |
| REQ-5.3 | Filter ประวัติเหตุการณ์ตามช่วงเวลา/คนขับ/ระดับ | Event Logging & Broadcast, Driver Detail | `backend/app/services/event_service.py::query_events()` | `GET /api/events` (filter: `driver_id`, `trip_id`, `severity`, `date_from`, `date_to`) | ✅ | TC-5.3-01, TC-5.3-02 |
| REQ-5.3 (เสริม) | สรุปสถิติรายวันย้อนหลังของคนขับรายบุคคล (ทริป/เหตุการณ์/watch-warn-critical ต่อวัน) | Reporting, Driver Detail | `backend/app/services/report_service.py::driver_history()`, `control-center/src/components/DriverDetail.tsx` (`HISTORY_DAYS = 14`, ตาราง "สรุปรายวันย้อนหลัง 14 วัน") | `GET /api/reports/drivers/{driver_id}/history` (query `days`, ค่าเริ่มต้น 14, จำกัด 1-90; backend รองรับช่วงกว้างกว่า UI ที่ fix ไว้ที่ 14 วัน) | ✅ | ไม่มี TC เฉพาะระบุใน test-plan.md — ควรเพิ่มเมื่อปรับปรุง test-plan |
| REQ-5.4 | Export รายงานเป็น CSV/PDF | Reporting, Reports View | `backend/app/services/report_service.py`, `backend/app/assets/fonts/NotoSansThai-Regular.ttf` (reportlab) | `GET /api/reports/events.csv`, `GET /api/reports/drivers/summary.pdf` | ✅ | TC-5.4-01, TC-5.4-02 |

### 4.6 Rule Model Management

| REQ-ID | Requirement (ย่อ) | โมดูล/Component | ไฟล์ที่ Implement | API Endpoint | สถานะ | Test Case Ref |
|---|---|---|---|---|---|---|
| REQ-6.1 | Admin อัปโหลดโมเดล TFJS ใหม่ผ่านหน้าเว็บ | Rule Model Management, Rule Model Manager (UI) | `backend/app/services/rule_model_service.py`, `control-center/src/components/RuleModelManager.tsx`, `control-center/src/app/rule-models/` | `POST /api/rule-models` (multipart: `name`, `model_json`, `weights`) — เก็บเป็น blob ใน DB (ดู[หัวข้อ 3.3](#33-rule-model-เก็บเป็น-blob-ใน-postgresql-แทน-filesystem)) | ✅ | TC-6.1-01, TC-6.1-02, TC-6.1-03 |
| REQ-6.2 | Validate รูปแบบไฟล์โมเดลก่อนบันทึก | Rule Model Management | `backend/app/services/rule_model_service.py::_validate_model_json()`, `::_validate_weights()` | `POST /api/rule-models` (400 ถ้าไม่ผ่าน validate) | ✅ | TC-6.2-01, TC-6.2-02, TC-6.2-03, TC-6.2-04 |
| REQ-6.3 | เปิด/ปิดการใช้งาน rule model แต่ละตัว | Rule Model Management | `backend/app/services/rule_model_service.py` (activate/deactivate, 1 active สูงสุดต่อครั้ง — บังคับที่ระดับ service ไม่ใช่ DB constraint) | `POST /api/rule-models/{id}/activate`, `POST /api/rule-models/{id}/deactivate` | ✅ | TC-6.3-01, TC-6.3-02, TC-6.3-03 |

### 4.7 Non-Functional

| REQ-ID | Requirement (ย่อ) | โมดูล/Component | ไฟล์ที่ Implement | API Endpoint | สถานะ | Test Case Ref |
|---|---|---|---|---|---|---|
| REQ-7.1 | Latency critical event → แจ้งเตือนศูนย์ควบคุม ≤ 2 วินาที | Event Logging & Broadcast, WebSocket Connection Management | `backend/app/services/event_service.py`, `backend/app/core/ws_manager.py` | `POST /api/events` → `WS /api/ws/control-center` | ✅ | TC-7.1-01 — ⚠️ **ช่องว่างหลักฐาน:** วัดค่าจริง ~1063ms แต่ทดสอบเพียง **1 รอบ** เท่านั้น (TC-7.1-01 กำหนดให้ทำซ้ำ 10 ครั้งแต่ยังไม่มีบันทึกผลครบ 10 รอบ) ต้องวัดซ้ำภายใต้เครือข่ายจริงก่อนใช้เป็น benchmark ทางการ |
| REQ-7.2 | Password hash ด้วย bcrypt/argon2 | Auth | `backend/app/core/security.py` (bcrypt) | ไม่มี (internal) | ✅ | TC-7.2-01, TC-7.2-02 |
| REQ-7.3 | Face embedding เก็บเป็น vector ไม่เก็บภาพดิบถาวร | Face Embedding | `backend/app/models/face_embedding.py` (`embedding VECTOR(128)`, ไม่มีคอลัมน์ bytea/blob เก็บภาพ) | ไม่มี (schema-level) | ✅ | TC-7.3-01 |
| REQ-7.4 | JWT authentication สำหรับ REST และ WebSocket | Auth, Core/Infrastructure, Event Logging & Broadcast | `backend/app/core/deps.py`, `backend/app/core/security.py`, `backend/app/core/config.py` (fail-closed startup check กัน default `JWT_SECRET`), `backend/app/services/event_service.py::create_event()` (IDOR guard บรรทัด ownership check) | ทุก endpoint ยกเว้น `POST /auth/login`, `GET /health` | ✅ | TC-7.4-01, TC-7.4-02, TC-7.4-03, TC-7.4-04, TC-7.4-05 |
| REQ-7.5 | Backend รันผ่าน Docker ได้ | Core/Infrastructure | `backend/Dockerfile`, `docker-compose.yml` | ทดสอบ manual (deployment.md § 7) | ✅ | มี `docker-compose.yml` (pgvector pg18 + backend + named volume `driveguard_pgdata`) ให้ one-command local setup ตาม acceptance criteria (`docker compose up` ระบบทำงานครบ); ทดสอบจริง: migration ครบ, insert data, `down`/`up` ข้อมูลยังอยู่ (persist ผ่าน volume); production ใช้ Neon แทน service db นี้ |

### 4.8 สรุปความครอบคลุมของ RTM

| Priority | ✅ ทำครบ | ⚠️ ทำบางส่วน | ❌ ยังไม่ทำ | รวม |
|---|---|---|---|---|
| P0 | 14 | 2 (REQ-2.6, REQ-3.1) | 0 | 16 |
| P1 | 9 | 0 | 1 (REQ-2.4) | 10 |
| P2 | 4 | 1 (REQ-7.5) | 1 (REQ-2.7) | 6 |
| **รวม** | **27** | **3** | **2** | **34** |

**ไม่มี requirement ระดับ P0 ที่เป็น ❌** — MVP ตามที่กำหนดใน [planning.md](../_Documents/planning.md) ครบถ้วน ช่องว่างที่เหลือทั้งหมดจัดกลุ่มได้เป็น 2 กลุ่ม:

1. **Head pose / liveness (REQ-2.4, REQ-2.6 บางส่วน, REQ-2.7)** — ยังไม่มี module รองรับเลย ไม่ใช่แค่ implementation ที่ต่างจากแผน แต่เป็น **feature gap จริง** ที่ต้องพัฒนาเพิ่มหากต้องการปิดช่องว่างนี้
2. **REQ-3.1 (beep แทน Web Speech API)** — เป็นการตัดสินใจออกแบบที่ตั้งใจเปลี่ยนแปลง (ผู้ใช้ขอเปลี่ยนเอง) ไม่ใช่ข้อบกพร่องที่ไม่ได้ตั้งใจ (REQ-7.5 เดิมเป็น ⚠️ แต่เพิ่ม `docker-compose.yml` แล้ว จึงเป็น ✅)

**⚠️ ข้อจำกัดของ RTM ฉบับนี้ที่ต้องระบุตรงไปตรงมา:**
- **อัปเดต:** ปัจจุบันมี automated test suite ครบ 3 ระดับแล้ว รวม 94 tests — backend `pytest` (52 tests ใน `backend/tests/`: `conftest.py`, `test_auth.py`, `test_authz.py`, `test_face_recognition.py`, `test_reports_export.py`, `test_rule_models.py`, `test_trips_and_events.py`, กำหนด config ใน `backend/pytest.ini`), driver-client `Vitest` (26 unit tests ใน `driver-client/src/lib/drowsiness.test.ts`, `eventQueue.test.ts`, กำหนด config ใน `driver-client/vitest.config.ts`), และ Playwright E2E (16 tests ใน `e2e/tests/control-center/`, `e2e/tests/driver-client/`) — ดูรายละเอียดที่ [README.md § Automated Testing](../README.md#automated-testing) ทุก TC ที่อ้างอิงใน [test-plan.md](../_Documents/test-plan.md) ยังคงเป็นเอกสาร manual test case แยกต่างหากจาก automated suite นี้
- REQ-2.4/REQ-2.7 ไม่มี test case ใน test-plan.md เลย เพราะยังไม่มี implementation ให้ทดสอบ — เมื่อ implement ภายหลังต้องเพิ่ม TC-2.4-xx และ TC-2.7-xx ใน test-plan.md ควบคู่กัน

---

## 5. บทสรุปและเอกสารที่เกี่ยวข้อง

เอกสารนี้สรุปการแบ่งโมดูล เหตุผลการออกแบบ และ Requirement Traceability Matrix ของ DriveGuard โดยอ้างอิงจากโค้ดจริง ณ วันที่ 19 กรกฎาคม 2569 ไม่ใช่จากแผนตั้งต้น — ในกรณีที่เอกสารนี้ขัดแย้งกับโค้ดจริงในอนาคต ให้ยึดโค้ดเป็นหลักเสมอ และปรับปรุงเอกสารนี้ตาม

**สำหรับรายละเอียดที่ไม่ได้ครอบคลุมในเอกสารนี้ โปรดดู:**

- **โครงสร้างฐานข้อมูลแบบเต็ม** (ER diagram, data dictionary, ทุกคอลัมน์/index/constraint) → [06-Database-Design.md](./06-Database-Design.md)
- **Diagram สถาปัตยกรรมระบบและ component ระดับ deployment** → เอกสาร System Architecture (deliverable ลำดับที่ 3)
- **รายละเอียด test case แบบเต็ม (precondition, steps, expected result)** → [test-plan.md](../_Documents/test-plan.md)
- **Requirement ต้นฉบับพร้อม acceptance criteria และ negative case ของแต่ละข้อ** → [requirement.md](../_Documents/requirement.md)
- **ข้อกำหนดเชิงฟังก์ชัน/ไม่เชิงฟังก์ชันระดับ SRS** → [SRS.md](../_Documents/SRS.md)
- **สถานะโค้ดจริงเทียบแผนตั้งต้นแบบสรุปย่อ พร้อม flow การทำงานและ tech stack** → [README.md](../README.md)
