# Workflow / Activity Diagram - DriveGuard

**เวอร์ชัน:** 1.0
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [README.md](../README.md), [requirement.md](../_Documents/requirement.md), [test-plan.md](../_Documents/test-plan.md), [06-Database-Design.md](./06-Database-Design.md)

### ประวัติการแก้ไข (Revision History)

| เวอร์ชัน | วันที่ | รายละเอียดการเปลี่ยนแปลง |
|---|---|---|
| 1.0 | 19 ก.ค. 2569 | ฉบับแรก — Diagram ทั้ง 4 ส่วน (state machine ฝั่ง driver-client, การจำแนกความง่วง, วงจรชีวิต rule model, การกระจาย event แบบ real-time) อ้างอิงโค้ดจริงและ test-plan.md |

---

## สารบัญ

1. [ภาพรวม](#1-ภาพรวม)
2. [State Machine ฝั่ง Driver Client](#2-state-machine-ฝั่ง-driver-client)
3. [Activity Diagram: การจำแนกความง่วง (Drowsiness Classification)](#3-activity-diagram-การจำแนกความง่วง-drowsiness-classification)
4. [Activity Diagram: วงจรชีวิต Rule Model (Admin)](#4-activity-diagram-วงจรชีวิต-rule-model-admin)
5. [Activity Diagram: การกระจาย Event แบบ Real-time](#5-activity-diagram-การกระจาย-event-แบบ-real-time)
6. [ข้อจำกัดของเอกสารนี้ / สิ่งที่ยังไม่ได้ตรวจสอบ](#6-ข้อจำกัดของเอกสารนี้--สิ่งที่ยังไม่ได้ตรวจสอบ)

---

## 1. ภาพรวม

เอกสารนี้อธิบาย **workflow และ activity diagram** ของระบบ DriveGuard 4 ส่วนหลัก ซึ่งครอบคลุมเส้นทางข้อมูลหลักทั้งหมดตามที่ระบุใน [README.md § การไหลของข้อมูลหลัก](../README.md#การไหลของข้อมูลหลัก):

| # | Diagram | ครอบคลุม Requirement | อ้างอิงโค้ด |
|---|---|---|---|
| 1 | State machine ฝั่ง driver-client | REQ-1.3, REQ-2.1–2.3 | `driver-client/src/components/DriverScreen.tsx` |
| 2 | การจำแนกความง่วง (EAR/MAR → severity → escalate) | REQ-2.1, REQ-2.2, REQ-2.5, REQ-3.1, REQ-3.4 | `DriverScreen.tsx` (handleMetrics), `driver-client/src/lib/drowsiness.ts` |
| 3 | วงจรชีวิต Rule Model (upload → validate → activate) | REQ-6.1, REQ-6.2, REQ-6.3 | `backend/app/api/rule_models.py`, `backend/app/services/rule_model_service.py`, `control-center/src/components/RuleModelManager.tsx` |
| 4 | การกระจาย Event แบบ real-time (WebSocket) | REQ-3.2, REQ-3.3, REQ-4.2, REQ-7.1 | `POST /api/events`, `WS /api/ws/control-center`, `WS /api/ws/driver` |

Diagram ทั้งหมดเขียนด้วย Mermaid (`stateDiagram-v2` และ `flowchart`) โดยข้อความ label, error message, และเงื่อนไขต่างๆ ยึดตามข้อความจริงในโค้ดและ [test-plan.md](../_Documents/test-plan.md) ไม่ใช่ข้อความสมมติ

---

## 2. State Machine ฝั่ง Driver Client

อ้างอิง type `Phase` ที่ `driver-client/src/components/DriverScreen.tsx:40`:

```ts
type Phase = "checking" | "login" | "ready" | "face-verify" | "calibrating" | "active";
```

### 2.1 Diagram

```mermaid
stateDiagram-v2
    [*] --> checking

    checking --> login: ไม่พบ session/token ที่ valid
    checking --> ready: พบ session ที่ valid อยู่แล้ว

    login --> ready: handleLogin สำเร็จ (role == "driver")
    login --> login: role != "driver" → แจ้ง "บัญชีนี้ไม่ใช่บัญชีคนขับ — driver-client ใช้ได้เฉพาะบัญชีคนขับที่ admin ลงทะเบียนไว้เท่านั้น"

    ready --> ready: กดเริ่มทริป แต่ fetchHasFaceEmbedding() ล้มเหลว (network/server error) → "ตรวจสอบสถานะการยืนยันใบหน้าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง" (fail-closed ไม่ข้ามการยืนยัน)
    ready --> face-verify: hasFaceEmbedding == true
    ready --> calibrating: hasFaceEmbedding == false (หรือไม่มี driver_id) → ข้าม face-verify ไปเรียก handleStartTrip() ตรง

    face-verify --> calibrating: onVerified → handleStartTrip()
    face-verify --> ready: onCancel

    calibrating --> active: baseline EAR จับครบ (~3 วินาที) ผ่าน startCalibration()
    calibrating --> ready: กล้อง error (camStatus=="error") → กดปุ่ม "ยกเลิกและกลับหน้าเริ่มทริป"

    active --> active: ทุกเฟรม → detect landmark → classify severity → alert (beep/POST event) → log
    active --> ready: กด "จบทริป" → POST /api/trips/{id}/end → รีเซ็ต tripId/severity/metrics

    login --> [*]: (ไม่มี logout จาก login เอง)
    ready --> login: handleLogout()
    face-verify --> login: handleLogout()

    note right of face-verify
        REQ-1.3 — 2FA: บังคับเฉพาะคนขับ
        ที่มี face embedding ลงทะเบียนไว้แล้ว
        (admin ลงทะเบียนผ่าน control-center)
        เทียบ euclidean distance, threshold 0.6
    end note

    note right of calibrating
        POST /api/trips/start ไม่ส่ง driver_id
        — backend ผูก driver_id จาก JWT เอง
        กันการปลอมทริปให้คนอื่น
    end note

    note left of active
        logout ถูกบล็อกระหว่าง calibrating/active
        (canLogout อนุญาตเฉพาะ ready/login/face-verify)
        เพื่อกันการตัดการตรวจจับกลางทริป
    end note
```

### 2.2 คำอธิบายทรานซิชันสำคัญ

| จาก → ไป | เงื่อนไข | หมายเหตุ |
|---|---|---|
| `checking → login` / `ready` | ตรวจ token ใน `useEffect` หลัง mount (กันปัญหา hydration mismatch เพราะ initial state ต้องเหมือนกันทั้ง server/client) | `DriverScreen.tsx:200-211` |
| `ready → face-verify` หรือ `ready → calibrating` (ข้าม) | `fetchHasFaceEmbedding(driver_id)` — **fail-closed**: ถ้า call ล้มเหลว **ไม่ถือว่า "ไม่มีใบหน้า"** แต่ค้างที่ `ready` พร้อม error message เพื่อความปลอดภัย | `DriverScreen.tsx:231-254`, comment บรรทัด 241-244 |
| `calibrating → ready` | เฉพาะกรณีกล้อง error เท่านั้น (ปุ่มจบทริปปกติแสดงเฉพาะตอน `active`) | `DriverScreen.tsx:477-483` |
| `active → ready` | `handleEndTrip()`: หยุดกล้อง, `POST /api/trips/{id}/end`, รีเซ็ต state | `DriverScreen.tsx:284-293` |
| logout ทุกจุด | อนุญาตเฉพาะ `phase ∈ {ready, login, face-verify}` (`canLogout`) — บล็อกระหว่าง `calibrating`/`active` | `DriverScreen.tsx:295-305` |

---

## 3. Activity Diagram: การจำแนกความง่วง (Drowsiness Classification)

Logic นี้ทำงานทุกเฟรมที่ mediapipe `FaceLandmarker` ส่งผลลัพธ์กลับมา ผ่านฟังก์ชัน `handleMetrics` (`DriverScreen.tsx:94-178`) เฉพาะช่วง phase `active` (ช่วง `calibrating` จะ sample baseline เท่านั้น ไม่ classify)

### 3.1 Diagram

```mermaid
flowchart TD
    A[เฟรมใหม่จาก FaceLandmarker\nmediapipe tasks-vision, WASM ใน browser] --> B{phase?}
    B -->|calibrating| B1[addSample EAR เข้า baseline\nreturn — ยังไม่ classify]
    B -->|active| C{faceDetected?}
    C -->|ไม่พบใบหน้า| C1[return ทันที — ไม่อัปเดตอะไร]
    C -->|พบใบหน้า| D[คำนวณ EAR Eye Aspect Ratio\nและ MAR Mouth Aspect Ratio\nจาก landmark]

    D --> E[classify baseline_ear, ear, mar\nได้ severity เบื้องต้น:\nnormal / watch / warn / critical]

    E --> F{Rule Model active อยู่หรือไม่?\nthrottle: เช็คห่างกัน >500ms}
    F -->|ไม่มีโมเดล active หรือยังไม่ถึงรอบเช็ค| G[ใช้ severity จาก EAR/MAR อย่างเดียว]
    F -->|มีโมเดล active| F1[รัน TFJS inference แบบ async\nไม่บล็อก main thread]
    F1 --> F2{score != null และ score > 0.5 ?}
    F2 -->|ใช่ ผลลัพธ์โมเดล agree ว่าเสี่ยง| F3["escalate severity ขึ้น 1 ระดับ\nnormal→watch, watch→warn,\nwarn→critical, critical→critical"]
    F2 -->|ไม่ใช่| G

    F3 --> H[severity สุดท้ายของเฟรมนี้]
    G --> H

    H --> I{severity == warn?}
    I -->|ใช่ และเพิ่งเข้า warn| I1[บันทึก warnStartedAt = now]
    I -->|กลับสู่ normal/watch| I2[รีเซ็ต warnStartedAt = null]
    I -->|ไม่ใช่ warn/ค้างอยู่ที่ warn ต่อ| J

    I1 --> J{"now - warnStartedAt >= 8000ms\n(NO_RESPONSE_ESCALATE_MS)?"}
    I2 --> K
    J -->|ใช่ ไม่ตอบสนองเกิน 8 วิ| J1[บังคับ severity = critical\nauto-escalate โดยไม่สน EAR/MAR ปัจจุบัน]
    J -->|ยังไม่ครบ 8 วิ| K

    J1 --> K{severity >= warn?\nwarn หรือ critical}
    K -->|ใช่| L[เล่นเสียงเตือนทันที Web Audio API\nWARN_PATTERN cooldown 4000ms\nCRITICAL_PATTERN cooldown 1500ms]
    K -->|normal/watch| M[อัปเดต UI เฉยๆ ไม่แจ้งเตือน]

    L --> N{severity != lastSentSeverity?\nกัน dedupe ส่งซ้ำทุกเฟรม}
    N -->|ใช่ ต่างจากครั้งก่อน| O["POST /api/events\n{trip_id, severity, ear_value, mar_value}\n(ปัดเศษ 3 ตำแหน่ง)"]
    N -->|เหมือนเดิม| P[ไม่ส่งซ้ำ — แสดงผลใน UI local อย่างเดียว]

    O --> O1{POST สำเร็จ?}
    O1 -->|สำเร็จ| Q[บันทึกลง DB ฝั่ง backend\nแล้ว broadcast WS ต่อ — ดู Diagram หมวด 5]
    O1 -->|ล้มเหลว เช่น network hiccup| O2[".catch swallow error\nไม่ crash แอป, log เหตุการณ์\nยังโชว์ใน UI local ต่อไป"]

    P --> M
    Q --> M
    O2 --> M
    B1 --> Z[รอเฟรมถัดไป]
    C1 --> Z
    M --> Z
```

### 3.2 กรณีทดสอบอ้างอิง (TC-3.4-01 / TC-3.4-02)

ตาม [test-plan.md § TC กลุ่ม 3](../_Documents/test-plan.md):

| Test Case | Precondition | Steps / Timeline | Expected Result | REQ Ref |
|---|---|---|---|---|
| **TC-3.4-01** | severity ขึ้นเป็น `warn` แล้ว | คงพฤติกรรมง่วง (หลับตา/หาว) ต่อเนื่อง ไม่ให้กลับสู่ `normal`/`watch` — t+0s (เริ่ม warn), t+5s (ยังเป็น warn), t+8s (ยังไม่ตอบสนอง) | ที่ **t+8s** severity ถูก escalate เป็น `critical` เองอัตโนมัติ แม้ EAR/MAR จะยังไม่แย่ลงกว่าเดิม | REQ-3.4 |
| **TC-3.4-02** (Negative) | severity ขึ้นเป็น `warn` | t+0s (warn) → t+5s ลืมตา/นั่งตัวตรงจน EAR/MAR กลับสู่ normal ก่อนครบ 8 วิ | **ไม่** escalate เป็น critical — นิยาม "response" = severity หลุดจาก `warn` ได้จริงอย่างน้อยครั้งเดียว | REQ-3.4 (Negative) |

ค่าคงที่ `NO_RESPONSE_ESCALATE_MS = 8000` กำหนดที่ `driver-client/src/lib/drowsiness.ts:102` และฟังก์ชัน `shouldEscalateNoResponse()` (บรรทัด 104-111) ใช้ตรรกะเดียวกับที่ diagram ข้างต้นแสดง (โหนด J) ตรงกับที่ `DriverScreen.tsx:142-144` รีเซ็ต `warnStartedAt` เป็น `null` ทุกครั้งที่ severity กลับสู่ `normal`/`watch`

---

## 4. Activity Diagram: วงจรชีวิต Rule Model (Admin)

ครอบคลุม REQ-6.1 (upload), REQ-6.2 (validate), REQ-6.3 (activate/deactivate โดยปิดตัวเก่าอัตโนมัติ) อ้างอิง `backend/app/api/rule_models.py`, `backend/app/services/rule_model_service.py`, และหน้า `/rule-models` (`control-center/src/components/RuleModelManager.tsx`)

### 4.1 Diagram

```mermaid
flowchart TD
    A[Admin เปิดหน้า /rule-models\nRuleModelManager.tsx] --> A1{role == admin?}
    A1 -->|ไม่ใช่| A2["ฟอร์มทั้งหมด disabled\nแจ้งเตือน: เฉพาะ admin เท่านั้นที่จัดการโมเดลได้"]
    A1 -->|ใช่| B[กรอกชื่อ + เลือกไฟล์ model.json + weights .bin]

    B --> C{เลือกครบทั้ง 2 ไฟล์?}
    C -->|ไม่ครบ client-side check| C1["ต้องเลือกทั้งไฟล์ model.json\nและไฟล์ weights (.bin)"]
    C -->|ครบ| D["POST /api/rule-models\nmultipart: name, model_json, weights"]

    D --> E[อ่าน bytes ทั้ง 2 ไฟล์]
    E --> F["_validate_model_json(raw)"]

    F --> F1{ขนาด > 2MB\nMAX_MODEL_JSON_SIZE?}
    F1 -->|เกิน| R1["400: ไฟล์ model.json มีขนาดใหญ่เกินกำหนด (2MB)"]
    F1 -->|ไม่เกิน| F2{parse เป็น JSON ได้?}
    F2 -->|ไม่ได้| R2["400: model.json ไม่ใช่ไฟล์ JSON ที่ถูกต้อง (parse ไม่สำเร็จ)"]
    F2 -->|ได้| F3{เป็น JSON object?}
    F3 -->|ไม่ใช่ เช่นเป็น array| R3["400: model.json ต้องเป็น JSON object"]
    F3 -->|ใช่| F4{มีฟิลด์ modelTopology?}
    F4 -->|ไม่มี| R4["400: model.json ไม่มีฟิลด์ modelTopology\n- ไม่ใช่ไฟล์โมเดล TFJS ที่ถูกต้อง"]
    F4 -->|มี| F5{"มีฟิลด์ weightsManifest\nและเป็น list?"}
    F5 -->|ไม่มี/ไม่ใช่ list| R5["400: model.json ไม่มีฟิลด์ weightsManifest\nที่ถูกต้อง - ไม่สามารถโหลด weight\nประกอบกับ topology ได้"]
    F5 -->|ผ่านทุกเงื่อนไข| G["_validate_weights(raw)"]

    G --> G1{ไฟล์ weights ว่างเปล่า?}
    G1 -->|ว่าง| R6["400: ไฟล์ weights ว่างเปล่า"]
    G1 -->|ไม่ว่าง| G2{ขนาด > 50MB\nMAX_WEIGHTS_SIZE?}
    G2 -->|เกิน| R7["400: ไฟล์ weights มีขนาดใหญ่เกินกำหนด (50MB)"]
    G2 -->|ไม่เกิน| H["บันทึกเป็นแถวใหม่ใน rule_models\n(model_json/weights_bin เก็บเป็น blob ใน Postgres,\nไม่ใช่ filesystem — Render free tier ephemeral disk)\nis_active = False โดย default (ไม่ auto-activate)"]

    R1 --> ERR[แสดง error message ที่ UI\nไม่มีการสร้าง record ใหม่]
    R2 --> ERR
    R3 --> ERR
    R4 --> ERR
    R5 --> ERR
    R6 --> ERR
    R7 --> ERR
    C1 --> ERR

    H --> I[201 Created → รีเฟรชรายการโมเดลในตาราง]
    I --> J["Admin กดปุ่ม 'เปิดใช้งาน' (Activate)\nที่โมเดลใหม่นี้"]

    J --> K["POST /api/rule-models/{id}/activate"]
    K --> K1{model_id มีอยู่จริง?}
    K1 -->|ไม่พบ| K2["404 Not Found"]
    K1 -->|พบ| L["set_rule_model_active(db, id, True):\n1) UPDATE rule_models SET is_active=False\n   WHERE is_active=True (ปิดทุกตัวที่ active อยู่ก่อน)\n2) SET is_active=True ให้เฉพาะ id นี้"]

    L --> M["รับประกันว่ามีโมเดล active\nได้สูงสุด 1 ตัวในระบบเสมอ"]
    M --> N["reload list ที่ UI\nโมเดลเก่าที่เคย active\nเปลี่ยนสถานะเป็น 'ปิดใช้งาน' อัตโนมัติ"]

    N --> O["ทริปถัดไปที่ driver-client เริ่ม (calibrating→active)\nuseRuleModel hook เรียก:\nGET /rule-models/active/model.json\nGET /rule-models/active/weights.bin\n(แนบ JWT ผ่าน custom TFJS IOHandler)"]

    O --> O1{มีโมเดล active หรือไม่?}
    O1 -->|ไม่มี| O2["404: ไม่มีโมเดลที่เปิดใช้งานอยู่\n→ ruleModelStatus = 'none'/'error'\ndriver-client fallback เงียบๆ\nใช้ EAR/MAR อย่างเดียว ไม่ error ไม่ crash"]
    O1 -->|มี| P["โหลดโมเดลสำเร็จ\nรัน inference คู่กับ EAR/MAR\nthrottle ทุก 500ms (ดู Diagram หมวด 3)"]

    subgraph DEACT["เส้นทางปิดใช้งาน / ลบ (REQ-6.3)"]
        Q1["Admin กด 'ปิดใช้งาน' โมเดลที่กำลังถูกใช้อยู่"] --> Q2["POST /api/rule-models/{id}/deactivate"]
        Q2 --> Q3["is_active = False\n(ไม่ลบข้อมูลโมเดล)"]
        Q3 --> Q4["driver-client ที่กำลังใช้โมเดลนี้อยู่ในทริป active\nไม่ error ทันที — fallback เหลือ EAR/MAR เงียบๆ\nตามรอบ throttle ถัดไปที่เช็ค active model"]

        Q5["Admin กด 'ลบ' + ยืนยัน confirm dialog\n'ลบโมเดล \"ชื่อโมเดล\" ?'"] --> Q6["DELETE /api/rule-models/{id}"]
        Q6 --> Q7{พบโมเดลนี้ในระบบ?}
        Q7 -->|ไม่พบ| Q8["404: ไม่พบโมเดล"]
        Q7 -->|พบ| Q9["204 No Content — ลบสำเร็จ\n(ถ้าเป็นตัวที่ active อยู่ ก็หายไปพร้อมกัน)"]
    end
```

### 4.2 ตาราง Error / Status Code สรุป

| ขั้นตอน | เงื่อนไข | HTTP Status | ข้อความ (Thai, ตรงจากโค้ด) |
|---|---|---|---|
| Client-side ก่อน submit | ไม่ได้เลือกไฟล์ครบ 2 ไฟล์ | — (ไม่เรียก API) | `ต้องเลือกทั้งไฟล์ model.json และไฟล์ weights (.bin)` |
| `_validate_model_json` | ไฟล์ > 2MB | 400 | `ไฟล์ model.json มีขนาดใหญ่เกินกำหนด (2MB)` |
| `_validate_model_json` | parse JSON ไม่ได้ | 400 | `model.json ไม่ใช่ไฟล์ JSON ที่ถูกต้อง (parse ไม่สำเร็จ)` |
| `_validate_model_json` | ไม่ใช่ JSON object | 400 | `model.json ต้องเป็น JSON object` |
| `_validate_model_json` | ไม่มี `modelTopology` | 400 | `model.json ไม่มีฟิลด์ modelTopology - ไม่ใช่ไฟล์โมเดล TFJS ที่ถูกต้อง` |
| `_validate_model_json` | ไม่มี/ผิดชนิด `weightsManifest` | 400 | `model.json ไม่มีฟิลด์ weightsManifest ที่ถูกต้อง - ไม่สามารถโหลด weight ประกอบกับ topology ได้` |
| `_validate_weights` | ไฟล์ว่างเปล่า | 400 | `ไฟล์ weights ว่างเปล่า` |
| `_validate_weights` | ไฟล์ > 50MB | 400 | `ไฟล์ weights มีขนาดใหญ่เกินกำหนด (50MB)` |
| activate/deactivate/delete | ไม่พบ `model_id` | 404 | (activate/deactivate: `RuleModelError` ทั่วไป), delete: `ไม่พบโมเดล` |
| `GET .../active/model.json` หรือ `.../weights.bin` | ไม่มีโมเดล active อยู่เลย | 404 | `ไม่มีโมเดลที่เปิดใช้งานอยู่` |
| UI toggle activate/deactivate ล้มเหลว | เรียก API แล้ว error | — (alert ฝั่ง client) | `เปลี่ยนสถานะไม่สำเร็จ` (fallback text) |
| UI ลบล้มเหลว | เรียก API แล้ว error | — (alert ฝั่ง client) | `ลบไม่สำเร็จ` (fallback text) |

Traceability: REQ-6.1 = upload, REQ-6.2 = content validation (เนื้อหาไฟล์จริง ไม่ใช่แค่ชื่อ), REQ-6.3 = activate/deactivate พร้อม auto-deactivate โมเดลอื่น — ดู [test-plan.md](../_Documents/test-plan.md) traceability matrix แถว `REQ-6.2 | TC-6.2-01..04` และ `REQ-6.3 | TC-6.3-01..03`

---

## 5. Activity Diagram: การกระจาย Event แบบ Real-time

ครอบคลุมเส้นทางตั้งแต่ driver-client ตรวจพบความง่วงระดับ `warn`/`critical` จนถึง operator เห็นบน control-center และส่งข้อความกลับ อ้างอิง endpoint `POST /api/events`, `WS /api/ws/control-center`, `WS /api/ws/driver`, `POST /api/drivers/{id}/message` ([README.md § API Endpoints สรุป](../README.md#api-endpoints-สรุป))

### 5.1 Diagram

```mermaid
flowchart TD
    A["driver-client: severity ขึ้นเป็น warn/critical\n(ต่างจาก lastSentSeverity — dedupe)"] --> B["POST /api/events\nHeader: JWT ของคนขับ\nBody: {trip_id, severity, ear_value, mar_value}"]

    B --> C{"caller role == driver?"}
    C -->|ใช่| D{"trip_id ที่ส่งมา\nเป็นของ driver_id ใน JWT เองหรือไม่?"}
    C -->|role อื่น operator/admin| G

    D -->|"ไม่ใช่ — พยายามยัด event\nใส่ทริปของคนขับคนอื่น (IDOR)"| E["403 Forbidden\n\"ไม่มีสิทธิ์บันทึกเหตุการณ์ลงทริปของคนขับรายอื่น\"\n(ไม่มี record ใดถูกสร้างใน events)"]
    D -->|"ใช่ เจ้าของทริปจริง"| G["ผ่าน ownership check"]

    E --> E1["driver-client ฝั่งนั้น: POST ล้มเหลว\n.catch swallow error — ไม่ crash แอป\n(กรณีปกติจะไม่เกิดเพราะ backend\nผูก driver_id จาก JWT เองใน trip/start อยู่แล้ว)"]

    G --> H["บันทึกลงตาราง events\n(trip_id, severity, ear_value, mar_value, created_at)"]
    H --> I["broadcast ทันทีผ่าน WS /api/ws/control-center\nไปยังทุก client ที่ subscribe อยู่\n(เฉพาะ role admin/operator)"]

    I --> J{"control-center เปิดอยู่และ\nWS connection สถานะปกติ?"}
    J -->|"หลุดการเชื่อมต่อ"| J1["Indicator แสดง 'กำลังเชื่อมต่อใหม่'\nauto-reconnect: exponential backoff\n1s → 2s → 4s → ... สูงสุด 15s\nไม่ต้อง refresh หน้าเว็บ"]
    J1 --> J2["backend กลับมา online →\nreconnect สำเร็จ → resume รับ event ต่อ"]
    J -->|"เชื่อมต่อปกติ"| K["การ์ดคนขับเปลี่ยนสีตาม severity\nreal-time โดยไม่ต้อง refresh หน้า"]

    J2 --> K
    K --> K1["Latency วัดจริง: จุดที่ severity\nเปลี่ยนที่ driver-client จนการ์ด\nเปลี่ยนสีที่ control-center\nเฉลี่ย ~1063ms (ทดสอบซ้ำ ≥10 ครั้ง,\nเกณฑ์ผ่าน ≤2 วินาที ตาม REQ-7.1)"]

    K1 --> L{"Operator ต้องการส่งข้อความ\nกลับไปหาคนขับหรือไม่?"}
    L -->|"ไม่"| Z["จบ — รอ event ถัดไป"]
    L -->|"ต้องการ"| M["Operator เปิด DriverDetail ของคนขับ\nพิมพ์ข้อความ + เลือกระดับความสำคัญ (เช่น warn)\nกดส่ง"]

    M --> N["POST /api/drivers/{driver_id}/message\n(ต้อง role operator/admin — มิฉะนั้น 403:\n\"ต้องมีสิทธิ์ admin หรือ operator\")"]
    N --> O{"คนขับคนนั้นมี WS /api/ws/driver\nconnection ค้างอยู่หรือไม่ (online)?"}
    O -->|"online"| P["push ข้อความผ่าน WS ทันที\nตอบกลับ operator: delivered: true\ndriver-client เล่นเสียง\nOPERATOR_MESSAGE_PATTERN + แสดงข้อความ\n(auto-dismiss หลัง 10000ms)"]
    O -->|"offline ไม่มี connection ค้าง"| Q["ตอบกลับ operator: delivered: false\nUI ฝั่ง operator ต้องแสดงชัดเจนว่า\n'ส่งไม่สำเร็จ' ไม่ใช่ว่าสำเร็จทั้งที่ยังไม่ถึง"]

    P --> Z
    Q --> Z
```

### 5.2 หมายเหตุเชิง Ownership / Authorization

ตาม [README.md § API Endpoints สรุป](../README.md#api-endpoints-สรุป) และ [test-plan.md § TC กลุ่ม 7](../_Documents/test-plan.md):

| Endpoint | กฎ Ownership/Role | 403 เมื่อ | ข้อความ |
|---|---|---|---|
| `POST /api/events` | ถ้า caller เป็น role driver ต้องเป็นเจ้าของ `trip_id` นั้นเท่านั้น | ส่ง `trip_id` ของคนขับคนอื่น | `ไม่มีสิทธิ์บันทึกเหตุการณ์ลงทริปของคนขับรายอื่น` (กัน IDOR/ปลอม critical event ใส่ทริปคนอื่นเพื่อบิดเบือนรายงาน — ต้องไม่มี record ถูกสร้าง) |
| `GET /api/events?driver_id=...` | เฉพาะ operator/admin เท่านั้นที่ query ข้าม driver ได้ | role driver พยายามเรียกดูของคนอื่น | `ต้องมีสิทธิ์ admin หรือ operator` |
| `POST /api/drivers/{id}/face/verify` | driver ต้องยืนยันเฉพาะบัญชีตัวเอง (`driver_id` มาจาก JWT) | ยืนยัน driver_id ของคนอื่น | `ยืนยันใบหน้าได้เฉพาะบัญชีของตัวเองเท่านั้น` |
| endpoint กลุ่ม admin (เช่น สร้าง/ลบคนขับ) | เฉพาะ admin | role อื่นเรียก | `ต้องมีสิทธิ์ admin` |

กลไกทั้งหมดนี้ใช้ `driver_id`/role จาก **JWT ที่ backend ตรวจสอบเองฝั่ง server** ไม่เชื่อค่าที่ client ส่งมาตรงๆ — สอดคล้องกับหลักการ 2FA/anti-spoofing ที่อธิบายใน [requirement.md § REQ-1.3](../_Documents/requirement.md)

---

## 6. ข้อจำกัดของเอกสารนี้ / สิ่งที่ยังไม่ได้ตรวจสอบ

- ⚠️ **ตัวเลข latency เฉลี่ย ~1063ms** (หัวข้อ 5, โหนด K1) เป็นค่าที่มาจากการทดสอบจริงครั้งหนึ่งตามที่ระบุในบันทึกงานวิจัย ไม่ใช่ผลจาก load test หรือการทดสอบภายใต้ผู้ใช้พร้อมกันจำนวนมาก (concurrent load) — ยังไม่มีการวัด stress test ที่มีคนขับ/control-center หลายสิบ session พร้อมกัน ตัวเลขนี้จึงสะท้อนสภาวะทดสอบเดี่ยว (single driver, single control-center session) เท่านั้น
- ⚠️ **Head pose detection (REQ-2.4/2.7)** ยังไม่ได้พัฒนา ตามที่ระบุใน [planning.md](../_Documents/planning.md) — ดังนั้น diagram หมวด 3 (การจำแนกความง่วง) **ไม่มี** เส้นทางที่เกี่ยวกับการตรวจจับอาการสัปหงก/ก้มหน้า มีเฉพาะ EAR (หลับตา), MAR (หาว), และ optional rule model เท่านั้น
- ⚠️ WebSocket reconnect backoff (1s→2s→4s→...→15s สูงสุด) เป็นพฤติกรรมที่ทดสอบผ่าน manual test (TC-4.4-01) โดยการปิด/เปิด backend process จำลอง — ยังไม่มีการยืนยันพฤติกรรมภายใต้เครือข่ายไม่เสถียรจริง (เช่น packet loss แบบต่อเนื่อง หรือ mobile network สลับ WiFi/4G ระหว่างขับจริง)
- เอกสารนี้ไม่ครอบคลุม workflow ของ face enrollment (ลงทะเบียนใบหน้าโดย admin ผ่าน control-center) และ workflow ของ reporting/export (CSV/PDF) โดยละเอียด เนื่องจากขอบเขตที่ได้รับมอบหมายเน้น 4 diagram ตามหัวข้อ 1-5 ข้างต้น — หากต้องการ diagram เพิ่มเติมสำหรับสองส่วนนี้ ควรทำเป็นภาคผนวกแยกในรอบถัดไป
