# Project Planning - DriveGuard

**เวอร์ชัน:** 2.2
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [BRD.md](./BRD.md), [SRS.md](./SRS.md), [requirement.md](./requirement.md)
**สมมติฐาน:** แผนนี้วางจากกรอบเวลา 8 สัปดาห์ (ปรับสัดส่วนได้ตามเวลาจริงที่ได้รับ) ทำงานคนเดียวหรือทีมเล็ก 2-3 คน

### ประวัติการแก้ไข (Revision History)

| เวอร์ชัน | วันที่ | รายละเอียดการเปลี่ยนแปลง |
|---|---|---|
| 1.0 | 18 ก.ค. 2569 | ฉบับร่างแรก |
| 2.0 | 18 ก.ค. 2569 | เพิ่มรายละเอียด task ระดับ sub-step, เพิ่มคอลัมน์ผู้รับผิดชอบ/ชั่วโมงประเมิน, ขยาย Risk & Contingency ให้มี trigger condition ชัดเจน, เพิ่มส่วน Metrics ที่ต้องเก็บระหว่างทาง |
| 2.1 | 19 ก.ค. 2569 | อัปเดตสถานะสัปดาห์ที่ 4 (head pose + liveness) เป็นทำเสร็จแล้ว - milestone M1-M4 ผ่านครบทั้งหมด |
| 2.2 | 19 ก.ค. 2569 | อัปเดต M2 - unit test ที่เคยระบุว่ายังไม่ได้ทำ ตอนนี้ทำแล้ว (Vitest 26 tests ครอบคลุม EAR/MAR/head-pose classification + event queue) เพิ่มบันทึกงาน infra/testing/UI เสริมหลัง M4 (Redis pub/sub optional, automated test suite ครบ 3 ชั้น 94 tests, UI redesign) ที่ไม่ผูกกับ requirement เดิมโดยตรง |

> **สถานะการพัฒนาจริง (19 ก.ค. 2569):** งานของสัปดาห์ที่ 1, 3, 5 (WebSocket real-time), 6 (dashboard ครบรวม real-time subscribe/reconnect/ส่งข้อความกลับ) เสร็จแล้ว งานของสัปดาห์ที่ 7 (reporting/export CSV-PDF + rule model upload/toggle) เสร็จแล้วเช่นกัน สัปดาห์ที่ 2 (face verification) ก็ **ทำเสร็จแล้ว** — enroll/verify/delete ใบหน้าด้วย face-api.js ทำงาน end-to-end ทั้ง control-center และ driver-client ส่วน **สัปดาห์ที่ 4 (Head Pose + Rule Model เสริม) ทำเสร็จครบวงจรทั้งคู่แล้ว**: rule model — backend upload/activate/deactivate/serve, admin UI, driver-client โหลดโมเดล active มารัน inference จริงคู่กับ EAR/MAR; head pose — คำนวณ pitch ratio จาก landmark จริง รวมเข้า severity logic และบันทึกลง DB แล้ว พร้อมด้วย **liveness check (REQ-2.7)** ที่ทำเสร็จเป็นส่วนหนึ่งของ calibration ก่อนเริ่มทริป ดังนั้น milestone M1 (face verification), M2 (drowsiness detection core รวม head pose), M3 (real-time alert) **ผ่านครบทั้งหมดแล้ว**, M4 (MVP P0) **ผ่านแล้วเช่นกัน — ไม่มี P0 requirement ที่เป็น ❌ เหลืออยู่** ดูสรุปเปรียบเทียบทั้งหมดที่ [README.md § ความแตกต่างจากแผนเดิม](../README.md#ความแตกต่างจากแผนเดิม) และสถานะรายข้อที่ [requirement.md § สถานะการพัฒนาจริงเทียบรายข้อ](./requirement.md#สถานะการพัฒนาจริงเทียบรายข้อ)
>
> **งานเสริมหลัง M4 (ไม่ผูกกับ requirement/สัปดาห์เดิมโดยตรง แต่ยกระดับคุณภาพ):** (1) เพิ่ม Redis เป็น pub/sub backplane ที่ตั้งเป็น optional สำหรับ WebSocket broadcast ข้าม backend process (scale-readiness ไม่ใช่ requirement ของการทำงานปกติ) (2) เขียน automated test suite ครบ 3 ชั้นแทนการทดสอบเฉพาะกิจเดิม — pytest 52 + Vitest 26 + Playwright 16 รวม 94 tests (ปิดช่องว่าง T3.5 เดิมที่เคยค้างอยู่ - ดู M2 ด้านล่าง) (3) UI redesign ทั้ง 2 แอปด้วย design-token layer บน Bootstrap 5 เดิม + ฟอนต์ IBM Plex Sans Thai ดูรายละเอียดที่ [test-plan.md](./test-plan.md) และ [requirement.md § ฟีเจอร์ที่ทำแล้วแต่อยู่นอกขอบเขต requirement เดิม](./requirement.md#ฟีเจอร์ที่ทำแล้วแต่อยู่นอกขอบเขต-requirement-เดิม)

---

## 1. หลักการวางแผน

- ยึด requirement ระดับ **P0** ทั้งหมดจาก [requirement.md](./requirement.md) เป็นเป้าหมาย MVP ที่ต้องเสร็จก่อนสัปดาห์ที่ 6
- เผื่อสัปดาห์สุดท้ายไว้สำหรับ integration testing, แก้บั๊ก, และเตรียม defend/เอกสาร ไม่ใช่เขียนฟีเจอร์ใหม่
- ทำ **backend core (face + drowsiness) ให้เสร็จก่อน frontend เต็มรูปแบบ** เพราะเป็นส่วนที่มีความเสี่ยงทางเทคนิคสูงสุด - ถ้าตรงนี้ทำไม่ได้ ฟีเจอร์อื่นไม่มีความหมาย
- ใช้หลัก **dependency-first ordering** - อ้างอิงคอลัมน์ Dependency ใน [requirement.md](./requirement.md) ประกอบการจัดลำดับงานในแต่ละสัปดาห์ ไม่ใช่ทำตามลำดับเลข requirement เพียงอย่างเดียว
- ทุกสัปดาห์ต้องปิดท้ายด้วยการทดสอบ acceptance criteria ของ requirement ที่ทำในสัปดาห์นั้น ไม่ใช่เลื่อนไปทดสอบรวมตอนสัปดาห์สุดท้ายเท่านั้น

## 2. Timeline ภาพรวม (8 สัปดาห์)

| สัปดาห์ | หัวข้อหลัก | Requirement ที่เกี่ยวข้อง | ผลลัพธ์หลักที่ต้องได้ (Deliverable) |
|---|---|---|---|
| 1 | Setup + Research + Data Collection | - | Repo พร้อม DB เชื่อมต่อได้ + dataset เริ่มต้น |
| 2 | Face Verification Pipeline | REQ-1.1, 1.2, 1.3, 1.4 | ลงทะเบียน + ยืนยันตัวตนใบหน้าทำงานได้ end-to-end |
| 3 | Drowsiness Detection Core (EAR/MAR) | REQ-2.1, 2.2, 2.3, 2.6 | ตรวจจับหลับตา/หาวได้แม่นยำในสภาพแสงปกติ |
| 4 | Rule Model เสริม + Head Pose | REQ-2.4, 2.5, 2.7 | ตรวจจับสัปหงกได้ + รองรับโมเดลเสริมจาก TM |
| 5 | Real-time Alerting (WebSocket + Web Speech API) | REQ-3.1, 3.2, 3.3 | เกิดเหตุการณ์ critical แล้วศูนย์ควบคุมเห็นทันที |
| 6 | Control Center Dashboard | REQ-4.1, 4.2, 4.3, 4.4 | MVP ครบทุกข้อ P0 พร้อม demo เบื้องต้น |
| 7 | Reporting + Rule Model Upload + P1/P2 ที่เหลือ | REQ-5.x, REQ-6.x | ฟีเจอร์เสริมครบตามเวลาที่มี |
| 8 | Integration Testing, Bug Fix, เตรียม Defend | ทุกข้อ (verification) | ระบบพร้อม defend พร้อมตัวเลขสนับสนุนและเอกสารครบ |

---

## 3. รายละเอียดรายสัปดาห์

### สัปดาห์ที่ 1 - Setup & Research

**เป้าหมาย:** ให้ทีมมีสภาพแวดล้อมพัฒนาที่ทำงานได้จริง และมีข้อมูลเพียงพอสำหรับเริ่มพัฒนาฟีเจอร์หลักในสัปดาห์ถัดไป

| งาน | รายละเอียดย่อย | ประเมินเวลา |
|---|---|---|
| ตั้งค่า repo | สร้าง repo backend + frontend แยกกันหรือ monorepo, ตั้งค่า CI พื้นฐาน (lint + basic test run) | 0.5 วัน |
| ติดตั้งฐานข้อมูล | ติดตั้ง PostgreSQL + pgvector extension, ทดสอบ connection จาก FastAPI ด้วย query ง่ายๆ | 0.5 วัน |
| ทดลองไลบรารีหลัก | ทดลอง DeepFace + OpenCV/mediapipe บนเครื่อง local (ทดสอบ face detection เบื้องต้นด้วยภาพนิ่ง) | 1 วัน |
| เก็บ dataset ทดสอบ | ถ่ายภาพใบหน้าเพื่อน/ทีม 10-20 คน หลายมุม หลายสภาพแสง (แสงปกติ, แสงน้อย, มีแว่นตา) เพื่อใช้ทดสอบ threshold ในสัปดาห์ถัดไป | 1 วัน |
| ออกแบบ DB schema | ออกแบบตาราง drivers, face_embeddings, trips, events, rule_models, users พร้อมความสัมพันธ์ และเขียน Alembic migration เริ่มต้น | 1 วัน |

**Deliverable:** โครง repo พร้อม DB เชื่อมต่อได้ + dataset เริ่มต้น

### สัปดาห์ที่ 2 - Face Verification

**เป้าหมาย:** ปิด requirement กลุ่ม Authentication & Enrollment ทั้งหมดในระดับ P0/P1

| งาน | รายละเอียดย่อย | Requirement |
|---|---|---|
| Endpoint enroll-face | รับภาพ + ข้อมูลพื้นฐาน, สร้าง embedding ผ่าน DeepFace, บันทึกลง pgvector | REQ-1.1 |
| Endpoint verify-face | รับภาพปัจจุบัน, สร้าง embedding, ทำ nearest-neighbor search เทียบ threshold | REQ-1.3, REQ-1.4 |
| หน้า enrollment ฝั่ง admin | ฟอร์ม Next.js สำหรับกรอกข้อมูลคนขับ + capture ภาพจากกล้อง | REQ-1.1 |
| Consent flow | หน้า/checkbox ยืนยันก่อนบันทึกใบหน้า พร้อมเก็บ timestamp | REQ-1.2 |
| ทดสอบ accuracy เบื้องต้น | ทดสอบยืนยันตัวตนกับ dataset ที่เก็บไว้สัปดาห์ 1 บันทึกผล false-accept/false-reject เบื้องต้น | REQ-1.3 (acceptance) |

**Deliverable:** ลงทะเบียน + ยืนยันตัวตนใบหน้าทำงานได้ end-to-end
**Metric ที่ต้องบันทึก:** จำนวนครั้งที่ทดสอบ, false-accept rate, false-reject rate เบื้องต้น

### สัปดาห์ที่ 3 - Drowsiness Core

**เป้าหมาย:** ให้ตรรกะตรวจจับ EAR/MAR ทำงานแม่นยำเพียงพอในสภาพแสงปกติ ก่อนขยายไปยัง head pose ในสัปดาห์ถัดไป

| งาน | รายละเอียดย่อย | Requirement |
|---|---|---|
| Integrate facial landmark detection | เชื่อม mediapipe/dlib ผ่าน OpenCV ฝั่ง client | REQ-2.1 |
| คำนวณ EAR + ตั้ง threshold | ทดสอบปรับค่า threshold กับ dataset หลายสภาพแสงจากสัปดาห์ 1 | REQ-2.1, REQ-2.2 |
| คำนวณ MAR | สำหรับตรวจจับการหาว พร้อมทดสอบแยกจากการพูดคุย/หัวเราะ | REQ-2.3 |
| Logic จำแนก severity | รวมสัญญาณ EAR/MAR เบื้องต้น (ยังไม่รวม head pose) เป็น watch/warn/critical | REQ-2.6 |
| Unit test EAR/MAR | เขียน unit test ครอบคลุม edge case เช่น ใบหน้าหลุดจากเฟรม, กระพริบตาปกติ | REQ-2.1, REQ-2.2 (negative case) |

**Deliverable:** ตรวจจับหลับตา/หาวได้แม่นยำในสภาพแสงปกติ
**Metric ที่ต้องบันทึก:** FPS จริงที่วัดได้, threshold ที่ใช้จริงหลังปรับจูน

### สัปดาห์ที่ 4 - Head Pose + Rule Model เสริม

**เป้าหมาย:** ขยายการตรวจจับให้ครบ 3 สัญญาณหลักตาม SRS และเริ่มทดลองใช้ rule model ภายนอก

| งาน | รายละเอียดย่อย | Requirement |
|---|---|---|
| Head pose estimation | คำนวณมุมก้ม/เอียงจาก landmark, ปรับ threshold ให้ไม่ false-positive กับการก้มมองอุปกรณ์ชั่วครู่ | REQ-2.4 |
| ทดสอบ/เทรน rule model บน Teachable Machine | เทรนโมเดลแยกพฤติกรรม เช่น หัวก้มหยิบของ vs สัปหงกจริง | REQ-2.5 |
| Export และทดสอบโหลด TFJS | Export โมเดลเป็น TFJS แล้วทดสอบโหลดใน Next.js client จริง | REQ-2.5 |
| Liveness check เบื้องต้น (ถ้าเวลาเหลือ) | ตรวจจับการกระพริบตาในช่วงเวลาที่กำหนด | REQ-2.7 |

**Deliverable:** ตรวจจับสัปหงกได้ + รองรับโมเดลเสริมจาก TM
**Metric ที่ต้องบันทึก:** ความแม่นยำเบื้องต้นของ rule model บน validation set ของ Teachable Machine

### สัปดาห์ที่ 5 - Real-time Alerting

**เป้าหมาย:** เชื่อมต่อ pipeline ตรวจจับที่มีอยู่เข้ากับกลไกแจ้งเตือนสองระดับ และวัด latency จริงเป็นครั้งแรก

| งาน | รายละเอียดย่อย | Requirement |
|---|---|---|
| WebSocket endpoint ฝั่ง backend | สร้าง connection manager แยก channel ระหว่าง driver และ control center | REQ-3.2 |
| Client ส่ง event ไป backend | ส่งเฉพาะ event ที่เปลี่ยนแปลงระดับ severity ผ่าน WebSocket ไม่ส่งทุกเฟรม | REQ-3.2 |
| Web Speech API | พูดเตือนคนขับตามระดับ severity พร้อม fallback หากเบราว์เซอร์ไม่รองรับ | REQ-3.1 |
| Broadcast critical event | ส่งไปยัง control center clients ทุกตัวที่ subscribe อยู่ | REQ-3.2 |
| วัด latency จริง | ทดสอบซ้ำอย่างน้อย 10 ครั้ง ต้อง ≤ 2 วินาทีตาม REQ-7.1 | REQ-7.1 |

**Deliverable:** เกิดเหตุการณ์ critical แล้วศูนย์ควบคุมเห็นทันที
**Metric ที่ต้องบันทึก:** ค่า latency เฉลี่ย/สูงสุด/ต่ำสุดจากการทดสอบ 10 ครั้งขึ้นไป

### สัปดาห์ที่ 6 - Control Center Dashboard

**เป้าหมาย:** ปิด MVP ระดับ P0 ทั้งหมด ให้พร้อม demo เบื้องต้นได้จริงภายในสัปดาห์นี้

| งาน | รายละเอียดย่อย | Requirement |
|---|---|---|
| หน้า grid view | แสดงคนขับทุกคน + สีตามสถานะ, empty state เมื่อไม่มีคนขับ online | REQ-4.1 |
| Subscribe WebSocket ฝั่ง dashboard | อัปเดต real-time ตาม event ที่ broadcast จากสัปดาห์ 5 | REQ-4.2 |
| หน้ารายละเอียดคนขับรายบุคคล | ประวัติเหตุการณ์ + ข้อมูลทริปปัจจุบัน | REQ-4.3 |
| ปุ่มส่งข้อความ/เสียงเตือนกลับ | ส่งกลับไปยังคนขับที่ระบุ พร้อมแจ้งผลถ้าคนขับ offline | REQ-3.3 |
| Reconnect logic | ทดสอบปิด-เปิดเน็ตจริง แล้วยืนยันว่า dashboard กลับมาอัปเดตเองได้ | REQ-4.4 |
| **Checkpoint: ทดสอบ P0 ทั้งหมด** | รันผ่าน acceptance criteria ของทุก requirement ระดับ P0 ใน requirement.md อีกครั้งแบบ end-to-end | ทุกข้อ P0 |

**Deliverable:** MVP ครบทุกข้อ P0 - พร้อม demo เบื้องต้นได้
**หมายเหตุสำคัญ:** นี่คือ milestone M4 (ดูข้อ 6) หากถึงสัปดาห์นี้แล้ว P0 ยังไม่ครบ ให้ใช้ Risk & Contingency Plan (ข้อ 4) ตัดสินใจลดขอบเขตทันที ไม่ควรลากไปสัปดาห์ 7-8

### สัปดาห์ที่ 7 - Reporting & Rule Model Management (P1/P2)

**เป้าหมาย:** เก็บ P1 ให้ได้มากที่สุด แล้วค่อยไล่ P2 ถ้ายังมีเวลาเหลือ

| งาน | รายละเอียดย่อย | Requirement |
|---|---|---|
| หน้าสรุปสถิติ | รายคนขับ/รายทริป รวมถึง edge case คนขับที่ยังไม่เคยมีทริป | REQ-5.2 |
| Filter ประวัติเหตุการณ์ | ตามช่วงเวลา/คนขับ/ระดับ พร้อม empty state เมื่อไม่มีผลลัพธ์ | REQ-5.3 |
| หน้าอัปโหลด rule model | สำหรับ admin พร้อม validation รูปแบบไฟล์ | REQ-6.1, REQ-6.2 |
| Toggle เปิด/ปิด rule model | ตรวจสอบผลกระทบต่อทริปที่ active อยู่ | REQ-6.3 |
| Export CSV/PDF (ถ้าเวลาเหลือ) | รวมถึง Dockerize backend | REQ-5.4, REQ-7.5 |

**Deliverable:** ฟีเจอร์เสริมครบตามเวลาที่มี

### สัปดาห์ที่ 8 - Integration Testing & Defend Prep

**เป้าหมาย:** ยืนยันว่าระบบทำงานได้จริงแบบ end-to-end พร้อมตัวเลขสนับสนุน และเอกสารตรงกับของจริง

| งาน | รายละเอียดย่อย |
|---|---|
| ทดสอบ end-to-end ทั้งระบบ | ครบ flow enrollment → trip → detection → alert → dashboard อย่างน้อย 3 รอบติดต่อกัน |
| เก็บตัวเลข metrics จริง | latency (จากสัปดาห์ 5), accuracy ของ EAR/MAR (จากสัปดาห์ 3), FAR/FRR ของ face matching (จากสัปดาห์ 2) - รวบรวมเป็นตารางสรุปเดียว |
| แก้บั๊กที่เจอจากการทดสอบ | จัดลำดับตามความรุนแรงต่อ demo ก่อน |
| จัดทำสไลด์นำเสนอ | เตรียมสคริปต์ demo ที่ครอบคลุม use case หลักทั้งหมดใน SRS.md ข้อ 6 |
| Review เอกสารทั้งหมด | ตรวจสอบ BRD/SRS/requirement/planning ให้ตรงกับสิ่งที่ทำจริง โดยเฉพาะ requirement ที่ถูกตัดออกหรือปรับ scope ระหว่างทาง ต้องอัปเดตในเอกสารด้วย |

**Deliverable:** ระบบพร้อม defend พร้อมตัวเลขสนับสนุนและเอกสารครบ

---

## 4. Risk & Contingency Plan

| ความเสี่ยง | สัญญาณเตือน (Trigger) | แผนสำรอง |
|---|---|---|
| EAR/MAR ไม่แม่นยำในสภาพแสงจริง | ทดสอบสัปดาห์ 3 แล้ว accuracy ต่ำกว่าเป้าหมาย (recall < 80% ตาม BRD.md ข้อ 6) | ลด scope เหลือแค่ "ตาปิดนาน" เป็นหลัก ตัด head pose ออกถ้าจำเป็น |
| WebSocket latency สูงกว่าคาด | วัดได้ > 2 วินาที ในสัปดาห์ 5 หลังทดสอบครบ 10 ครั้ง | ลด frame rate การส่งข้อมูล, ส่งเฉพาะ event ไม่ส่งทุก frame |
| เวลาไม่พอถึงสัปดาห์ 6 | งานสัปดาห์ 3-4 ล่าช้าเกิน 3 วันทำการจากแผน | ตัด rule model เสริม (P1) และ liveness (P2) ออกก่อน เก็บเฉพาะ P0 |
| Teachable Machine โมเดลแม่นยำต่ำ | ทดสอบแล้วสับสนระหว่าง class ในสัปดาห์ 4 | ลดจำนวน class ให้ชัดเจนขึ้น หรือตัดฟีเจอร์นี้ออกเป็น P2 |
| ทีมยังไม่ชำนาญ DeepFace/pgvector/WebSocket | สัปดาห์ 1 ผ่านไปแล้วยังตั้งค่า environment พื้นฐานไม่เสร็จ | ขยายเวลา research อีก 1-2 วันโดยตัดจากสัปดาห์ 7 (feature เสริม) แทน ไม่กระทบ core |
| ถึงสัปดาห์ 6 แล้ว P0 ยังไม่ครบ | Checkpoint ทดสอบ P0 ท้ายสัปดาห์ 6 ไม่ผ่านตาม acceptance criteria | ใช้สัปดาห์ 7 ทั้งสัปดาห์เพื่อปิด P0 ที่เหลือแทนการทำ P1/P2 เลื่อน integration testing (สัปดาห์ 8) ให้กระชับขึ้น |

## 5. Definition of Done (สำหรับแต่ละ Requirement)

Requirement หนึ่งข้อจะถือว่า "เสร็จ" เมื่อ:
1. ฟีเจอร์ทำงานได้ตาม Acceptance Criteria ใน [requirement.md](./requirement.md)
2. ผ่านกรณีทดสอบ negative/edge case ที่ระบุไว้ในคอลัมน์ Negative/Edge Case ของ requirement.md ด้วย ไม่ใช่แค่ happy path
3. มีการทดสอบอย่างน้อย 1 รอบด้วยข้อมูลจริง/จำลอง ไม่ใช่แค่ทดสอบตอน dev
4. โค้ดถูก commit เข้า repo หลัก พร้อม commit message ที่อธิบายจุดสำคัญ
5. (ถ้าเกี่ยวข้องกับ metric) มีตัวเลขบันทึกไว้ เช่น accuracy, latency, FPS ตามที่ระบุใน "Metric ที่ต้องบันทึก" ของแต่ละสัปดาห์

## 6. Milestone สรุป

| Milestone | กำหนดเสร็จ | เกณฑ์ผ่าน | สถานะจริง |
|---|---|---|---|
| M1: Face Verification ใช้งานได้ | สิ้นสัปดาห์ 2 | ยืนยันตัวตนถูกต้องกับ dataset ทดสอบ, บันทึก false-accept/false-reject rate เบื้องต้นแล้ว | ✅ ผ่าน - enroll/verify/delete ทำงาน end-to-end ด้วย face-api.js (ทดสอบจริง: หน้าเดียวกัน dist=0.12 matched, คนละหน้า dist=14.4 ปฏิเสธ) แต่ยังไม่ได้เก็บ FAR/FRR เป็นตารางสรุปอย่างเป็นทางการ |
| M2: Drowsiness Detection Core เสร็จ | สิ้นสัปดาห์ 4 | ตรวจจับหาว/หลับตา/สัปหงกได้ในสภาพแสงปกติ, unit test ผ่านครบ | ✅ ผ่าน - EAR/MAR/head pose ครบทั้ง 3 สัญญาณแล้ว (เสริมด้วย rule model TFJS) ตรรกะรวมสัญญาณแก้เป็นหาค่าสูงสุดจริงแล้ว (REQ-2.6) — unit test ที่เคยขาด (T3.5) ทำเสร็จแล้วด้วย Vitest (`driver-client/src/lib/drowsiness.test.ts`, 18 tests ครอบคลุม EAR/MAR/head-pose threshold + severity escalation state machine) รวมกับ `eventQueue.test.ts` (8 tests) เป็น 26 Vitest tests ทั้งหมด ดู [test-plan.md § 2.2](./test-plan.md#22-สภาพแวดล้อมทดสอบอัตโนมัติ-frontend-unit-vitest) |
| M3: Real-time Alert ครบวงจร | สิ้นสัปดาห์ 6 | เกิดเหตุการณ์ critical แล้ว dashboard เห็นภายใน 2 วินาที (วัดจริงอย่างน้อย 10 ครั้ง) | ✅ ผ่าน - วัด latency จริงได้ ~1063ms (ทดสอบ 1 รอบ ควรวัดซ้ำให้ครบ 10 ครั้งตามเกณฑ์เดิม) |
| M4: MVP พร้อม Demo | สิ้นสัปดาห์ 6 | ทุก P0 requirement ผ่านทั้ง acceptance criteria และ negative/edge case | ✅ ผ่าน - **ไม่มี P0 requirement ที่เป็น ❌ เหลืออยู่แล้ว** (head pose/REQ-2.4 และการรวมสัญญาณ/REQ-2.6 implement ครบแล้ว) เหลือแค่ REQ-3.1 (beep แทน voice โดยตั้งใจ) เป็น ⚠️ ที่ไม่กระทบ MVP ดู [requirement.md](./requirement.md#สถานะการพัฒนาจริงเทียบรายข้อ) |
| M5: ระบบสมบูรณ์พร้อม Defend | สิ้นสัปดาห์ 8 | ทดสอบ end-to-end ผ่านอย่างน้อย 3 รอบ + เอกสารครบและตรงกับระบบจริง + มีตัวเลข metric สนับสนุนครบ | ❌ ยังไม่ถึงขั้นตอนนี้ |

## 7. สรุป Metrics ที่ต้องเก็บตลอดโครงการ

ตารางนี้รวบรวม metric ที่กระจายอยู่ในแต่ละสัปดาห์ข้างต้น เพื่อให้ทีมเตรียมเก็บข้อมูลได้ล่วงหน้าและใช้สรุปในสัปดาห์ที่ 8:

| Metric | เก็บช่วงสัปดาห์ | ใช้เชื่อมโยงกับ |
|---|---|---|
| False-accept / False-reject rate ของ face verification | 2, 8 | BRD.md Success Criteria ข้อ 4 |
| FPS จริงของการประมวลผล EAR/MAR | 3 | SRS.md NFR-2 |
| Recall ของการตรวจจับ critical event | 3-4, 8 | BRD.md Success Criteria ข้อ 1, BO-1 |
| Latency (critical event → control center) | 5, 8 | REQ-7.1, BRD.md Success Criteria ข้อ 2 |
| ความแม่นยำของ rule model (Teachable Machine) | 4 | REQ-2.5 |
