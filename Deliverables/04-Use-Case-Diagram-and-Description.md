# Use Case Diagram and Use Case Description - DriveGuard

**เวอร์ชัน:** 1.0
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [README.md](../README.md), [SRS.md](../_Documents/SRS.md), [requirement.md](../_Documents/requirement.md), [test-plan.md](../_Documents/test-plan.md), [BRD.md](../_Documents/BRD.md)

### ประวัติการแก้ไข (Revision History)

| เวอร์ชัน | วันที่ | รายละเอียดการเปลี่ยนแปลง |
| --- | --- | --- |
| 1.0 | 19 ก.ค. 2569 | ฉบับร่างแรก - สรุป Use Case จาก [SRS.md § 6](../_Documents/SRS.md#6-use-case-สรุป) เป็น diagram และ description แบบเต็ม อ้างอิง flow จริงจาก [README.md § การไหลของข้อมูลหลัก](../README.md#ภาพรวมระบบ) และ scenario SC-01 ถึง SC-09 ใน [test-plan.md § 4](../_Documents/test-plan.md#4-test-scenarios-ภาพรวม-end-to-end) |

> **หมายเหตุสถานะเอกสาร:** เอกสารนี้อธิบาย use case ตาม **พฤติกรรมจริงของระบบที่ implement แล้ว** ไม่ใช่ spec ตั้งต้นในบางจุดที่ SRS.md/requirement.md เขียนไว้ก่อนเริ่มพัฒนา จุดที่ implement ต่างจาก FR เดิมจะระบุไว้ชัดเจนในแต่ละ use case ด้วยสัญลักษณ์ ⚠️ พร้อมอ้างอิงเอกสารต้นทาง

---

## สารบัญ

- [1. ภาพรวม Actor](#1-ภาพรวม-actor)
- [2. Use Case Diagram](#2-use-case-diagram)
- [3. รายการ Use Case สรุป](#3-รายการ-use-case-สรุป)
- [4. Use Case Description](#4-use-case-description)
  - [UC-1 ลงทะเบียนคนขับใหม่](#uc-1-ลงทะเบียนคนขับใหม่)
  - [UC-2 เริ่มทริป (Login + ยืนยันตัวตนด้วยใบหน้า)](#uc-2-เริ่มทริป-login--ยืนยันตัวตนด้วยใบหน้า)
  - [UC-3 ตรวจจับความง่วงระหว่างขับ](#uc-3-ตรวจจับความง่วงระหว่างขับ)
  - [UC-4 รับการแจ้งเตือน](#uc-4-รับการแจ้งเตือน)
  - [UC-5 มอนิเตอร์ fleet](#uc-5-มอนิเตอร์-fleet)
  - [UC-6 ตอบสนองเหตุการณ์วิกฤต](#uc-6-ตอบสนองเหตุการณ์วิกฤต)
  - [UC-7 ดูรายงานย้อนหลัง](#uc-7-ดูรายงานย้อนหลัง)
  - [UC-8 อัปโหลด/จัดการ Rule Model](#uc-8-อัปโหลดจัดการ-rule-model)
  - [UC-9 ลบข้อมูลใบหน้า (Right to be Forgotten)](#uc-9-ลบข้อมูลใบหน้า-right-to-be-forgotten)
- [5. ช่องว่างที่ไม่มี Use Case รองรับ](#5-ช่องว่างที่ไม่มี-use-case-รองรับ)

---

## 1. ภาพรวม Actor

ระบบมี 3 actor หลัก ตาม [SRS.md § 2.3](../_Documents/SRS.md) และ actor เสริม 1 ตัว (System) ที่ทำงานอัตโนมัติโดยไม่มีผู้ใช้กดสั่งโดยตรง:

| Actor | สิทธิ์การเข้าถึง | ระดับความรู้ทางเทคนิคที่คาดหวัง |
| --- | --- | --- |
| **Driver (คนขับ)** | ใช้กล้องตรวจจับ, รับการแจ้งเตือน, ดูสถิติของตัวเอง, เริ่ม/จบทริป | ต่ำ - ไม่ต้องเข้าใจการทำงานภายใน เพียงกดปุ่มเริ่ม/จบทริปและตอบสนองต่อเสียงเตือน |
| **Control Center Operator (เจ้าหน้าที่ศูนย์ควบคุม)** | ดู dashboard ทุกคัน, ส่งข้อความ/เสียงเตือนกลับ, ดู log และรายละเอียดคนขับรายบุคคล | ปานกลาง - ต้องเข้าใจความหมายของระดับ severity เพื่อจัดลำดับการตอบสนอง |
| **Admin (ผู้ดูแลระบบ)** | จัดการข้อมูลพนักงาน (CRUD), enrollment ใบหน้า, อัปโหลด rule model, ดูรายงานสรุปทั้งระบบ | ปานกลางถึงสูง - ต้องเข้าใจรูปแบบไฟล์โมเดลที่รองรับและผลกระทบของการเปิด/ปิด rule model |
| **System (ตัวระบบเอง)** | ประมวลผลภาพจากกล้อง, คำนวณ EAR/MAR, จำแนก severity, escalate อัตโนมัติเมื่อไม่มีการตอบสนอง | ไม่มี (actor อัตโนมัติ ไม่ใช่ผู้ใช้จริง) |

ตารางนี้คัดลอกตรงจาก [SRS.md § 2.3](../_Documents/SRS.md) (บรรทัด 111-117 ในไฟล์ต้นฉบับ) — ไม่ปรับถ้อยคำเพื่อรักษาความสอดคล้องกับเอกสาร requirement.

---

## 2. Use Case Diagram

Mermaid ไม่มี native notation สำหรับ UML Use Case Diagram (ไม่มีรูปวงรี/actor stick-figure) จึงใช้ `graph TD` แทนโดยแสดง actor เป็นโหนดสี่เหลี่ยม และ use case เป็นโหนดขอบมน (rounded) จัดกลุ่มตาม actor ที่เป็นผู้เริ่ม (primary actor) เส้นเชื่อมแสดงความสัมพันธ์ "เริ่มการทำงาน" (initiates)

```mermaid
graph TD
    subgraph Actors["Actor"]
        Driver(("🧑‍✈️ Driver"))
        Operator(("🖥️ Control Center Operator"))
        Admin(("🛠️ Admin"))
        Sys(("⚙️ System"))
    end

    subgraph DriverUC["Use Case ฝั่ง Driver"]
        UC2("UC-2<br/>เริ่มทริป<br/>(Login + ยืนยันใบหน้า)")
        UC4("UC-4<br/>รับการแจ้งเตือน")
        UC3("UC-3<br/>ตรวจจับความง่วง<br/>ระหว่างขับ")
    end

    subgraph OperatorUC["Use Case ฝั่ง Operator"]
        UC5("UC-5<br/>มอนิเตอร์ fleet")
        UC6("UC-6<br/>ตอบสนอง<br/>เหตุการณ์วิกฤต")
        UC7a("UC-7<br/>ดูรายงานย้อนหลัง")
    end

    subgraph AdminUC["Use Case ฝั่ง Admin"]
        UC1("UC-1<br/>ลงทะเบียนคนขับใหม่")
        UC9("UC-9<br/>ลบข้อมูลใบหน้า<br/>(Right to be Forgotten)")
        UC8("UC-8<br/>อัปโหลด/จัดการ<br/>Rule Model")
        UC7b("UC-7<br/>ดูรายงานย้อนหลัง")
    end

    Driver --> UC2
    Driver --> UC4
    Operator --> UC5
    Operator --> UC6
    Operator --> UC7a
    Admin --> UC1
    Admin --> UC9
    Admin --> UC8
    Admin --> UC7b
    Sys --> UC3

    UC2 -. "include" .-> UC1
    UC3 -. "trigger" .-> UC4
    UC3 -. "trigger (severity ≥ warn)" .-> UC6
    UC6 -. "ตอบกลับผ่าน WS" .-> UC4
    UC8 -. "extend (ยกระดับ severity)" .-> UC3
    UC9 -. "invalidate" .-> UC2

    classDef actor fill:#4a5568,stroke:#2d3748,color:#fff,font-weight:bold
    classDef usecase fill:#e2e8f0,stroke:#4a5568,color:#1a202c
    classDef sysActor fill:#805ad5,stroke:#553c9a,color:#fff,font-weight:bold

    class Driver,Operator,Admin actor
    class Sys sysActor
    class UC1,UC2,UC3,UC4,UC5,UC6,UC7a,UC7b,UC8,UC9 usecase
```

**อ่านผังนี้อย่างไร:**

- เส้นทึบ (Driver/Operator/Admin/System → UC) หมายถึง actor นั้นเป็นผู้เริ่ม use case โดยตรง
- เส้นประ (`-.->`) หมายถึงความสัมพันธ์ `include`/`extend`/`trigger` ระหว่าง use case เช่น UC-2 (เริ่มทริป) `include` UC-1 ในความหมายว่าต้องมีคนขับที่ลงทะเบียนไว้แล้วก่อน (แต่ถ้ายังไม่ได้ลงทะเบียนใบหน้า ระบบข้ามขั้นยืนยันใบหน้าไปเลย ไม่ใช่ hard block — ดูรายละเอียดใน UC-2)
- UC-7 ปรากฏ 2 ครั้งในผังเพราะมี 2 actor ร่วมกัน (Admin และ Operator) ตาม [SRS.md § 6](../_Documents/SRS.md) — เป็น use case เดียวกัน ไม่ใช่คนละอัน

---

## 3. รายการ Use Case สรุป

| UC ID | ชื่อ Use Case | Actor หลัก | คำอธิบายสั้น | FR/REQ ที่เกี่ยวข้อง | สถานะ implement |
| --- | --- | --- | --- | --- | --- |
| UC-1 | ลงทะเบียนคนขับใหม่ | Admin | เพิ่มข้อมูลคนขับ + ผูกบัญชี login + ลงทะเบียนใบหน้าสำหรับ enrollment | FR-1.1, FR-1.2 / REQ-1.1, REQ-1.2 | ✅ ทำครบ |
| UC-2 | เริ่มทริป (Login + ยืนยันใบหน้า) | Driver | Login ด้วยบัญชีตัวเอง แล้วยืนยันตัวตนด้วยใบหน้า (2FA) ก่อนเริ่มบันทึกทริป | FR-1.3, FR-1.4 / REQ-1.3, REQ-1.4 | ✅ ทำครบ (implement ต่างจาก FR-1.3 เดิม — ดูหมายเหตุ) |
| UC-3 | ตรวจจับความง่วงระหว่างขับ | System | ประมวลผลเฟรมวิดีโอต่อเนื่อง คำนวณ EAR/MAR และจำแนก severity | FR-2.1–FR-2.5 / REQ-2.1–REQ-2.6 | ⚠️ ทำบางส่วน (ไม่มี head pose) |
| UC-4 | รับการแจ้งเตือน | Driver | ได้ยินเสียงเตือนเมื่อระบบตรวจพบสัญญาณง่วงระดับ warn ขึ้นไป | FR-3.1 / REQ-3.1 | ⚠️ ทำครบแต่ implement ต่างวิธี (beep แทนเสียงพูด โดยตั้งใจ) |
| UC-5 | มอนิเตอร์ fleet | Control Center Operator | ดูสถานะคนขับทุกคนบน dashboard แบบ real-time | FR-4.1, FR-4.2 / REQ-4.1, REQ-4.2, REQ-4.4 | ✅ ทำครบ |
| UC-6 | ตอบสนองเหตุการณ์วิกฤต | Control Center Operator | ส่งข้อความ/ระดับความสำคัญกลับไปยังคนขับที่ระบุ | FR-3.2, FR-3.3 / REQ-3.2, REQ-3.3, REQ-3.4 | ✅ ทำครบ |
| UC-7 | ดูรายงานย้อนหลัง | Admin / Operator | Query สถิติเหตุการณ์ตามคนขับ/ช่วงเวลา + export CSV/PDF | FR-5.2, FR-5.3 (+REQ-5.4 นอกขอบเขต FR เดิม) | ✅ ทำครบ |
| UC-8 | อัปโหลด/จัดการ Rule Model | Admin | เพิ่ม/validate/เปิด-ปิดโมเดลตรวจจับพฤติกรรมเสริมผ่านหน้าเว็บ | FR-6.1, FR-6.2, FR-6.3 / REQ-6.1–REQ-6.3 | ✅ ทำครบ |
| UC-9 | ลบข้อมูลใบหน้า (Right to be Forgotten) | Admin | ลบ face embedding ของคนขับตามคำขอ | REQ-1.5, NFR-9 | ✅ ทำครบ |

> UC-9 ไม่ปรากฏเป็นแถวแยกในตาราง Use Case สรุปของ [SRS.md § 6](../_Documents/SRS.md) (มีอยู่เฉพาะใน FR-1.5/REQ-1.5) แต่ทีมแยกออกมาเป็น use case อิสระในเอกสารนี้ เพราะมี actor, precondition, flow และ postcondition ของตัวเองที่ชัดเจน แตกต่างจาก UC-1 (ลงทะเบียน) พอที่จะไม่ควรรวมกัน — ยึดตาม test-plan.md ที่แยก scenario SC-07 ออกมาต่างหากเช่นกัน

---

## 4. Use Case Description

รูปแบบแต่ละ use case: **UC ID, ชื่อ, Actor, Precondition, Main Flow (ลำดับขั้นตอน), Alternative/Exception Flow, Postcondition, Related REQ-ID** — Main Flow อ้างอิงจาก flow จริงที่บันทึกไว้ใน [README.md § การไหลของข้อมูลหลัก](../README.md#ภาพรวมระบบ) และ test case ใน [test-plan.md § 5](../_Documents/test-plan.md#5-test-cases-แบบละเอียด) ไม่ใช่ flow เชิงทฤษฎีที่คิดขึ้นใหม่

---

### UC-1 ลงทะเบียนคนขับใหม่

| หัวข้อ | รายละเอียด |
| --- | --- |
| **UC ID** | UC-1 |
| **ชื่อ** | ลงทะเบียนคนขับใหม่ (Register New Driver) |
| **Actor** | Admin |
| **Precondition** | Admin login เข้าสู่ระบบ control-center แล้ว (มี JWT token บทบาท admin) |

**Main Flow:**

1. Admin เปิด control-center → ไปที่หน้า "จัดการคนขับ" (`DriverManager.tsx`)
2. Admin กรอกฟอร์มลงทะเบียนคนขับใหม่: ชื่อ, เลขใบขับขี่, email, password และ**ติ๊ก checkbox ยินยอมให้เก็บข้อมูล (consent)**
3. Admin กดปุ่ม "ลงทะเบียน" → ระบบเรียก `POST /api/drivers` → backend สร้าง driver record พร้อม `consent_given_at` เป็น timestamp ปัจจุบัน และสร้างบัญชี login คู่กันทันที (ตอบ `201`)
4. แถวคนขับใหม่ปรากฏในตารางทันที
5. Admin กดปุ่ม "ลงทะเบียนใบหน้า" ที่แถวคนขับนั้น → ระบบเปิด `FaceCapture.tsx`
6. Admin เปิดกล้อง ถ่ายภาพใบหน้าคนขับที่ชัดเจน แสงเพียงพอ → `face-api.js` (TinyFaceDetector + FaceLandmark68 + FaceRecognitionNet) สกัด face descriptor 128 มิติฝั่ง browser
7. ระบบส่งเฉพาะ vector 128 มิติ (ไม่ส่งภาพดิบ) ไปที่ `POST /api/drivers/{id}/face` → backend ตรวจสอบว่ามี consent แล้วหรือไม่ (ผ่านตามขั้นตอนที่ 2) แล้วบันทึกลง `face_embeddings` (คอลัมน์ `embedding` ชนิด `pgvector`) → ตอบ `201`
8. `GET /api/drivers/{id}` คืนค่า `has_face_embedding: true` และแถวในตารางแสดง badge "ลงทะเบียนแล้ว"

**Alternative/Exception Flow:**

- **A1 — เลขใบขับขี่ซ้ำ:** ที่ขั้นตอน 3 ถ้าเลขใบขับขี่มีอยู่แล้วในระบบ → `POST /api/drivers` ตอบ `400` พร้อมข้อความ "เลขใบขับขี่นี้มีอยู่ในระบบแล้ว" ไม่มีแถวใหม่ถูกสร้าง (อ้างอิง TC-1.1-02)
- **A2 — Email ซ้ำ:** ถ้า email ซ้ำกับบัญชีที่มีอยู่แล้ว → `400` พร้อมข้อความ "อีเมลนี้มีผู้ใช้งานในระบบแล้ว" (อ้างอิง TC-1.1-03)
- **A3 — ไม่ติ๊ก consent แล้วพยายามลงทะเบียนใบหน้า:** ถ้าคนขับยังไม่มี `consent_given_at` (ไม่ติ๊กตอนสร้าง) แล้ว admin พยายามลงทะเบียนใบหน้าที่ขั้นตอน 7 → `POST /api/drivers/{id}/face` ตอบ `400` พร้อมข้อความ "ต้องได้รับความยินยอมจากคนขับก่อนบันทึกใบหน้า" ไม่มี record ใน `face_embeddings` ถูกสร้าง (อ้างอิง TC-1.2-01)
- **A4 — ไม่พบใบหน้าในเฟรม:** ที่ขั้นตอน 6 ถ้าหันหน้าออกนอกเฟรมหรือห้องมืดสนิท → `face-api.js` ฝั่ง client ตรวจไม่พบใบหน้า → แสดงข้อความ error "ไม่พบใบหน้าในภาพ" **ก่อน**ที่จะยิง request ไป backend เลย ไม่มี record ถูกสร้าง (อ้างอิง TC-1.1-05)

**Postcondition:**

- มี driver record ใหม่ในตาราง `drivers`, มีบัญชี login ในตาราง `users` (role = driver), มี `face_embeddings` record 1 แถวผูกกับ driver_id (ถ้าลงทะเบียนใบหน้าสำเร็จ)
- คนขับสามารถ login เข้า driver-client ได้ทันทีด้วย email/password ที่สร้างไว้

**Related REQ-ID:** REQ-1.1, REQ-1.2, REQ-7.3 (embedding เก็บเป็น vector ไม่เก็บภาพดิบ)

**⚠️ หมายเหตุความแตกต่างจาก spec เดิม:** FR-1.1 ใน SRS.md ระบุว่าสร้าง face embedding ผ่าน **DeepFace** แต่ implement จริงใช้ **face-api.js (128 มิติ)** รันฝั่ง browser ทั้งหมดแทน (เปลี่ยนจาก 512 มิติเดิมที่วางแผนไว้กับ DeepFace) — ดู [SRS.md § 5.4](../_Documents/SRS.md) และ [requirement.md v2.6](../_Documents/requirement.md)

---

### UC-2 เริ่มทริป (Login + ยืนยันตัวตนด้วยใบหน้า)

| หัวข้อ | รายละเอียด |
| --- | --- |
| **UC ID** | UC-2 |
| **ชื่อ** | เริ่มทริป (Start Trip) |
| **Actor** | Driver |
| **Precondition** | คนขับมีบัญชี login แล้ว (สร้างโดย admin ใน UC-1); ถ้าต้องการยืนยันด้วยใบหน้าต้องมี face embedding ลงทะเบียนไว้แล้วด้วย |

**Main Flow:**

1. คนขับเปิด driver-client → กรอก email/password → กด "เข้าสู่ระบบ" → `POST /api/auth/login` ตอบ JWT token (ผูก `driver_id` ไว้ใน token)
2. คนขับกดปุ่ม "เริ่มทริป + เปิดกล้อง"
3. Client ตรวจสอบว่าคนขับคนนี้มี face embedding ลงทะเบียนไว้หรือไม่ (`fetchHasFaceEmbedding`) — ถ้ามี ระบบพาไปหน้า `FaceVerifyScreen`
4. คนขับมองกล้องตรง ๆ → `face-api.js` สกัด descriptor 128 มิติจากเฟรมปัจจุบัน → กดปุ่ม "ยืนยันใบหน้า"
5. Client ส่ง descriptor ไป `POST /api/drivers/{id}/face/verify` (endpoint บังคับว่า `driver_id` ใน URL ต้องตรงกับ `driver_id` ใน JWT ของผู้เรียกเท่านั้น) → backend เทียบด้วย euclidean distance กับ embedding ที่บันทึกไว้ของคนขับคนนั้นโดยเฉพาะ (threshold 0.6)
6. ระยะห่าง (distance) < 0.6 → ตอบ `matched: true` → หน้าจอเปลี่ยนไปที่ขั้นตอน "กำลังปรับเทียบ" (calibration ~3 วินาที เพื่อวัดค่า EAR พื้นฐานของคนขับคนนั้น)
7. Client เรียก `POST /api/trips/start` → backend สร้างทริปใหม่ (หรือ resume ทริปเดิมที่ยังไม่จบ) ผูกกับ `driver_id` จาก JWT → ตอบ `201` พร้อม `trip_id`
8. คนขับเข้าสู่หน้าจอตรวจจับความง่วงจริง (เข้าสู่ UC-3)

**Alternative/Exception Flow:**

- **A1 — คนขับยังไม่ได้ลงทะเบียนใบหน้า:** ที่ขั้นตอน 3 ถ้า `has_face_embedding: false` ระบบ**ข้าม**ขั้นตอน FaceVerifyScreen ไปเลย ตรงไปที่ `POST /api/trips/start` ทันที (ไม่ใช่ hard block)
- **A2 — ใบหน้าไม่ตรงกับที่ลงทะเบียนไว้:** ที่ขั้นตอน 6 ถ้า distance ≥ 0.6 → ตอบ `matched: false` → แสดงข้อความ "ใบหน้าไม่ตรงกับที่ลงทะเบียนไว้ — กรุณาลองใหม่ หรือติดต่อ admin" ทริปยังไม่เริ่ม ยังอยู่หน้า verify ให้ลองใหม่ได้โดยไม่ต้อง refresh (อ้างอิง TC-1.3-02)
- **A3 — ไม่พบใบหน้าในเฟรมตอนยืนยัน:** ที่ขั้นตอน 4 ถ้าหันหน้าออกนอกเฟรมหรือห้องมืด → แสดงข้อความ **"ไม่พบใบหน้าในกล้อง — มองกล้องตรง ๆ ในที่แสงเพียงพอ"** ซึ่งต้องแยกชัดเจนจาก A2 (ข้อความคนละแบบ) และไม่มี request ไปที่ `/face/verify` เลยเพราะ client เช็คก่อนส่ง (อ้างอิง TC-1.3-03)
- **A4 — [Security] คนขับพยายามยืนยันใบหน้าแทนคนอื่น:** ถ้าคนขับพยายามเรียก `POST /api/drivers/{driver_id_อื่น}/face/verify` ด้วย JWT ของตัวเอง (เช่นแก้ URL ตรง ๆ ผ่าน curl) → backend ตอบ `403` พร้อมข้อความ "ยืนยันใบหน้าได้เฉพาะบัญชีของตัวเองเท่านั้น" (อ้างอิง TC-1.3-04)
- **A5 — Login ผิด password หรือ email ไม่มีในระบบ:** ที่ขั้นตอน 1 → `401` พร้อมข้อความทั่วไป "อีเมลหรือรหัสผ่านไม่ถูกต้อง" เหมือนกันทั้ง 2 กรณี เพื่อป้องกัน user enumeration (อ้างอิง TC-1.4-01, TC-1.4-02)

**Postcondition:**

- มี trip record ใหม่ในตาราง `trips` (`started_at` มีค่า, `ended_at` เป็น null) ผูกกับ driver_id
- คนขับอยู่ในสถานะ "active" และปรากฏบน dashboard ของ control-center (UC-5)

**Related REQ-ID:** REQ-1.3, REQ-1.4

**⚠️ หมายเหตุความแตกต่างจาก spec เดิม:** FR-1.3 ใน SRS.md ระบุกระบวนการเป็น nearest-neighbor search ข้าม embedding ทั้งฐานข้อมูลผ่าน pgvector แต่ implement จริงเทียบเฉพาะกับ embedding ของคนขับคนเดียวที่รู้ `driver_id` จาก JWT อยู่แล้ว (เพราะคนขับ login ด้วยบัญชีตัวเองก่อน) — เป็นการเสริม **2FA คู่กับ email/password login** ไม่ใช่แทนที่กลไก login เดิมตามที่ spec เดิมตั้งใจ ดู [SRS.md บรรทัด 19](../_Documents/SRS.md) และ [requirement.md บรรทัด 129](../_Documents/requirement.md)

---

### UC-3 ตรวจจับความง่วงระหว่างขับ

| หัวข้อ | รายละเอียด |
| --- | --- |
| **UC ID** | UC-3 |
| **ชื่อ** | ตรวจจับความง่วงระหว่างขับ (Detect Drowsiness While Driving) |
| **Actor** | System (ทำงานอัตโนมัติต่อเนื่องระหว่างทริป ไม่มีผู้ใช้กดสั่ง) |
| **Precondition** | คนขับอยู่ในทริป active แล้ว (ผ่าน UC-2) กล้องเปิดและได้รับอนุญาต (`getUserMedia`) |

**Main Flow:**

1. เบราว์เซอร์เปิดกล้อง → mediapipe `FaceLandmarker` (`@mediapipe/tasks-vision`, รันผ่าน WASM) จับจุด landmark บนใบหน้าทุกเฟรมแบบ real-time
2. Client คำนวณ **EAR** (Eye Aspect Ratio) จาก landmark รอบดวงตาทั้งสองข้างต่อเนื่อง (เป้าหมาย ≥ 10 FPS)
3. Client คำนวณ **MAR** (Mouth Aspect Ratio) จาก landmark รอบปากคู่ขนานกัน เพื่อตรวจจับการหาว
4. ระบบเทียบค่า EAR/MAR กับ threshold (ปรับตาม baseline ที่ calibrate ไว้ตอนเริ่มทริปใน UC-2) และนับ frame counter ต่อเนื่อง เพื่อจำแนกระดับ `normal / watch / warn / critical` ตามเกณฑ์ใน [SRS.md ภาคผนวก A](../_Documents/SRS.md)
5. ถ้า admin เปิดใช้งาน rule model เสริม (TensorFlow.js) ไว้ (ดู UC-8) — client รัน inference คู่กับ EAR/MAR ทุก ~500ms ผ่าน `useRuleModel.ts` ผลลัพธ์ที่ predict > 0.5 จะ**ยกระดับ severity ขึ้นอีก 1 ขั้น** (ไม่ใช่แทนที่ EAR/MAR)
6. เมื่อ severity เปลี่ยนแปลง (สูงกว่า `normal`) → trigger UC-4 (เล่นเสียงเตือน) และส่ง event ไปบันทึกที่ backend ผ่าน `POST /api/events`
7. ถ้า severity ค้างอยู่ที่ `warn` ต่อเนื่องเกิน **8 วินาที** โดยไม่กลับสู่ `normal`/`watch` เลย → ระบบ escalate เป็น `critical` เองอัตโนมัติ (`shouldEscalateNoResponse()` ใน `drowsiness.ts`) แม้ EAR/MAR จะยังไม่แย่ลงกว่าเดิม

**Alternative/Exception Flow:**

- **A1 — ใบหน้าหลุดจากเฟรมกล้องชั่วคราว:** หันหน้าออกนอกเฟรม 2-3 วินาทีแล้วหันกลับเข้าเฟรม → แอปไม่ crash ไม่มี error ค้างจอ ค่า EAR กลับมาคำนวณต่อได้ทันทีที่ใบหน้ากลับเข้าเฟรม (อ้างอิง TC-2.1-02)
- **A2 — กระพริบตาปกติต้องไม่ถูก flag:** การกระพริบตาปกติ (< 1 วินาที) ต่อเนื่องหลายครั้งไม่ทำให้ severity กระโดดขึ้น (อ้างอิง TC-2.2-02)
- **A3 — พูดคุย/หัวเราะปกติต้องไม่ flag เป็นหาวถี่เกินไป:** MAR สูงจากการพูดคุยปกติไม่ trigger threshold เดียวกับการหาวจริง (อ้างอิง TC-2.3-02)
- **A4 — คนขับตอบสนองก่อนครบ 8 วิ:** ถ้า severity ขึ้นเป็น warn แล้วคนขับลืมตา/นั่งตัวตรงจนค่า EAR/MAR กลับสู่ normal ก่อนครบ 8 วินาที → **ไม่ escalate** เป็น critical (นิยาม "response" = severity หลุดจาก warn ได้จริงอย่างน้อยครั้งเดียว, อ้างอิง TC-3.4-02)
- **A5 — ไม่มี rule model active:** ถ้าไม่มีโมเดลเสริม active อยู่ → `GET /api/rule-models/active/model.json` ตอบ `404` แต่ client จับ error แบบเงียบ ๆ (fallback) severity คำนวณจาก EAR/MAR เพียงอย่างเดียว ไม่ crash (อ้างอิง TC-2.5-02)

**Postcondition:**

- ทุกครั้งที่ severity เปลี่ยนแปลง มี event record ใหม่ในตาราง `events` พร้อม `trip_id`, `severity`, `ear_value`, `mar_value`, timestamp
- คนขับได้รับการแจ้งเตือน (UC-4) และ/หรือ event ถูก broadcast ไปยัง control-center (UC-5/UC-6) ถ้า severity ≥ warn

**Related REQ-ID:** REQ-2.1, REQ-2.2, REQ-2.3, REQ-2.5, REQ-2.6, REQ-3.4

**⚠️ ช่องว่างสำคัญ:** REQ-2.4 (head pose / การตรวจจับมุมก้ม-เอียงศีรษะ) **ยังไม่ implement เลย (❌)** — ฟิลด์ `head_pose_value` ในตาราง `events` มีอยู่ใน schema แต่เป็นค่าว่างเสมอ ไม่เคยถูกคำนวณหรือส่งค่าจริง เป็นผลให้ REQ-2.6 (จำแนก severity) มีสถานะ **⚠️ ทำบางส่วน** เพราะรวมเฉพาะสัญญาณ EAR+MAR (+rule model เสริม) เท่านั้น ไม่ได้รวม head pose ตามที่ FR-2.5 ใน SRS.md ระบุไว้ว่าต้องรวมทั้ง 3 สัญญาณ ดู [requirement.md บรรทัด 135, 172](../_Documents/requirement.md)

---

### UC-4 รับการแจ้งเตือน

| หัวข้อ | รายละเอียด |
| --- | --- |
| **UC ID** | UC-4 |
| **ชื่อ** | รับการแจ้งเตือน (Receive Alert) |
| **Actor** | Driver |
| **Precondition** | คนขับอยู่ในทริป active และ System (UC-3) ตรวจพบ severity ≥ `warn` |

**Main Flow:**

1. เมื่อ severity เปลี่ยนเป็น `warn` (trigger จาก UC-3 ขั้นตอน 6) → client เล่นเสียง beep ทันทีผ่าน Web Audio API (`AudioContext` + `OscillatorNode`, รูปแบบ WARN_PATTERN) โดยมี cooldown 4000ms ก่อนเล่นซ้ำรอบถัดไปถ้า severity ยังเป็น warn ต่อเนื่อง (อ้างอิง TC-3.1-01)
2. ถ้า severity ขึ้นเป็น `critical` → เล่นเสียง beep รูปแบบ CRITICAL_PATTERN ที่เข้มข้นกว่า (cooldown สั้นกว่า 1500ms เล่นถี่กว่า warn) (อ้างอิง TC-3.1-02)
3. คนขับได้ยินเสียงเตือนและปรับพฤติกรรม (ลืมตา นั่งตัวตรง หยุดพัก) — ถ้า severity กลับสู่ normal ระบบหยุดเล่นเสียง

**Alternative/Exception Flow:**

- **A1 — ได้รับข้อความจาก operator:** ถ้า operator ส่งข้อความกลับผ่าน UC-6 → driver-client รับผ่าน `WS /api/ws/driver` (`useDriverMessageSocket.ts`) แล้วเล่นเสียง beep รูปแบบ OPERATOR_MESSAGE_PATTERN แยกต่างหากพร้อมแสดงข้อความบนหน้าจอ

**Postcondition:**

- คนขับรับรู้ว่าระบบตรวจพบสัญญาณผิดปกติ (ไม่มีการเปลี่ยนแปลงข้อมูลถาวรใน use case นี้ นอกจากที่บันทึกไปแล้วใน UC-3)

**Related REQ-ID:** REQ-3.1

**⚠️ หมายเหตุความแตกต่างจาก spec เดิม (ไม่ใช่ช่องว่างที่ยังไม่ทำ):** FR-3.1 ใน SRS.md ระบุให้ใช้ **Web Speech API** เล่นเสียงพูดที่ปรับข้อความตามระดับความรุนแรง (เช่น warn: "โปรดตรวจสอบตัวเอง", critical: "หยุดพักทันที") แต่ implement จริงเปลี่ยนเป็น **เสียง beep ผ่าน Web Audio API** (`driver-client/src/lib/beep.ts`) แทน — เป็นการตัดสินใจเปลี่ยนแบบตั้งใจ (ระบุไว้ใน [SRS.md revision 2.1 บรรทัด 17](../_Documents/SRS.md) และ [requirement.md บรรทัด 139](../_Documents/requirement.md)) **ไม่ใช่งานค้าง** จึงมีสถานะ ⚠️ แม้ทำงานได้ครบตามจุดประสงค์ (แจ้งเตือนคนขับด้วยเสียง)

---

### UC-5 มอนิเตอร์ fleet

| หัวข้อ | รายละเอียด |
| --- | --- |
| **UC ID** | UC-5 |
| **ชื่อ** | มอนิเตอร์ fleet (Monitor Fleet) |
| **Actor** | Control Center Operator |
| **Precondition** | Operator login เข้าสู่ระบบ control-center แล้ว (มี JWT token บทบาท operator/admin) |

**Main Flow:**

1. Operator เปิดหน้า dashboard หลัก (`DriverGrid.tsx`) → client subscribe `WS /api/ws/control-center` ด้วย JWT ผ่าน query param
2. Dashboard แสดงคนขับทุกคนที่กำลัง active เป็น grid/card พร้อมสีตามระดับความเสี่ยงล่าสุด (เขียว = ปกติ, เหลือง = watch/warn, แดง = critical)
3. เมื่อคนขับคนใดมี severity เปลี่ยนแปลง (จาก UC-3 ที่ส่ง `POST /api/events` แล้ว backend broadcast ต่อ) → การ์ดของคนขับนั้นอัปเดตสี/สถานะ**ทันทีแบบ real-time โดยไม่ต้อง refresh หน้า** — วัด latency จริงจาก driver ส่ง event ถึง control-center ได้รับผ่าน WebSocket เฉลี่ย ~1063ms
4. Operator คลิกที่การ์ดคนขับคนใดคนหนึ่ง → เข้าหน้า `DriverDetail.tsx` เห็นประวัติเหตุการณ์ของทริปปัจจุบัน + ข้อมูลทริป (เวลาเริ่ม, จำนวนเหตุการณ์สะสม, มี pagination หน้าละ 10 รายการ)
5. เมื่อคนขับกด "จบทริป" การ์ดของคนขับนั้นหายไปจาก active grid โดยอัตโนมัติ ไม่ต้อง refresh

**Alternative/Exception Flow:**

- **A1 — ไม่มีคนขับ online เลย:** dashboard แสดง empty state ที่สื่อความหมายชัดเจนว่ายังไม่มีคนขับ online ไม่ใช่หน้าว่างเปล่า (อ้างอิง TC-4.1-02)
- **A2 — คนขับยังไม่มีเหตุการณ์ในทริปปัจจุบัน:** หน้า DriverDetail แสดงข้อความ "ยังไม่มีเหตุการณ์" ไม่ใช่ error (อ้างอิง TC-4.3-02)
- **A3 — WebSocket หลุดการเชื่อมต่อ:** client มี auto-reconnect แบบ exponential backoff (1s→2s→4s→...สูงสุด 15s) พร้อมตัวบ่งชี้สถานะ "เชื่อมต่อแล้ว/กำลังเชื่อมต่อใหม่" ให้ operator เห็นระหว่างที่ retry ทดสอบจริงด้วยการ kill backend process แล้วเปิดกลับมา client reconnect เองได้ (อ้างอิง TC-4.4-01)

**Postcondition:**

- Operator มองเห็นสถานะคนขับทุกคนแบบ real-time สามารถระบุคนขับที่ต้องการความช่วยเหลือได้ทันที นำไปสู่ UC-6

**Related REQ-ID:** REQ-4.1, REQ-4.2, REQ-4.3, REQ-4.4

---

### UC-6 ตอบสนองเหตุการณ์วิกฤต

| หัวข้อ | รายละเอียด |
| --- | --- |
| **UC ID** | UC-6 |
| **ชื่อ** | ตอบสนองเหตุการณ์วิกฤต (Respond to Critical Event) |
| **Actor** | Control Center Operator |
| **Precondition** | Operator เห็น event ระดับ warn ขึ้นไปของคนขับคนใดคนหนึ่งบน dashboard (มาจาก UC-5) |

**Main Flow:**

1. Operator เห็นการ์ดคนขับเปลี่ยนสีเป็นเหลือง/แดงบน dashboard (จาก UC-5) → คลิกเข้าหน้า `DriverDetail.tsx` ของคนขับคนนั้น
2. Operator พิมพ์ข้อความ (เช่น "โปรดหยุดพักรถ 10 นาที") และเลือกระดับความสำคัญ (info/warn/critical) → กดปุ่มส่ง
3. Client เรียก `POST /api/drivers/{id}/message` → backend ตรวจสอบว่ามี WebSocket connection ของคนขับคนนั้นค้างอยู่หรือไม่ (`DriverConnectionManager`, ผูกด้วย driver_id กันคนขับปลอม subscribe แทนคนอื่น)
4. ถ้าคนขับ online → backend push ข้อความผ่าน `WS /api/ws/driver` ไปยังคนขับที่ระบุทันที → ตอบ `delivered: true` กลับมาที่ operator (เข้าสู่ UC-4 ฝั่งคนขับ — ได้ยินเสียงแจ้งข้อความ)

**Alternative/Exception Flow:**

- **A1 — คนขับ offline:** ถ้าคนขับปิดแอป/ไม่ได้ login (ไม่มี WS connection ค้างอยู่) → `POST /api/drivers/{id}/message` ตอบ `delivered: false` และ UI ฝั่ง operator ต้องแสดงชัดเจนว่า**ส่งไม่สำเร็จ** ไม่ใช่แสดงว่าสำเร็จทั้งที่ยังไม่ถึง (อ้างอิง TC-3.3-02)
- **A2 — Sequence เต็มรูปแบบ (อ้างอิงจาก SRS.md § 6.1):** Driver Client → `POST /api/drivers/{id}/face/verify` → 200 OK → `POST /api/trips/start` → 201 → ตรวจจับ EAR/MAR ทุกเฟรม → เมื่อ severity เปลี่ยน → `POST /api/events` → Backend บันทึก DB → broadcast `WS /api/ws/control-center` → Control Center แสดง alert สีแดง → Operator กดส่งข้อความกลับ → `WS /api/ws/driver` → Driver Client รับข้อความ → เล่นเสียง beep แจ้งเตือน — **endpoint ที่ระบุใน spec ตั้งต้น `WS /ws/detection/{trip_id}` ไม่มีอยู่จริงในโค้ด** driver ส่ง event ผ่าน REST (`POST /api/events`) แทน แล้ว backend broadcast ต่อทันทีผ่าน WebSocket (ดู [SRS.md บรรทัด 17-19, 229, 280](../_Documents/SRS.md))

**Postcondition:**

- ข้อความถูกส่งถึงคนขับสำเร็จ (หรือ operator ทราบว่าส่งไม่สำเร็จเพราะคนขับ offline) — ไม่มีการบันทึกข้อความจาก operator ลงตารางถาวรแยกต่างหาก (ส่งผ่าน WebSocket แบบ fire-and-forward เท่านั้น)

**Related REQ-ID:** REQ-3.2, REQ-3.3, REQ-3.4, REQ-7.1 (latency ≤ 2 วินาที)

---

### UC-7 ดูรายงานย้อนหลัง

| หัวข้อ | รายละเอียด |
| --- | --- |
| **UC ID** | UC-7 |
| **ชื่อ** | ดูรายงานย้อนหลัง (View Historical Reports) |
| **Actor** | Admin / Control Center Operator |
| **Precondition** | ผู้ใช้ login ด้วยบทบาท admin หรือ operator แล้ว มีข้อมูลทริป/เหตุการณ์อยู่ในระบบ (จาก UC-2/UC-3 ที่เกิดขึ้นมาก่อนหน้า) |

**Main Flow:**

1. ผู้ใช้เปิดหน้า `/reports` (`ReportsView.tsx`) → client เรียก `GET /api/reports/drivers/summary`
2. ระบบแสดงตารางสรุปสถิติรายคนขับ: จำนวนทริป, จำนวนเหตุการณ์ทั้งหมด, แยกตาม watch/warn/critical count ต่อคนขับ (ใช้ LEFT JOIN เพื่อให้คนขับที่ยังไม่เคยมีทริปแสดงเป็น 0 แทนที่จะเป็น error/ค่าว่าง)
3. ผู้ใช้ตั้งตัวกรอง (filter) ตามช่วงเวลา/คนขับ/ระดับความรุนแรง → client เรียก `GET /api/events?driver_id=&severity=&date_from=&date_to=` (จำกัดเฉพาะ role operator/admin)
4. ผลลัพธ์ filter แสดงเฉพาะ event ที่ตรงเงื่อนไขทั้งหมด
5. ผู้ใช้กดปุ่ม export CSV → `GET /api/reports/events.csv` ดาวน์โหลดไฟล์ `driveguard-events.csv`
6. ผู้ใช้กดปุ่ม export PDF → `GET /api/reports/drivers/summary.pdf` ดาวน์โหลดไฟล์ `driveguard-driver-summary.pdf` (ใช้ reportlab พร้อมฟอนต์ Noto Sans Thai bundle เอง เพื่อ render ชื่อคนขับภาษาไทยได้ถูกต้อง ไม่เป็นกล่องสี่เหลี่ยม)
7. ผู้ใช้คลิกเข้าดูรายละเอียดคนขับรายคน (`DriverDetail.tsx`) → client เรียก `GET /api/reports/drivers/{driver_id}/history?days=14` เพิ่มเติมจากข้อมูลทริป/เหตุการณ์ที่มีอยู่แล้ว → หน้าจอแสดงส่วน "สรุปรายวันย้อนหลัง 14 วัน" ได้แก่การ์ดเปรียบเทียบวันนี้กับเมื่อวาน (จำนวนเหตุการณ์รวมพร้อม badge ▲/▼, จำนวน Watch/Warn/Critical ของวันนี้) และตารางแสดงผลรายวันย้อนหลังทั้ง 14 วัน (คอลัมน์ วันที่, ทริป, เหตุการณ์รวม, Watch, Warn, Critical) เรียงจากวันล่าสุดไปเก่าสุด — endpoint ฝั่ง backend รองรับพารามิเตอร์ `days` ได้ตั้งแต่ 1-90 วัน แต่ UI ปัจจุบันตรึงค่าไว้ที่ 14 วันเสมอ (ค่าคงที่ `HISTORY_DAYS = 14` ใน `DriverDetail.tsx`) ยังไม่มีช่องทางให้ผู้ใช้ปรับช่วงเวลาเอง

**Alternative/Exception Flow:**

- **A1 — คนขับที่ยังไม่เคยมีทริปเลย:** แถวสรุปแสดง `trip_count = 0, event_count = 0` ไม่ error ไม่ใช่ค่าว่างที่ทำให้ตารางพัง (อ้างอิง TC-5.2-02)
- **A2 — Filter แล้วไม่มีผลลัพธ์:** แสดง empty state ("ไม่พบเหตุการณ์ตามเงื่อนไข") ไม่ใช่ error หรือหน้าโหลดค้าง (อ้างอิง TC-5.3-02)
- **A3 — [Security] Driver พยายามเรียก `GET /api/events` ข้าม driver คนอื่น:** ถ้า role เป็น driver (ไม่ใช่ operator/admin) → `403` "ต้องมีสิทธิ์ admin หรือ operator" (แก้ไขช่องโหว่เดิมที่ทุก role login แล้วเรียกได้ — ดู REQ-7.4 v2.7 ใน requirement.md)

**Postcondition:**

- ผู้ใช้ได้ข้อมูลสถิติ/ประวัติเหตุการณ์ที่ต้องการ หรือได้ไฟล์ CSV/PDF ที่ดาวน์โหลดสำเร็จ ไม่มีการเปลี่ยนแปลงข้อมูลในระบบ (read-only use case)

**Related REQ-ID:** REQ-5.2, REQ-5.3, REQ-5.4

**หมายเหตุขอบเขต:** [SRS.md § 6](../_Documents/SRS.md) ระบุ FR ที่เกี่ยวข้องกับ UC-7 ไว้เพียง FR-5.2/FR-5.3 (สรุปสถิติ + filter) แต่ REQ-5.4 (export CSV/PDF) ก็ implement และมี UI รองรับครบแล้วเช่นกัน (`ReportsView.tsx`) จึงรวมไว้ใน Main Flow ของเอกสารนี้เพื่อความครบถ้วน แม้ตาราง Use Case สรุปเดิมใน SRS จะไม่ได้ระบุ FR-5.4 ไว้ก็ตาม นอกจากนี้ endpoint `GET /api/reports/drivers/{driver_id}/history` (ดูรายละเอียดย้อนหลังรายวันของคนขับรายคนใน `DriverDetail.tsx`) เป็นความสามารถที่เพิ่มเข้ามาภายหลังเช่นกัน ไม่ปรากฏใน FR/REQ เดิมของ SRS.md/requirement.md แต่ implement และใช้งานได้ครบแล้ว

---

### UC-8 อัปโหลด/จัดการ Rule Model

| หัวข้อ | รายละเอียด |
| --- | --- |
| **UC ID** | UC-8 |
| **ชื่อ** | อัปโหลด/จัดการ Rule Model (Manage Rule Models) |
| **Actor** | Admin |
| **Precondition** | Admin login แล้ว มีไฟล์โมเดล TFJS ที่ export จาก Google Teachable Machine (`model.json` + `weights.bin`) |

**Main Flow:**

1. Admin เปิดหน้า `/rule-models` (`RuleModelManager.tsx`) → กรอกชื่อโมเดล → เลือกไฟล์ `model.json` และ `weights.bin` → กดปุ่ม "อัปโหลด"
2. Client ส่ง multipart form ไปที่ `POST /api/rule-models` → backend เรียก `_validate_model_json()`/`_validate_weights()` ตรวจสอบเนื้อหาไฟล์จริง (parse JSON ได้จริง + ต้องมีฟิลด์ `modelTopology`/`weightsManifest`, จำกัดขนาด `model.json` ≤ 2MB และ `weights.bin` ≤ 50MB)
3. ผ่านการ validate → backend เก็บเป็น blob ใน PostgreSQL (คอลัมน์ `model_json`/`weights_bin` ชนิด Text/LargeBinary แทน filesystem path เพราะ container บน Render เป็น ephemeral disk) → ตอบ `201`
4. โมเดลปรากฏใน list ทันที (`is_active: false` เป็นค่าเริ่มต้น)
5. Admin กดปุ่ม "เปิดใช้งาน" ที่โมเดลที่ต้องการ → `POST /api/rule-models/{id}/activate` → backend ตั้ง `is_active: true` ให้โมเดลนี้ และ**ปิดโมเดลอื่นที่เคย active อยู่โดยอัตโนมัติ** (มีได้แค่ 1 ตัว active พร้อมกันเสมอ)
6. Driver-client ที่กำลังอยู่ในทริป (UC-3) โหลดโมเดลนี้มารัน inference ผ่าน custom TFJS IOHandler ที่แนบ JWT header ได้ (`useRuleModel.ts` — เขียนขึ้นเองเพราะ `tf.loadLayersModel(url)` แบบ string ไม่รองรับ custom header ที่ endpoint ต้อง login ก่อนโหลด)

**Alternative/Exception Flow:**

- **A1 — ไฟล์ขนาดเกินกำหนด:** `model.json` > 2MB หรือ `weights.bin` > 50MB → `400` พร้อมข้อความระบุขนาดที่เกิน ปฏิเสธก่อน upload เสร็จสมบูรณ์ (อ้างอิง TC-6.1-02, TC-6.1-03)
- **A2 — model.json ไม่ใช่ JSON ที่ถูกต้อง:** parse ไม่สำเร็จ → `400` "model.json ไม่ใช่ไฟล์ JSON ที่ถูกต้อง (parse ไม่สำเร็จ)" (อ้างอิง TC-6.2-01)
- **A3 — model.json ขาดฟิลด์ที่จำเป็น:** JSON ถูกต้องแต่ไม่มี `modelTopology` หรือ `weightsManifest` ผิดรูปแบบ → `400` ระบุฟิลด์ที่ขาด — ยืนยันว่าระบบตรวจ**เนื้อหาไฟล์จริง** ไม่ใช่แค่ชื่อไฟล์ (อ้างอิง TC-6.2-02, TC-6.2-03)
- **A4 — weights.bin ว่างเปล่า (0 byte):** `400` "ไฟล์ weights ว่างเปล่า" (อ้างอิง TC-6.2-04)
- **A5 — ปิดใช้งานโมเดลที่กำลังถูกใช้อยู่ในทริป active:** admin กด "ปิดใช้งาน" ระหว่างที่ driver-client กำลังรัน inference ด้วยโมเดลนั้นอยู่ → driver-client ไม่ crash/error ทันที ทริปดำเนินต่อโดย fallback เหลือ EAR/MAR (โมเดลที่โหลดค้างใน memory อาจยังทำงานต่อจนจบ session หรือ predict ครั้งถัดไปล้มเหลวแบบเงียบ ไม่กระทบ core detection) (อ้างอิง TC-6.3-03)

**Postcondition:**

- มีโมเดลใหม่ในตาราง `rule_models` พร้อม flag `is_active` ที่ถูกต้อง มีได้สูงสุด 1 โมเดล active พร้อมกันเสมอ
- Driver-client ที่เริ่มทริปใหม่หลังจากนี้จะใช้โมเดลที่ active อยู่ (ถ้ามี) ประกอบการจำแนก severity ใน UC-3

**Related REQ-ID:** REQ-2.5, REQ-6.1, REQ-6.2, REQ-6.3

---

### UC-9 ลบข้อมูลใบหน้า (Right to be Forgotten)

| หัวข้อ | รายละเอียด |
| --- | --- |
| **UC ID** | UC-9 |
| **ชื่อ** | ลบข้อมูลใบหน้าตามคำขอ (Delete Face Data / Right to be Forgotten) |
| **Actor** | Admin |
| **Precondition** | คนขับมี face embedding ลงทะเบียนอยู่แล้ว (จาก UC-1) และร้องขอให้ลบข้อมูลใบหน้าของตน |

**Main Flow:**

1. Admin เปิด `DriverManager.tsx` → หาแถวคนขับที่ต้องการลบข้อมูลใบหน้า → กดปุ่ม "ลบใบหน้า" → ยืนยัน
2. Client เรียก `DELETE /api/drivers/{id}/face` → backend ลบเฉพาะ record ในตาราง `face_embeddings` โดย**ไม่ลบ driver record ทั้งหมด** (ลบแบบถาวร ไม่ใช่ soft-delete ที่ยังค้นหาเจอ)
3. ตอบ `204` และ `GET /api/drivers/{id}` คืนค่า `has_face_embedding: false`
4. ครั้งถัดไปที่คนขับคนนั้น login แล้วกด "เริ่มทริป" (UC-2) ระบบจะ**ข้าม**ขั้นตอน FaceVerifyScreen ไปเลย (ไม่มี embedding ให้ verify) — ทริปเริ่มได้ทันทีด้วยการ login ปกติ

**Alternative/Exception Flow:**

- **A1 — ลบซ้ำ (ไม่มีอะไรให้ลบ):** เรียก `DELETE /api/drivers/{id}/face` ซ้ำอีกครั้งหลังลบไปแล้ว → `404` "ไม่พบข้อมูลใบหน้าของคนขับรายนี้" (อ้างอิง TC-1.5-02)
- **A2 — ยืนยันด้วยใบหน้าเดิมหลังลบแล้วต้องไม่ผ่าน:** ถ้ามีใครพยายามเรียก `POST /api/drivers/{id}/face/verify` ด้วยใบหน้าเดิมที่เคยลงทะเบียน (embedding ถูกลบไปแล้ว) → ตอบ `matched: false, distance: null` (ไม่มี stored embedding ให้เทียบ) — ไม่ error 500 ตอบเป็น "ไม่ตรง" อย่างสุภาพ (อ้างอิง TC-1.5-03)

**Postcondition:**

- ไม่มี record ใน `face_embeddings` ผูกกับ driver_id นั้นอีกต่อไป คนขับยังคง login ได้ปกติด้วย email/password แต่ไม่มีขั้น face verification อีกจนกว่าจะมีการลงทะเบียนใหม่ (กลับไป UC-1)

**Related REQ-ID:** REQ-1.5, NFR-9 (PDPA compliance)

---

## 5. ช่องว่างที่ไม่มี Use Case รองรับ

⚠️ มี requirement 1 ข้อที่ระบุไว้ใน [SRS.md FR-2.6](../_Documents/SRS.md) และ [requirement.md REQ-2.7](../_Documents/requirement.md) — **Liveness Check** (ตรวจจับการกระพริบตาเพื่อยืนยันว่าเป็นคนจริงหน้ากล้อง ป้องกันการหลอกด้วยภาพนิ่ง/รูปถ่าย) — **ที่ไม่ implement เลย (❌) และไม่มี use case ใดในเอกสารนี้ครอบคลุมโดยตรง** เพราะ flow การยืนยันตัวตนจริงใน UC-2 เทียบ descriptor จากภาพนิ่งเฟรมเดียวเท่านั้น ไม่มีการตรวจความเคลื่อนไหว/การกระพริบตาแต่อย่างใด

- ไม่มี test case ใน test-plan.md สำหรับ REQ-2.7 (ระบุไว้ชัดใน [test-plan.md § 6 Traceability Matrix](../_Documents/test-plan.md) ว่า "ยังไม่ implement — ไม่มี test case")
- หากมีการ implement liveness check ในอนาคต ควรเพิ่มเป็น extend ของ UC-2 (ขั้นตอนเสริมก่อนขั้นตอนที่ 5) ไม่ใช่ use case แยกใหม่ เนื่องจากเป็นส่วนหนึ่งของกระบวนการยืนยันตัวตนเดียวกัน

นอกจากนี้ REQ-2.4 (head pose) ที่ระบุไว้ใน [UC-3 หมายเหตุ](#uc-3-ตรวจจับความง่วงระหว่างขับ) ด้านบน ก็เป็นช่องว่างเชิง requirement ภายใน use case ที่มีอยู่แล้ว (ไม่ใช่ use case ที่หายไปทั้งหมด) — สรุปคือ ระบบไม่มีช่องว่างระดับ use case ที่เป็น P0 เหลืออยู่ ช่องว่างทั้งหมดอยู่ในระดับ requirement ย่อยภายใน use case ที่มีอยู่แล้ว (UC-2 สำหรับ liveness, UC-3 สำหรับ head pose)
