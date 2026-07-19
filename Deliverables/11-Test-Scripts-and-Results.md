# Test Scripts and Test Results (Unit / SIT / Stress / UAT / Device Integration) - DriveGuard

**เวอร์ชัน:** 1.0
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [test-plan.md](../_Documents/test-plan.md), [requirement.md](../_Documents/requirement.md), [SRS.md](../_Documents/SRS.md), [deployment.md](../_Documents/deployment.md), [README.md](../README.md)

---

## วัตถุประสงค์และวิธีอ่านเอกสารนี้

[test-plan.md](../_Documents/test-plan.md) (v1.1) มี Test Scenario (SC-01 ถึง SC-09) และ Test Case (~60 เคส แบ่งเป็น 7 กลุ่มตามหมวด requirement) อยู่แล้ว แต่จัดโครงสร้างตาม **หมวด requirement** ไม่ได้จัดตาม **ระดับการทดสอบ (test level)** ตามที่หลักสูตรกำหนด (Unit / SIT / Stress / UAT / Device Integration)

เอกสารนี้จึงทำหน้าที่ **จัดกลุ่มใหม่ (re-slice) และเพิ่มตาราง "ผลทดสอบ" (results template)** ให้ครบ 5 ระดับ โดย:

- **ไม่ copy ขั้นตอนละเอียดซ้ำ** — ถ้าเคสมีอยู่แล้วใน test-plan.md จะอ้างอิงกลับไปที่หมายเลข TC/SC เดิมเท่านั้น (เช่น "ดูขั้นตอนละเอียดที่ test-plan.md § TC-1.3-01")
- **ระบุของจริงที่มีอยู่ในโค้ด vs. สิ่งที่ยังไม่มี** อย่างตรงไปตรงมา โดยเฉพาะ Unit Test และ Stress Test ซึ่งยังไม่มีการดำเนินการ/implement จริงในโปรเจกต์นี้ — จุดเหล่านี้ทำเครื่องหมาย ⚠️ ชัดเจน ไม่ปะปนกับของที่มีจริง
- ตาราง "ผลทดสอบ" (ผลทดสอบ/วันที่ทดสอบ/ผู้ทดสอบ/หมายเหตุ) เป็น **template ว่างสำหรับกรอกตอนรัน SIT/UAT/Device Integration จริงก่อนส่งมอบ** ไม่ใช่ผลที่รันแล้ว เนื่องจากโปรเจกต์นี้ยังไม่มีบันทึกการรันแบบเป็นทางการ (formal recorded run) ครบทุกเคส ผู้ทดสอบต้องกรอกจริงก่อนส่งมอบฉบับสมบูรณ์

**สรุประดับการทดสอบและสถานะโดยรวม:**

| ระดับ | มีสคริปต์ครบหรือไม่ | ผลทดสอบ (ณ วันที่เขียนเอกสาร) |
|---|---|---|
| 1. Unit Test | ⚠️ มีบางส่วน (ตรรกะ escalation มี unit test จริง) ส่วน pure-logic function อื่นยังไม่มี | ⚠️ ไม่มี automated suite ให้รัน — ดู § 1 |
| 2. System Integration Test (SIT) | ✅ ครบ 9 scenario (อ้างอิง test-plan.md § 4) | 🔲 ยังไม่มีบันทึกผลอย่างเป็นทางการ — ต้องกรอก |
| 3. Stress Test | ✅ มีแผน/สคริปต์ที่เขียนใหม่ในเอกสารนี้ | ⚠️ **ยังไม่ได้ทดสอบ** — ดู § 3 |
| 4. UAT | ✅ ครบ (ดึงจาก TC end-user-facing) | 🔲 ยังไม่มีบันทึกผลอย่างเป็นทางการ — ต้องกรอก |
| 5. Device/Hardware Integration | ✅ ครบ | 🔲 ยังไม่มีบันทึกผลอย่างเป็นทางการ — ต้องกรอก |

---

## สารบัญ

- [1. Unit Test](#1-unit-test)
- [2. System Integration Test (SIT)](#2-system-integration-test-sit)
- [3. Stress Test](#3-stress-test)
- [4. User Acceptance Test (UAT)](#4-user-acceptance-test-uat)
- [5. Device/Hardware Integration Test](#5-devicehardware-integration-test)
- [6. สรุปช่องว่าง (Gap Summary) และข้อเสนอแนะก่อนส่งมอบจริง](#6-สรุปช่องว่าง-gap-summary-และข้อเสนอแนะก่อนส่งมอบจริง)

---

## 1. Unit Test

### 1.1 สถานะจริงของ automated unit test ในโค้ด (ตรวจสอบจากโค้ดจริง)

| ส่วนของระบบ | สถานะ | หลักฐาน |
|---|---|---|
| `backend/tests/` | ❌ **ว่างเปล่า** — โฟลเดอร์มีอยู่แต่ไม่มีไฟล์ทดสอบเลย (`find backend/tests -type f` คืนค่าว่าง ไม่มี `conftest.py`, ไม่มี `test_*.py`) | ยืนยันตรงกับ [requirement.md § ช่องว่างที่ควรทราบเพิ่มเติม](../_Documents/requirement.md) และ [10-Other-Technical-Documents.md](./10-Other-Technical-Documents.md) ที่ระบุ "Unit test ของ backend (`backend/tests/`) ยังว่างเปล่า" |
| `backend/requirements.txt` | ❌ ไม่มี test framework ใดๆ | `grep -iE "pytest|test" backend/requirements.txt` ไม่พบผลลัพธ์ — ไม่มี pytest ติดตั้งไว้เลย |
| `driver-client/src` | ❌ ไม่มีไฟล์ `*.test.ts`/`*.test.tsx`/`*.spec.*` แม้แต่ไฟล์เดียว | `package.json` scripts มีแค่ `dev`, `build`, `start`, `lint` — ไม่มี `test` script; devDependencies ไม่มี Jest/Vitest/Playwright/Testing-Library |
| `control-center/src` | ❌ ไม่มีไฟล์ `*.test.ts`/`*.test.tsx`/`*.spec.*` เช่นกัน | เหมือนข้างบน — `package.json` เหมือนกันทุกประการ ไม่มี test tooling |
| ตรรกะ escalation (REQ-3.4) | ✅ **มี unit test จริงบันทึกไว้เป็นหลักฐานเชิงพฤติกรรม** (แต่ไม่ใช่ automated suite ที่รันซ้ำได้ในโค้ด) | [requirement.md § REQ-3.4](../_Documents/requirement.md) ระบุว่า "ตรวจสอบ logic ด้วย unit test แยก (t+0s/t+5s/t+8s/severity=normal)" — เคสเดียวกันปรากฏใน [test-plan.md § TC-3.4-01/TC-3.4-02](../_Documents/test-plan.md) ด้วย |

**สรุปสถานะ:** ⚠️ **ในโปรเจกต์นี้ไม่มี automated unit test suite ที่รันได้จริง (`pytest`/`npm test`) ทั้งฝั่ง backend และฝั่ง frontend ทั้งสองแอปเลย** เคสเดียวที่มีหลักฐานว่าเคยตรวจสอบระดับ unit จริง (t+0s/t+5s/t+8s สำหรับ escalation logic) ก็เป็นการตรวจสอบแบบ manual/ad-hoc ที่บันทึกผลไว้ใน requirement.md ไม่ใช่ไฟล์ทดสอบอัตโนมัติที่อยู่ในโครงสร้างโค้ด นี่คือช่องว่างที่ต้องระบุไว้อย่างชัดเจน ไม่ใช่ปิดบังหรือสมมติว่ามี — ทีมพัฒนาควร treat เป็น backlog item ก่อน production

### 1.2 Unit Test Script ที่ควรเขียน (script-to-implement)

ฟังก์ชัน pure-logic ต่อไปนี้เหมาะสมที่สุดสำหรับ unit test เพราะไม่ต้องพึ่งกล้อง/DB/network — รับ input คำนวณแล้วคืนค่าตรงๆ ทดสอบด้วย Jest/Vitest ได้ทันที (ยังไม่มี test runnerติดตั้งในโปรเจกต์ ต้องเพิ่ม devDependency ก่อน) ที่มาของ signature อ้างอิงจาก `driver-client/src/lib/drowsiness.ts` โดยตรง

**หมายเหตุสถานะ:** ตารางด้านล่างทั้งหมดเป็น **script ที่ควรมี (to-implement)** — โค้ดที่ทดสอบ (`classify()`, `shouldEscalateNoResponse()`, `computeEAR()`/`computeMAR()`) มีอยู่จริงในโปรเจกต์แล้ว แต่ไฟล์ test ที่เรียกใช้ยังไม่มี

#### 1.2.1 `shouldEscalateNoResponse()` — REQ-3.4 (มีหลักฐานว่าเคยตรวจสอบ manual ตามที่กล่าวใน § 1.1)

| Test name | Input | Expected Output | REQ Ref |
|---|---|---|---|
| `escalate_at_t0_no_escalate` | `severity="warn"`, `warnStartedAt=1000`, `now=1000` (t+0s) | `false` (ยังไม่ครบ 8000ms) | REQ-3.4 |
| `escalate_at_t5_no_escalate` | `severity="warn"`, `warnStartedAt=1000`, `now=6000` (t+5s) | `false` | REQ-3.4 |
| `escalate_at_t8_true` | `severity="warn"`, `warnStartedAt=1000`, `now=9000` (t+8s พอดี, `NO_RESPONSE_ESCALATE_MS=8000`) | `true` (`now - warnStartedAt >= 8000`) | REQ-3.4 |
| `escalate_severity_not_warn` | `severity="normal"`, `warnStartedAt=1000`, `now=20000` | `false` (เงื่อนไขแรกเช็ค `severity !== "warn"` return false ทันที) | REQ-3.4 |
| `escalate_warnStartedAt_null` | `severity="warn"`, `warnStartedAt=null`, `now=20000` | `false` (ยังไม่เคยเข้า warn อย่างเป็นทางการ) | REQ-3.4 |
| `escalate_critical_not_warn` | `severity="critical"`, `warnStartedAt=1000`, `now=20000` | `false` (ฟังก์ชันนี้จัดการเฉพาะ warn→critical ไม่ใช่ critical ซ้ำ) | REQ-3.4 |

#### 1.2.2 `classify()` — REQ-2.2, REQ-2.3, REQ-2.6 (severity classification จาก frame counter)

อ้างอิง threshold จริงในโค้ด: `closedFrames >= 45 → critical`, `>= 20 → warn`, `>= 12 → watch`, `yawnFrames >= 15 → warn`, `>= 7 → watch`, ค่าเริ่มต้น `baselineEar = DEFAULT_BASELINE_EAR = 0.28`, `EAR_CLOSED_RATIO = 0.75` (closedThreshold = 0.21), `MAR_YAWN_THRESHOLD = 0.6`

| Test name | Input | Expected Output | REQ Ref |
|---|---|---|---|
| `classify_normal_open_eyes` | `state={closedFrames:0,yawnFrames:0}`, `ear=0.28` (เท่า baseline), `mar=0.2` | `"normal"` (ear ≥ closedThreshold 0.21, mar ≤ 0.6) | REQ-2.6 |
| `classify_watch_short_closed_12frames` | เรียก `classify()` ต่อเนื่อง 12 ครั้งด้วย `ear=0.1` (< 0.21) | ครั้งที่ 12: `"watch"` (`closedFrames=12`) | REQ-2.2, REQ-2.6 |
| `classify_warn_closed_20frames` | เรียกต่อเนื่อง 20 ครั้งด้วย `ear=0.1` | ครั้งที่ 20: `"warn"` (`closedFrames=20`) | REQ-2.2, REQ-2.6 |
| `classify_critical_closed_45frames` | เรียกต่อเนื่อง 45 ครั้งด้วย `ear=0.1` | ครั้งที่ 45: `"critical"` (`closedFrames=45`) | REQ-2.2, REQ-2.6 |
| `classify_blink_reset_no_false_positive` | เรียก 11 ครั้งด้วย `ear=0.1` แล้ว 1 ครั้งด้วย `ear=0.28` (ลืมตา) แล้ว 11 ครั้งด้วย `ear=0.1` อีก | ทุกจุดยังไม่ถึง `"watch"` เพราะ `closedFrames` reset เป็น 0 ทุกครั้งที่ ear ≥ threshold (กระพริบตาไม่ trigger false positive) | REQ-2.2 (Negative) |
| `classify_yawn_watch_7frames` | เรียก 7 ครั้งด้วย `mar=0.7` (> 0.6), `ear=0.28` | ครั้งที่ 7: `"watch"` (`yawnFrames=7`) | REQ-2.3, REQ-2.6 |
| `classify_yawn_warn_15frames` | เรียก 15 ครั้งด้วย `mar=0.7`, `ear=0.28` | ครั้งที่ 15: `"warn"` (`yawnFrames=15`) | REQ-2.3, REQ-2.6 |
| `classify_combined_signal_higher_severity` | เรียกจนได้ `closedFrames=20` (`ear=0.1`) และในเฟรมเดียวกัน `mar=0.7` (yawn พร้อมกัน) | severity = `"critical"` เพราะเงื่อนไข `closedFrames>=20→warn` ถูกประเมินก่อน `yawnFrames` ในโค้ด ต้องตรวจสอบว่าค่าที่คืนคือค่าสูงสุดของทั้งสองสัญญาณ ไม่ใช่แค่สัญญาณแรกที่ if-check เจอ | REQ-2.6 (การรวมสัญญาณ — เทียบกับ test-plan.md § TC-2.6-02) |
| `classify_custom_baseline_low_ear_person` | `baselineEar=0.18` (คนตาเล็ก), `ear=0.15` (> 0.18×0.75=0.135 จึงยังไม่ปิดตา) | `"normal"` (ไม่ false-positive กับคนที่ baseline ต่ำกว่าเฉลี่ย ยืนยัน calibration logic ทำงาน) | REQ-2.2 (Negative/Edge Case — calibration) |

#### 1.2.3 `computeEAR()` / `computeMAR()` — REQ-2.1, REQ-2.3

| Test name | Input | Expected Output | REQ Ref |
|---|---|---|---|
| `computeEAR_symmetric_landmarks` | `landmarks` แบบ mock ที่ตาซ้าย-ขวาเท่ากันทุกจุด (เช่น ตาเปิดกว้างเท่ากันทั้งสองข้าง) | ค่า EAR = ค่าเฉลี่ยของ `aspectRatio(LEFT_EYE)` และ `aspectRatio(RIGHT_EYE)` ตรงตามสูตร `(left+right)/2` | REQ-2.1 |
| `computeEAR_zero_horizontal_distance_guard` | `landmarks` ที่ทำให้ `hDist=0` (จุด index 33 และ 133 ซ้อนทับกันพอดี — edge case ผิดปกติของ landmark detection) | `aspectRatio()` คืน `0` แทนการหารด้วยศูนย์ (ป้องกัน `NaN`/crash ตาม guard clause `if (hDist === 0) return 0`) | REQ-2.1 (Negative/Edge Case) |
| `computeMAR_wide_open_mouth` | `landmarks` mock ปากอ้ากว้าง (ระยะแนวตั้งมาก เทียบกับแนวนอน) | ค่า MAR > `MAR_YAWN_THRESHOLD` (0.6) | REQ-2.3 |
| `computeMAR_closed_mouth` | `landmarks` mock ปากปิดสนิท (ระยะแนวตั้ง ≈ 0) | ค่า MAR ต่ำกว่า 0.6 ชัดเจน | REQ-2.3 |

### 1.3 ข้อเสนอแนะการติดตั้งเครื่องมือ (ยังไม่ได้ทำ — เพื่อให้ตารางข้างบนรันได้จริง)

| ส่วน | เครื่องมือที่แนะนำ | เหตุผล |
|---|---|---|
| `backend/` | `pytest` + `pytest-asyncio` (FastAPI เป็น async) | เพิ่มใน `requirements.txt`, ทดสอบ service layer เช่น `face_embedding_service.py`, `rule_model_service.py` โดย mock DB session |
| `driver-client/` | `vitest` (เข้ากับ Next.js/TypeScript ได้เร็วกว่า Jest config) | ทดสอบ `drowsiness.ts` ตามตาราง § 1.2 ได้ทันทีเพราะเป็น pure function ไม่ต้อง mock DOM/กล้อง |
| `control-center/` | `vitest` + `@testing-library/react` (ถ้าต้องทดสอบ component ด้วย) | ปัจจุบันยังไม่มี test แม้แต่ระดับ utility function |

---

## 2. System Integration Test (SIT)

SIT ในเอกสารนี้หมายถึงการทดสอบ flow ที่ข้าม service จริง (backend + frontend + PostgreSQL + WebSocket ร่วมกัน) ซึ่งตรงกับนิยาม **Test Scenario (SC-01 ถึง SC-09)** ที่มีอยู่แล้วใน [test-plan.md § 4](../_Documents/test-plan.md) พอดี — เอกสารนี้จึงไม่เขียนขั้นตอนซ้ำ แต่ลิงก์กลับไปที่ scenario เดิม และเพิ่มเฉพาะตาราง **ผลทดสอบ** ที่ยังไม่มีบันทึกในต้นฉบับ

### 2.1 ขอบเขตและสภาพแวดล้อม

ใช้สภาพแวดล้อมเดียวกับ [test-plan.md § 2](../_Documents/test-plan.md#2-สภาพแวดล้อมทดสอบ-test-environment): Backend `http://localhost:8000`, Driver Client `http://localhost:3000`, Control Center `http://localhost:3002`, DB PostgreSQL/Neon พร้อม `pgvector` seed ผ่าน `python -m app.seed`, ต้องใช้เว็บแคมจริง (จำลองด้วยภาพนิ่งไม่ได้)

### 2.2 SIT Script (อ้างอิง Scenario เดิม) + ตารางผลทดสอบ

| Scenario ID | ชื่อ Scenario | Service ที่เกี่ยวข้อง | REQ ที่ครอบคลุม | ขั้นตอนละเอียด |
|---|---|---|---|---|
| SC-01 | Admin ลงทะเบียนคนขับใหม่ครบวงจร (ข้อมูล + บัญชี + ใบหน้า) | control-center + backend + PostgreSQL | REQ-1.1, 1.2, 1.4 | ดูขั้นตอนละเอียดที่ test-plan.md § 4, ประกอบ TC-1.1-01, TC-1.1-04 |
| SC-02 | คนขับเริ่มทริปแบบเต็มรูปแบบ (2FA + ตรวจจับ + แจ้งเตือน + บันทึก) | driver-client + backend + PostgreSQL + WS control-center | REQ-1.3, 2.1-2.3, 2.6, 3.1-3.2, 5.1, 7.1 | ดูขั้นตอนละเอียดที่ test-plan.md § 4, ประกอบ TC-1.3-01, TC-3.2-01 |
| SC-03 | คนขับไม่ตอบสนองต่อการเตือน → escalate อัตโนมัติ | driver-client (client-side logic) | REQ-3.4 | ดูขั้นตอนละเอียดที่ test-plan.md § TC-3.4-01/02 |
| SC-04 | Operator มอนิเตอร์และตอบโต้เหตุการณ์วิกฤต | control-center + backend + WS driver | REQ-3.3, 4.1-4.3 | ดูขั้นตอนละเอียดที่ test-plan.md § TC-3.3-01/02 |
| SC-05 | คนขับจบทริปและ Admin/Operator ดูรายงานย้อนหลัง | control-center + backend + PostgreSQL | REQ-5.2, 5.3, 5.4 | ดูขั้นตอนละเอียดที่ test-plan.md § TC-5.2-01, TC-5.4-01/02 |
| SC-06 | Admin จัดการ Rule Model ครบวงจร | control-center + backend + driver-client (TFJS inference) | REQ-2.5, 6.1-6.3 | ดูขั้นตอนละเอียดที่ test-plan.md § TC-6.1-01, TC-6.3-01/02 |
| SC-07 | ลบข้อมูลใบหน้าตามคำขอ (Right to be Forgotten) | control-center + backend + PostgreSQL | REQ-1.5 | ดูขั้นตอนละเอียดที่ test-plan.md § TC-1.5-01/02/03 |
| SC-08 | WebSocket หลุดกลางทาง → reconnect อัตโนมัติ | control-center + backend (WS) | REQ-4.4 | ดูขั้นตอนละเอียดที่ test-plan.md § TC-4.4-01 |
| SC-09 | Security: ป้องกันการปลอมตัว/เข้าถึงข้ามสิทธิ์ | backend (authorization) | REQ-1.3 (negative), 7.2, 7.4 | ดูขั้นตอนละเอียดที่ test-plan.md § TC-1.3-04, TC-7.4-03/04/05/06 |

### 2.3 SIT ผลทดสอบ (Results Template — ยังไม่มีบันทึกอย่างเป็นทางการ ต้องกรอกก่อนส่งมอบ)

| Scenario ID | ผลทดสอบ (Pass/Fail/Not Run) | วันที่ทดสอบ | ผู้ทดสอบ | หมายเหตุ |
|---|---|---|---|---|
| SC-01 | 🔲 Not Run | | | |
| SC-02 | 🔲 Not Run | | | |
| SC-03 | 🔲 Not Run | | | |
| SC-04 | 🔲 Not Run | | | |
| SC-05 | 🔲 Not Run | | | |
| SC-06 | 🔲 Not Run | | | |
| SC-07 | 🔲 Not Run | | | |
| SC-08 | 🔲 Not Run | | | |
| SC-09 | 🔲 Not Run | | | |

> **หมายเหตุ:** แม้ [requirement.md § สถานะการพัฒนาจริงเทียบรายข้อ](../_Documents/requirement.md) จะระบุว่าหลาย REQ "implement และทดสอบแล้ว" (เช่น Face Recognition, WebSocket real-time, Rule Model Management) แต่คำว่า "ทดสอบแล้ว" ในเอกสารนั้นหมายถึง **การทดสอบ manual แบบ ad-hoc ระหว่างพัฒนา** ไม่ใช่การรัน SIT ตาม scenario ครบทั้ง 9 ข้อแบบเป็นทางการพร้อมบันทึกผล/วันที่/ผู้ทดสอบตามตารางข้างบน ตารางนี้จึงยังคงเป็น template ว่างจนกว่าจะมีการรัน sign-off รอบทางการ

---

## 3. Stress Test

### 3.1 สถานะปัจจุบัน

⚠️ **ยังไม่ได้ทดสอบ (NOT YET PERFORMED)** — ไม่มีหลักฐานการทำ load/stress testing ใดๆ ในโค้ดหรือเอกสารของโปรเจกต์นี้เลย สิ่งเดียวที่ใกล้เคียงคือการวัด **latency ครั้งเดียว** (ไม่ใช่ concurrency/load) ที่บันทึกไว้ใน [requirement.md § REQ-7.1](../_Documents/requirement.md): "วัด latency จริงจาก driver POST event ถึง control-center ได้รับผ่าน WebSocket = ~1063ms ในการทดสอบครั้งแรก... ยังทดสอบแค่ 1 รอบ ควรวัดซ้ำหลายรอบภายใต้เครือข่ายจริงก่อนสรุปเป็น benchmark ทางการ" ซึ่งตรงกับที่ [test-plan.md § TC-7.1-01](../_Documents/test-plan.md) ระบุว่าต้องทำซ้ำ **10 ครั้ง** เพื่อยืนยัน consistency — และแม้แต่การทำซ้ำ 10 ครั้งนี้ก็ยังเป็นการวัด latency แบบ single-user ไม่ใช่ stress test ภายใต้ concurrent load จริง

[test-plan.md § 1](../_Documents/test-plan.md#1-ขอบเขตการทดสอบ) เองก็ระบุไว้ตั้งแต่ต้นว่า **"load testing ระดับ production scale" อยู่นอกขอบเขตการทดสอบของโปรเจกต์นี้โดยตั้งใจ** ดังนั้นสถานะ ⚠️ นี้ไม่ใช่ความผิดพลาดที่ตกหล่น แต่เป็นขอบเขตที่ประกาศไว้ล่วงหน้า — อย่างไรก็ตาม **ถ้าจะ deploy ระดับ production จริง (ไม่ใช่ demo final project) ต้องดำเนินการ stress test ก่อนเสมอ**

### 3.2 Stress Test Plan (สคริปต์ที่ต้องดำเนินการก่อน deploy จริง)

#### 3.2.1 Concurrent WebSocket connections

| รายการ | รายละเอียด |
|---|---|
| เป้าหมาย | N control-center dashboard connections (`WS /api/ws/control-center`) + N driver connections (`WS /api/ws/driver`) เชื่อมต่อพร้อมกัน โดยระบบต้อง degrade อย่างสมเหตุสมผล (ไม่ crash, ไม่ drop connection แบบไม่แจ้งเตือน) |
| เครื่องมือแนะนำ | `k6` (มี WebSocket support ในตัว), `artillery`, หรือสคริปต์ Python (`websockets` library) เปิด connection พร้อมกันหลายสิบ/หลายร้อย connection |
| ค่าที่ต้องวัด | จำนวน connection สูงสุดที่ backend รับได้ก่อนเริ่ม error/timeout, memory usage ของ backend process ขณะ concurrent connection สูง, เวลาที่ event หนึ่งใช้ broadcast ถึงทุก control-center connection (`WS /api/ws/control-center` ผ่าน `app/core/ws_manager.py`) |
| เกณฑ์ผ่าน (เสนอ) | อย่างน้อย 20 control-center + 20 driver connection พร้อมกันโดยไม่ error, broadcast latency ยังอยู่ในเกณฑ์ REQ-7.1 (≤ 2 วินาที) แม้ภายใต้ load นี้ — ตัวเลขอ้างอิงจาก BRD.md ที่ระบุ scale เป้าหมาย 10-20 คนสำหรับ final project (ดู deployment.md § 4.2) |
| สถานะ | ⚠️ ยังไม่ได้ทดสอบ — ยังไม่มีสคริปต์ load test ในโค้ด |

#### 3.2.2 Concurrent `POST /api/events` ภายใต้ load

| รายการ | รายละเอียด |
|---|---|
| เป้าหมาย | จำลองคนขับหลายคนส่ง event พร้อมกันในอัตราสูง (เช่น ทุกคนตรวจจับ EAR/MAR ที่ ~2-4 ครั้ง/วินาที/คน) เพื่อดู throughput ที่ `POST /api/events` รองรับได้ก่อน response time เสื่อมลง |
| เครื่องมือแนะนำ | `k6`/`locust`/`ab` (Apache Bench) ยิง `POST /api/events` พร้อมกันหลาย thread ด้วย payload จริง (`trip_id`, `severity`, `ear_value`, `mar_value`) |
| ค่าที่ต้องวัด | requests/second ที่ backend รองรับได้ก่อน error rate เพิ่มขึ้น, response time p95/p99, พฤติกรรมของ PostgreSQL connection pool (`backend/app/core/db.py` ใช้ SQLAlchemy default pool) ภายใต้ load สูง — โดยเฉพาะกรณี Neon free tier ที่มี **connection limit จำกัด** ตามที่ระบุใน [deployment.md § 4.3](../_Documents/deployment.md) |
| เกณฑ์ผ่าน (เสนอ) | throughput เป้าหมายอย่างน้อย 20 คนขับ × 2 events/วินาที = 40 req/s ต่อเนื่องโดยไม่มี error 5xx และไม่ชน Neon connection limit |
| สถานะ | ⚠️ ยังไม่ได้ทดสอบ |

#### 3.2.3 Render free-tier cold-start behavior

| รายการ | รายละเอียด |
|---|---|
| ข้อจำกัดที่ทราบอยู่แล้ว (จาก [deployment.md § 2.3](../_Documents/deployment.md)) | Backend บน Render free tier จะ sleep หลังไม่มี request 15 นาที และใช้เวลา **30-60 วินาที** ในการปลุกขึ้นมาครั้งแรก — deployment.md เตือนไว้แล้วว่า "ต้องเปิดหน้าเว็บ/เรียก `/api/health` ล่วงหน้าก่อน demo จริงอย่างน้อย 1-2 นาที ไม่งั้น request แรกของ WebSocket/REST ระหว่าง demo จะดูเหมือนค้าง" |
| ผลกระทบต่อ stress test | Cold start ไม่กระทบ NFR ของ REQ-7.1 โดยตรง (deployment.md ระบุว่า REQ-7.1 วัดตอนระบบ "warm" อยู่แล้ว) แต่เป็นความเสี่ยงเชิง **availability** ที่ควรทดสอบแยก: ทดสอบว่า WebSocket connection ที่พยายามเชื่อมต่อระหว่าง cold-start (30-60 วินาทีแรก) จะ retry/reconnect ได้เองหรือไม่ (ใช้กลไก exponential backoff ที่มีอยู่แล้วตาม REQ-4.4) |
| สถานะ | ⚠️ ยังไม่ได้ทดสอบเชิง stress (ทราบแค่ตัวเลข 30-60 วินาทีจาก deployment.md เป็นข้อจำกัดที่ระบุไว้ล่วงหน้า ไม่ใช่ผลวัดจริงจากการทดสอบ) |

### 3.3 ผลทดสอบ (Stress Test)

⚠️ **ยังไม่ได้ทดสอบ — ต้องดำเนินการก่อนส่งมอบจริงถ้าจะ deploy ระดับ production**

| รายการทดสอบ | ผลทดสอบ | วันที่ทดสอบ | ผู้ทดสอบ | หมายเหตุ |
|---|---|---|---|---|
| Concurrent WebSocket (§ 3.2.1) | 🔲 ยังไม่ได้ทดสอบ | - | - | นอกขอบเขตตาม test-plan.md § 1 ("ไม่อยู่ในขอบเขต: load testing ระดับ production scale") |
| Concurrent POST /api/events (§ 3.2.2) | 🔲 ยังไม่ได้ทดสอบ | - | - | เช่นเดียวกับข้างบน |
| Render cold-start (§ 3.2.3) | 🔲 ยังไม่ได้ทดสอบ | - | - | ทราบเฉพาะตัวเลขที่ deployment.md ระบุไว้ (30-60 วิ) ไม่ใช่ผลวัดจริง |

---

## 4. User Acceptance Test (UAT)

UAT ในเอกสารนี้ดึงจาก flow ที่ผู้ใช้จริงในแต่ละบทบาท (role) ต้องทำได้ ซึ่งตรงกับ Test Case ที่เน้น end-user experience ใน test-plan.md อยู่แล้ว โดยเรียบเรียงใหม่เป็น **acceptance checklist ระดับ role → task → เกณฑ์ยอมรับ** แทนขั้นตอนทดสอบทางเทคนิคละเอียด

### 4.1 UAT Checklist

| Role | Task | เกณฑ์การยอมรับ (Acceptance Criteria) | อ้างอิง TC | ผลทดสอบ (Pass/Fail) |
|---|---|---|---|---|
| คนขับ (Driver) | เข้าสู่ระบบด้วยบัญชีตัวเอง → ยืนยันตัวตนด้วยใบหน้า → เริ่มทริปได้ | ล็อกอินสำเร็จด้วย email/password ของตัวเอง, ระบบขอสแกนใบหน้าก่อนเริ่มทริปจริง, เมื่อใบหน้าตรงกับที่ลงทะเบียนไว้ระบบพาเข้าสู่ทริปได้โดยไม่ต้องขั้นตอนเพิ่มเติม ไม่มีศัพท์เทคนิค/error code ที่คนขับทั่วไปอ่านไม่เข้าใจปรากฏบนจอ | test-plan.md § TC-1.3-01 | 🔲 ยังไม่ได้ทดสอบ |
| คนขับ (Driver) | ได้รับข้อความจาก operator ระหว่างทริปและเข้าใจว่าต้องทำอะไร | เมื่อ operator ส่งข้อความ (เช่น "โปรดหยุดพักรถ 10 นาที") คนขับต้องเห็น/ได้ยินข้อความทันทีระหว่างขับ โดยไม่บดบังจอจนอันตราย และเข้าใจเนื้อหาชัดเจนไม่กำกวม | test-plan.md § TC-3.3-01 | 🔲 ยังไม่ได้ทดสอบ |
| Operator | มอนิเตอร์คนขับที่ online ทั้งหมดบน dashboard และส่งข้อความกลับคนขับที่มีความเสี่ยง | เปิด dashboard แล้วเห็นคนขับ online ทั้งหมดพร้อมสถานะสีที่เข้าใจง่ายทันที (เขียว=ปกติ, เหลือง=เฝ้าระวัง, แดง=วิกฤต) โดยไม่ต้องอบรมเพิ่มเติม, สามารถเลือกคนขับที่มีความเสี่ยงแล้วพิมพ์+ส่งข้อความได้ภายในไม่กี่คลิก, เห็นสถานะ "ส่งสำเร็จ/ไม่สำเร็จ" ชัดเจน | test-plan.md § TC-3.3-01, TC-3.3-02, TC-4.1-01 | 🔲 ยังไม่ได้ทดสอบ |
| Admin | จัดการ Rule Model (อัปโหลด → เปิดใช้งาน → ปิดใช้งาน) ผ่านหน้าเว็บโดยไม่ต้องเข้าถึงเซิร์ฟเวอร์/โค้ด | อัปโหลดไฟล์โมเดล TFJS ผ่านฟอร์มบนเว็บสำเร็จโดยไม่ต้องใช้ command line, กด "เปิดใช้งาน" แล้วโมเดลนั้นถูกใช้งานจริงในทริปถัดไปที่คนขับเริ่ม, ระบบแจ้งข้อผิดพลาดเป็นภาษาที่ admin ทั่วไปเข้าใจได้เมื่ออัปโหลดไฟล์ผิดรูปแบบ/ขนาดเกิน (ไม่ใช่ stack trace) | test-plan.md § TC-6.1-01, TC-6.1-02/03, TC-6.2-01~04, TC-6.3-01/02 | 🔲 ยังไม่ได้ทดสอบ |
| Admin | ลงทะเบียนคนขับใหม่ครบวงจร (ข้อมูล + บัญชี + ใบหน้า + consent) | กรอกฟอร์มเดียวจบ ไม่ต้องสลับหน้าหลายหน้าเพื่อสร้างคนขับ 1 คน, ระบบบังคับติ๊ก consent ก่อนถ่ายภาพใบหน้าได้จริง (ไม่ใช่แค่ UI แสดงแต่ backend ไม่เช็ค), แถวคนขับใหม่ปรากฏพร้อม badge สถานะทันทีหลังบันทึกสำเร็จ | test-plan.md § TC-1.1-01, TC-1.2-01, TC-1.1-04 | 🔲 ยังไม่ได้ทดสอบ |
| Admin | ดูรายงานสรุปและ export ข้อมูลย้อนหลัง | เปิดหน้า `/reports` แล้วเห็นสถิติรายคนขับถูกต้องโดยไม่ต้องคำนวณเอง, กดปุ่ม export CSV/PDF แล้วได้ไฟล์ที่เปิดได้ทันที ชื่อคนขับภาษาไทยแสดงผลถูกต้องในไฟล์ PDF (ไม่ใช่กล่องสี่เหลี่ยม) | test-plan.md § TC-5.2-01, TC-5.4-01/02 | 🔲 ยังไม่ได้ทดสอบ |

### 4.2 หมายเหตุการรัน UAT

- UAT ควรให้ **ผู้ใช้จริงหรือตัวแทนผู้ใช้ที่ไม่ใช่ทีมพัฒนา** เป็นผู้ทดสอบ เพื่อจับปัญหาด้าน usability ที่ทีมพัฒนาอาจมองข้าม (เช่น ศัพท์เทคนิคที่ยังหลงเหลือใน error message, ขั้นตอนที่ต้องคลิกมากเกินไป)
- ทุกแถวข้างบนยังเป็น **template ว่าง** — ยังไม่มีการรัน UAT อย่างเป็นทางการกับผู้ใช้กลุ่มเป้าหมายในโปรเจกต์นี้ ต้องดำเนินการก่อนถือว่า deliverable นี้สมบูรณ์

---

## 5. Device/Hardware Integration Test

ส่วนนี้เน้นเฉพาะการทดสอบที่ **ขึ้นกับฮาร์ดแวร์จริง** (กล้อง/เว็บแคม) และ **สภาพแวดล้อมเบราว์เซอร์จริง** ซึ่ง [test-plan.md § 2](../_Documents/test-plan.md#2-สภาพแวดล้อมทดสอบ-test-environment) ระบุไว้ชัดเจนว่า **"จำลองด้วยภาพนิ่งไม่ได้เพราะต้องมี live video stream"** — จึงต้องเป็นการทดสอบแยกที่ต้องมีอุปกรณ์จริงประกอบ ไม่สามารถ mock/automate ได้เต็มรูปแบบ

### 5.1 Device Integration Script

| รายการทดสอบ | รายละเอียด/วิธีทดสอบ | อ้างอิง TC | เกณฑ์ที่คาดหวัง |
|---|---|---|---|
| ความละเอียดกล้องต่างกัน (webcam resolution) | ทดสอบด้วยเว็บแคมอย่างน้อย 2 ระดับ: (1) กล้อง built-in laptop ความละเอียดต่ำ/ปานกลาง (~720p), (2) เว็บแคมภายนอกความละเอียดสูง (1080p ขึ้นไป) — สังเกตว่า `getUserMedia`/MediaPipe FaceLandmarker ยังตรวจจับ landmark และคำนวณ EAR/MAR ได้ต่อเนื่องทั้ง 2 กรณี | test-plan.md § TC-2.1-01 | ค่า EAR อัปเดตต่อเนื่อง ≥ 10 FPS โดยประมาณทั้งสองความละเอียด ไม่มีความละเอียดใดที่ทำให้ frame rate ตกจนใช้งานไม่ได้ |
| สภาพแสงน้อย/ไม่มีใบหน้าในเฟรม | ปิดไฟห้องมืดสนิท หรือหันหน้าออกนอกเฟรมกล้องระหว่างทริป | test-plan.md § TC-2.1-02 (negative case), TC-1.1-05, TC-1.3-03 | แอปไม่ crash, แสดงข้อความแยกกรณีชัดเจน ("ไม่พบใบหน้าในกล้อง — มองกล้องตรงๆ ในที่แสงเพียงพอ" ไม่ใช่ error ทั่วไป), เมื่อใบหน้ากลับเข้าเฟรม/แสงกลับมาพอ ระบบกลับมาคำนวณ EAR/MAR ต่อได้ทันทีโดยไม่ต้อง refresh |
| สภาพแสงจ้า/ย้อนแสง (ไม่มีในtest-plan.md เดิม — เพิ่มเพื่อความครบถ้วนของ device integration) | ทดสอบกับแสงจากด้านหลังคนขับ (backlit) หรือแสงแดดจ้าโดยตรงเข้ากล้อง | *(ไม่มี TC เดิมรองรับ — ทดสอบเพิ่มเติม)* | บันทึกพฤติกรรมจริง (ยังไม่มีเกณฑ์ผ่าน/ไม่ผ่านที่กำหนดไว้ล่วงหน้าในเอกสารต้นฉบับ ต้องประเมินระหว่างทดสอบและอัปเดต test-plan.md ภายหลัง) |
| ความเข้ากันได้ของเบราว์เซอร์ (browser compatibility) | ทดสอบ driver-client และ control-center บน Chrome ล่าสุด และ Edge ล่าสุด ตามที่ [test-plan.md § 2](../_Documents/test-plan.md) แนะนำ ("รองรับ `getUserMedia`/WASM เต็มรูปแบบ") | test-plan.md § 2 (สภาพแวดล้อมทดสอบ) | กล้อง/MediaPipe/face-api.js (WASM-based) ทำงานได้ปกติทั้ง 2 เบราว์เซอร์ ไม่มี error เฉพาะเบราว์เซอร์ใดเบราว์เซอร์หนึ่ง |
| เบราว์เซอร์นอกเหนือจากที่แนะนำ (Firefox/Safari) | ทดสอบเบื้องต้นว่าเปิดแอปได้หรือไม่ แม้ไม่ใช่เบราว์เซอร์ที่แนะนำอย่างเป็นทางการ | *(ไม่ได้ระบุไว้ใน test-plan.md — นอกขอบเขตที่ประกาศไว้)* | บันทึกผลไว้เป็นข้อมูลอ้างอิง ไม่ใช่เกณฑ์ pass/fail บังคับ เพราะ [test-plan.md § 1](../_Documents/test-plan.md#1-ขอบเขตการทดสอบ) ระบุนอกขอบเขต "การทดสอบบนอุปกรณ์มือถือทุกรุ่น (ทดสอบ responsive เบื้องต้นเท่านั้น)" และเอกสารไม่ได้บังคับความเข้ากันได้ของทุกเบราว์เซอร์ |
| อุปกรณ์มือถือ (responsive เบื้องต้น) | เปิด driver-client บนมือถือจริง (Android/iOS เบราว์เซอร์ที่รองรับ `getUserMedia`) ตรวจสอบว่า layout/กล้อง/font ใช้งานได้ ไม่มี horizontal scroll ตามที่ [requirement.md § ฟีเจอร์นอกขอบเขตเดิม](../_Documents/requirement.md) ระบุว่ามีการทำ responsive mobile ไว้แล้ว | *(ไม่มี REQ ID ตรง — เป็น UX improvement นอกขอบเขต requirement เดิม)* | ใช้งานพื้นฐานได้บนมือถืออย่างน้อย 1 รุ่นที่ทดสอบ — **ไม่ครอบคลุมทุกรุ่นอุปกรณ์มือถือ** ตามที่ประกาศนอกขอบเขตไว้ตั้งแต่ต้น |

### 5.2 ผลทดสอบ (Device/Hardware Integration Test — Results Template)

| รายการทดสอบ | อุปกรณ์/เบราว์เซอร์ที่ใช้ทดสอบ | ผลทดสอบ (Pass/Fail/Not Run) | วันที่ทดสอบ | ผู้ทดสอบ | หมายเหตุ |
|---|---|---|---|---|---|
| ความละเอียดกล้อง 720p | | 🔲 Not Run | | | |
| ความละเอียดกล้อง 1080p+ | | 🔲 Not Run | | | |
| แสงน้อย/ไม่มีใบหน้าในเฟรม | | 🔲 Not Run | | | |
| แสงจ้า/ย้อนแสง | | 🔲 Not Run | | | |
| Chrome ล่าสุด | | 🔲 Not Run | | | |
| Edge ล่าสุด | | 🔲 Not Run | | | |
| Firefox (นอกขอบเขต) | | 🔲 Not Run | | | |
| Safari (นอกขอบเขต) | | 🔲 Not Run | | | |
| มือถือ (responsive เบื้องต้น) | | 🔲 Not Run | | | |

---

## 6. สรุปช่องว่าง (Gap Summary) และข้อเสนอแนะก่อนส่งมอบจริง

| ช่องว่าง | ระดับผลกระทบ | ข้อเสนอแนะ |
|---|---|---|
| ⚠️ ไม่มี automated unit test suite เลยในทั้ง 3 ส่วนของระบบ (`backend/tests/` ว่างเปล่า, ไม่มี test tooling ใน `package.json` ทั้งสองแอป frontend) | สูง — ไม่มีเครือข่ายความปลอดภัย (safety net) เวลาแก้โค้ดว่าทำให้ตรรกะเดิมพังหรือไม่ โดยเฉพาะ `classify()`/`shouldEscalateNoResponse()` ที่เป็นแกนหลักของ REQ-2.6/REQ-3.4 | ติดตั้ง `vitest` (frontend) และ `pytest` (backend) แล้ว implement ตารางใน § 1.2 เป็นไฟล์ทดสอบจริงก่อน sprint ถัดไป |
| ⚠️ ไม่มี stress/load test ใดๆ เกิดขึ้นจริง มีแค่การวัด latency 1-10 รอบแบบ single-user | สูงถ้าจะ deploy production จริง / ต่ำถ้าใช้เพื่อ demo final project เท่านั้น (ตามขอบเขตที่ test-plan.md ประกาศไว้) | ดำเนินการตามแผนใน § 3.2 ก่อน deploy จริงระดับ production หรือก่อนมีผู้ใช้งานพร้อมกันเกิน ~20 คน |
| 🔲 SIT (SC-01–SC-09), UAT, และ Device Integration มีสคริปต์ครบแต่ยังไม่มีการรันและบันทึกผลอย่างเป็นทางการ | ปานกลาง — ความเสี่ยงคือ deliverable นี้ยืนยันแค่ "มีแผนทดสอบ" ไม่ใช่ "ทดสอบผ่านแล้ว" จนกว่าจะกรอกตาราง | จัดสรรเวลาก่อนวันส่งมอบให้ผู้ทดสอบ (อย่างน้อย 1 คนต่อ role ใน UAT) รัน scenario ทั้งหมดแล้วกรอกผลจริงในตาราง § 2.3, § 4.1, § 5.2 |
| ⚠️ REQ-2.4 (head pose/"สัปหงก") และ REQ-2.7 (liveness check) ยังไม่ implement | รับทราบแล้วตาม [test-plan.md § 6](../_Documents/test-plan.md#6-traceability-matrix-req--test-case) — ไม่มี test case เพราะไม่มีโค้ดให้ทดสอบ | เมื่อ implement ในอนาคต ต้องเพิ่ม TC กลุ่ม 2 ใหม่ในทั้ง test-plan.md และเอกสารนี้ (ตาราง § 1.2.2 ควรมี test สำหรับ head pose เพิ่ม) |
| ✅ REQ-7.5 (Docker) มี `Dockerfile` backend + `docker-compose.yml` (pgvector pg18 + volume persist) — ยังไม่มี Dockerfile ฝั่ง frontend (deploy Vercel) | ต่ำ (frontend deploy ผ่าน Vercel อยู่แล้ว) | ทดสอบจริง: `docker compose up` migration ครบ, insert data, `down`/`up` ข้อมูลยังอยู่ ตาม [deployment.md § 7](../_Documents/deployment.md) |

**สรุปโดยรวม:** เอกสารนี้จัดโครงสร้าง test case/scenario ที่มีอยู่แล้วใน test-plan.md ให้ครบ 5 ระดับตามที่หลักสูตรกำหนด และเพิ่มเนื้อหาใหม่ 2 ส่วนที่ test-plan.md เดิมไม่มี คือ (1) unit test script ระดับ pure-function พร้อม input/output ที่คำนวณจริงจากค่าคงที่ในซอร์สโค้ด และ (2) stress test plan ที่ระบุเป้าหมาย/เครื่องมือ/เกณฑ์ผ่านที่เสนอไว้ล่วงหน้า — ช่องว่างที่แท้จริง (ไม่มี automated test, ไม่มี stress test, ยังไม่มีบันทึกผลการรัน SIT/UAT/Device Integration อย่างเป็นทางการ) ถูกทำเครื่องหมาย ⚠️/🔲 ไว้อย่างตรงไปตรงมาทุกจุด ไม่มีการสร้างข้อมูลผลทดสอบปลอมขึ้นมาเติมช่องว่างเหล่านี้
