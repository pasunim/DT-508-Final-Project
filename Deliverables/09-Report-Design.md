# Report Design - DriveGuard

**เวอร์ชัน:** 1.0
**วันที่ปรับปรุงล่าสุด:** 19 กรกฎาคม 2569
**เอกสารที่เกี่ยวข้อง:** [README.md](../README.md), [requirement.md](../_Documents/requirement.md), [06-Database-Design.md](./06-Database-Design.md), [SRS.md](../_Documents/SRS.md)

เอกสารนี้อธิบายการออกแบบรายงาน (report) ทั้งหมดของระบบ DriveGuard ครอบคลุมทั้งรายงานบนหน้าจอ (on-screen) และรายงานที่ export เป็นไฟล์ (CSV/PDF) โดยอ้างอิงตรงจากโค้ดจริงใน `backend/app/api/reports.py`, `backend/app/services/report_service.py`, `backend/app/schemas/report.py`, `backend/app/api/events.py`, `control-center/src/components/ReportsView.tsx`, `control-center/src/components/DriverDetail.tsx` และ `control-center/src/lib/api.ts` — ถ้าเอกสารนี้ขัดกับโค้ด ให้ยึดโค้ดเป็นหลักเสมอ รายงานทั้งหมดในเอกสารนี้เป็นการตอบสนอง requirement กลุ่ม **5. Data & Reporting** ใน [requirement.md](../_Documents/requirement.md) (REQ-5.2, REQ-5.3, REQ-5.4)

### ประวัติการแก้ไข (Revision History)

| เวอร์ชัน | วันที่ | รายละเอียดการเปลี่ยนแปลง |
|---|---|---|
| 1.0 | 19 ก.ค. 2569 | ฉบับแรก สร้างจากการอ่านโค้ดจริงของ backend (`reports.py`, `report_service.py`, `report.py` schema, `events.py`) และ frontend (`ReportsView.tsx`, `DriverDetail.tsx`, `api.ts`) ทั้งหมด |

---

## 1. ภาพรวมและ Report Inventory

ระบบ DriveGuard มีรายงานทั้งหมด **5 รายการ** แบ่งเป็นรายงานบนหน้าจอ 3 รายการ และรายงาน export เป็นไฟล์ 2 รายการ ทุกรายงานเข้าถึงได้เฉพาะผู้ใช้ role `admin` หรือ `operator` เท่านั้น (ผ่าน dependency `require_operator` ใน `backend/app/core/deps.py` — ถ้า role ไม่ใช่ `admin`/`operator` จะตอบ **403 Forbidden** พร้อมข้อความ `"ต้องมีสิทธิ์ admin หรือ operator"`) ยกเว้นตารางประวัติเหตุการณ์รายคนขับที่อยู่ในหน้า `DriverDetail` ซึ่งใช้ auth guard ระดับหน้าเว็บ (ทุก role ที่ login แล้วเข้าหน้านี้ได้ แต่ query ข้อมูลจริงยังผ่าน endpoint ที่จำกัด role เช่นกัน)

| # | ชื่อรายงาน | ที่มา (Endpoint) | รูปแบบ | ผู้ใช้งาน (Role) | REQ Ref |
|---|---|---|---|---|---|
| 1 | สรุปสถิติรายคนขับ (Driver Summary) | `GET /api/reports/drivers/summary` (รองรับ query `date_from`/`date_to` เพิ่มเติมแล้ว) | หน้าจอ (ตาราง HTML) | admin, operator | REQ-5.2 |
| 2 | รายงานสรุปสถิติรายคนขับ (PDF) | `GET /api/reports/drivers/summary.pdf` | ไฟล์ PDF (download) | admin, operator | REQ-5.2, REQ-5.4 |
| 3 | เหตุการณ์ทั้งหมด (Events Export) | `GET /api/reports/events.csv` | ไฟล์ CSV (download) | admin, operator | REQ-5.3, REQ-5.4 |
| 4 | ประวัติเหตุการณ์รายคนขับ (Event History) | `GET /api/events` (query โดย `DriverDetail.tsx`) | หน้าจอ (ตาราง HTML + pagination) | admin, operator (ผ่านหน้า `/drivers/{id}`) | REQ-4.3, REQ-5.3 |
| 5 | สรุปรายวันย้อนหลัง 14 วัน (Driver Daily History) | `GET /api/reports/drivers/{driver_id}/history` (query `days`, ค่าเริ่มต้น 14, ยอมรับ 1-90) | หน้าจอ (สรุปสถิติ + ตารางรายวัน) | admin, operator (ผ่านหน้า `/drivers/{id}`) | REQ-5.2, REQ-5.3 |

รายงานทั้งหมดเข้าถึงได้ผ่านหน้า **`/reports`** (`ReportsView.tsx`) ยกเว้นรายงาน #4 และ #5 ซึ่งอยู่ในหน้า **`/drivers/{driver_id}`** (`DriverDetail.tsx`)

---

## 2. รายงานสรุปสถิติรายคนขับ (Driver Summary Report)

### 2.1 วัตถุประสงค์

แสดงจำนวนทริปและเหตุการณ์ (แยกตามระดับความรุนแรง) ของคนขับแต่ละคน เพื่อให้ operator/admin เห็นภาพรวมพฤติกรรมความง่วงของคนขับทั้งหมดในระบบโดยไม่ต้องไล่ดูทีละทริป (REQ-5.2)

### 2.2 ที่มาข้อมูลและ Query Logic

Endpoint: `GET /api/reports/drivers/summary` → เรียกฟังก์ชัน `driver_summary()` ใน `backend/app/services/report_service.py:42-90` รองรับ query parameter เสริม `date_from`/`date_to` (`datetime`, optional) — เมื่อระบุจะกรอง `Trip.started_at` (จำนวนทริป) และ `Event.created_at` (จำนวนเหตุการณ์) ให้อยู่ในช่วงเวลานั้น ถ้าไม่ระบุจะเป็นยอดรวมทั้งหมดตั้งแต่เริ่มระบบเหมือนเดิม

ใช้ query แบบ **LEFT OUTER JOIN** ระหว่างตาราง `drivers` กับ subquery 2 ตัว:

- `trip_counts` — `COUNT(trips.id)` จัดกลุ่มตาม `driver_id`
- `event_counts` — `COUNT(events.id)` จัดกลุ่มตาม `driver_id` (join `trips` → `events`) พร้อม conditional count แยกตาม `severity` (`watch`/`warn`/`critical`) ด้วย `.filter()`

ทุกคอลัมน์ตัวเลขผ่าน `func.coalesce(..., 0)` และผลลัพธ์เรียงตามชื่อคนขับ (`ORDER BY Driver.name`)

**เหตุผลที่ใช้ LEFT JOIN แทน INNER JOIN:** เพื่อให้คนขับที่ยังไม่เคยมีทริปเลยยังปรากฏในผลลัพธ์ด้วยค่า 0 ทุกคอลัมน์ แทนที่จะหายไปจากรายงาน — นี่คือการตอบโจทย์ negative/edge case ของ REQ-5.2 โดยตรง ("คนขับที่ยังไม่เคยมีทริปเลยต้องแสดงสถิติเป็น 0 ไม่ใช่ error หรือค่าว่าง") และมีหลักฐานว่าทดสอบจริงกับข้อมูลจริงใน DB แล้ว (`requirement.md:148`)

### 2.3 Field Mapping: DriverSummary Schema → คอลัมน์บนหน้าจอ

Schema `DriverSummary` (`backend/app/schemas/report.py:6-15`, ใช้ร่วมกับ TS type ใน `control-center/src/lib/api.ts:188-196`):

| ลำดับ | ฟิลด์ใน Schema | Type | คอลัมน์บนหน้าจอ | หมายเหตุ |
|---|---|---|---|---|
| 1 | `driver_id` | `uuid.UUID` | (ไม่แสดงตรงๆ — ใช้เป็น `key` และปลายทาง link) | คลิกที่ชื่อคนขับจะลิงก์ไปหน้า `/drivers/{driver_id}` |
| 2 | `driver_name` | `str` | **ชื่อคนขับ** | แสดงเป็น hyperlink |
| 3 | `trip_count` | `int` | **จำนวนทริป** | coalesce เป็น 0 ถ้าไม่มีทริป |
| 4 | `event_count` | `int` | **เหตุการณ์ทั้งหมด** | รวมทุก severity |
| 5 | `watch_count` | `int` | **Watch** | จำนวนเหตุการณ์ระดับเฝ้าระวัง |
| 6 | `warn_count` | `int` | **Warn** | จำนวนเหตุการณ์ระดับเตือน |
| 7 | `critical_count` | `int` | **Critical** | จำนวนเหตุการณ์ระดับวิกฤต |

### 2.4 UI Layout (`ReportsView.tsx`, เส้นทาง `/reports`)

- Header: ลิงก์กลับ `"← กลับหน้า Dashboard"` + หัวข้อหน้า `"รายงานสรุปสถิติ"` + ตัวสลับธีม
- แถวปุ่ม export (Bootstrap `btn btn-outline-secondary btn-sm`) อยู่เหนือ ตาราง — ดูหัวข้อ 3 และ 4
- Auth-guard state: ระหว่างตรวจสอบสิทธิ์แสดง `"กำลังตรวจสอบสิทธิ์..."`
- Loading state: `"กำลังโหลดรายงาน..."`
- Empty state (ไม่มีคนขับในระบบเลย): `"ยังไม่มีคนขับในระบบ"` — ไม่ใช่ error หรือหน้าค้าง
- Error fallback (กรณี backend ไม่ส่งข้อความมาเฉพาะ): `"โหลดรายงานไม่สำเร็จ"`
- ตารางใช้ class `table table-hover align-middle` ห่อด้วย `table-responsive` เพื่อ scroll แนวนอนบนจอเล็ก

### 2.5 Mockup ตัวอย่างข้อมูล (Sample Data)

ตารางบนหน้า `/reports` (คอลัมน์ตรงกับหัวข้อ 2.3):

| ชื่อคนขับ | จำนวนทริป | เหตุการณ์ทั้งหมด | Watch | Warn | Critical |
|---|---|---|---|---|---|
| [สมชาย ใจดี](#) | 12 | 34 | 20 | 10 | 4 |
| [สมหญิง รักงาน](#) | 5 | 3 | 3 | 0 | 0 |
| [วิชัย ขับดี](#) | 0 | 0 | 0 | 0 | 0 |

> แถวที่ 3 (วิชัย ขับดี) จำลองกรณีคนขับที่เพิ่งลงทะเบียนแต่ยังไม่เคยเริ่มทริปเลย — แสดงค่า 0 ทุกคอลัมน์ตามที่ negative case ของ REQ-5.2 กำหนด ไม่ใช่แถวว่างหรือถูกซ่อนออกจากตาราง (ข้อมูลนี้เป็นตัวอย่างสมมติเพื่อประกอบการออกแบบเท่านั้น ไม่ใช่ข้อมูลจริงจากระบบ)

---

## 3. PDF Export — รายงานสรุปสถิติรายคนขับ

### 3.1 ที่มา

Endpoint: `GET /api/reports/drivers/summary.pdf` → เรียกฟังก์ชัน `driver_summary_pdf()` ใน `backend/app/services/report_service.py:128-174` ซึ่ง**เรียกใช้ข้อมูลชุดเดียวกันกับหัวข้อ 2** (`driver_summary(db)`) — จึงเป็น PDF สรุปตาราง ไม่ใช่การ dump event ดิบทั้งหมด (เหมาะกับการพิมพ์/นำเสนอมากกว่า)

Response header: `Content-Disposition: attachment; filename=driveguard-driver-summary.pdf`, `media type: application/pdf`, ส่งกลับเป็น `StreamingResponse` (ดูโค้ดใน `backend/app/api/reports.py:21-28`)

### 3.2 Layout Design

```
┌──────────────────────────────────────────────────────────┐
│  DriveGuard - รายงานสรุปสถิติรายคนขับ                        │  ← Title (Paragraph, style "ThaiTitle")
│                                                          │
│  ┌───────────┬─────────┬───────────┬───────┬──────┬─────┐│
│  │ ชื่อคนขับ    │จำนวนทริป │เหตุการณ์    │ Watch │ Warn │ Crit││  ← Header row
│  │           │         │ทั้งหมด      │       │      │     ││    (bg #343a40, ตัวอักษรขาว)
│  ├───────────┼─────────┼───────────┼───────┼──────┼─────┤│
│  │ สมชาย...  │   12    │    34     │  20   │  10  │ 4   ││  ← แถวคู่: พื้นขาว
│  │ สมหญิง...  │    5    │     3     │   3   │   0  │ 0   ││  ← แถวคี่: พื้น #f8f9fa (zebra)
│  │ วิชัย...    │    0    │     0     │   0   │   0  │ 0   ││
│  └───────────┴─────────┴───────────┴───────┴──────┴─────┘│
└──────────────────────────────────────────────────────────┘
```

**หมายเหตุ:** เอกสารต้นฉบับ (โค้ดจริงใน `driver_summary_pdf()`) ยังไม่มีส่วน "โลโก้ระบบ" หรือ "วันที่ออกรายงาน" แยกเป็น element เฉพาะบน PDF — มีเพียง Title paragraph บรรทัดเดียวและตารางข้อมูล ต่อจากนี้เป็น**การออกแบบที่แนะนำ**สำหรับ header/footer ที่ยังไม่ implement จริง (ทำเครื่องหมายด้วย ⚠️ ตามที่ระบุด้านล่าง)

| ส่วน | เนื้อหา | สถานะ |
|---|---|---|
| **Header — Title** | ข้อความ `"DriveGuard - รายงานสรุปสถิติรายคนขับ"` (font `NotoSansThai`, style `ThaiTitle` derived จาก `getSampleStyleSheet()["Title"]`) | ✅ Implement แล้ว (`report_service.py:141-144`) |
| **Header — โลโก้ระบบ** | ตำแหน่ง placeholder มุมซ้ายบน | ⚠️ **ยังไม่ implement** — ปัจจุบัน PDF ไม่มีโลโก้หรือภาพใดๆ มีแต่ข้อความ Title |
| **Header — วันที่ออกรายงาน** | เช่น `"ออกรายงานเมื่อ: 19 ก.ค. 2569 14:32"` | ⚠️ **ยังไม่ implement** — โค้ดปัจจุบันไม่มีการแทรก timestamp ที่สร้าง PDF ลงใน document เลย |
| **Table Body** | ตารางข้อมูลเดียวกับหัวข้อ 2 (คอลัมน์: ชื่อคนขับ, จำนวนทริป, เหตุการณ์ทั้งหมด, Watch, Warn, Critical) พร้อม `repeatRows=1` (หัวตารางซ้ำทุกหน้าถ้าข้อมูลยาวเกิน 1 หน้า) | ✅ Implement แล้ว |
| **Footer** (เลขหน้า, ชื่อระบบซ้ำ) | เช่น `"หน้า X / Y"` | ⚠️ **ยังไม่ implement** — `SimpleDocTemplate` ที่ใช้ไม่ได้กำหนด `onPage` callback สำหรับ footer/เลขหน้า |
| **Empty state** | ถ้าไม่มีคนขับในระบบเลย แสดงข้อความ `"ไม่มีข้อมูลคนขับในระบบ"` แทนตารางว่าง | ✅ Implement แล้ว (`report_service.py:154-155`) — ตอบโจทย์หลักการเดียวกับ CSV คือไม่ปล่อยไฟล์ว่างที่สับสน |

### 3.3 Table Styling (จากโค้ดจริง)

| คุณสมบัติ | ค่า |
|---|---|
| พื้นหลังหัวตาราง | `#343a40` (เทาเข้ม) |
| สีตัวอักษรหัวตาราง | ขาว |
| ฟอนต์ทุก cell | `NotoSansThai` |
| เส้นตาราง | grid สีเทา หนา 0.5pt |
| การจัดตำแหน่งคอลัมน์ที่ 2 เป็นต้นไป | กึ่งกลาง (`CENTER`) |
| สีพื้นหลังแถวข้อมูล (zebra) | สลับ ขาว / `#f8f9fa` |
| ขนาดกระดาษ | A4 (`reportlab.lib.pagesizes.A4`) |

### 3.4 Font Note — Noto Sans Thai

reportlab **ไม่มีฟอนต์ที่รองรับภาษาไทยติดตั้งมาด้วย** และ container ที่ deploy จริงบน Render (Linux base image) ก็ไม่มี Thai font ของระบบปฏิบัติการให้พึ่งพาเช่นกัน — ถ้าไม่แก้ปัญหานี้ ชื่อคนขับภาษาไทยใน PDF จะกลายเป็นกล่องสี่เหลี่ยม (tofu glyphs)

**วิธีแก้ที่ implement จริง:** bundle ไฟล์ฟอนต์ `NotoSansThai-Regular.ttf` มาเก็บไว้ใน repo ที่ `backend/app/assets/fonts/NotoSansThai-Regular.ttf` แล้ว register ครั้งเดียวตอนโหลดโมดูลด้วย `pdfmetrics.registerFont(TTFont("NotoSansThai", _FONT_PATH))` (`report_service.py:20-26`) ไฟล์ฟอนต์นี้ถูกแปลงจาก variable font ต้นฉบับให้เป็น static instance ด้วยเครื่องมือ `fonttools` ก่อนนำมาใช้ (บันทึกไว้ใน [requirement.md](../_Documents/requirement.md) แถวที่ 195 ของตาราง "ฟีเจอร์นอกขอบเขต requirement เดิม") ทุก element ใน PDF (title, header ตาราง, cell ข้อมูล) กำหนด `fontName="NotoSansThai"` อย่างสม่ำเสมอ

ผลการทดสอบ: ดาวน์โหลดจริงผ่านปุ่มในหน้า `/reports` แล้วยืนยันว่า PDF render ภาษาไทยได้ถูกต้อง ไม่เป็นกล่องสี่เหลี่ยม (`requirement.md:150`)

### 3.5 Filename Convention

| Endpoint | Content-Disposition filename |
|---|---|
| `GET /api/reports/drivers/summary.pdf` | `driveguard-driver-summary.pdf` |

Frontend ฝั่ง `downloadDriverSummaryPdf()` (`control-center/src/lib/api.ts:198-222`) ใช้ helper กลาง `downloadFile()` — fetch ผ่าน `authFetch` (แนบ JWT), แปลง response เป็น Blob, สร้าง object URL แล้วจำลองคลิก `<a download>` เพื่อดาวน์โหลดฝั่ง client โดยตั้งชื่อไฟล์ให้ตรงกับ `Content-Disposition` ของ backend ปุ่มบน UI แสดงข้อความ `"ส่งออกรายงานสรุป (PDF)"` และเปลี่ยนเป็น `"กำลังส่งออก..."` ระหว่างดาวน์โหลด ถ้าล้มเหลวและ backend ไม่ส่งข้อความเฉพาะมา จะ fallback เป็น `"ส่งออก PDF ไม่สำเร็จ"` (หรือ `"ดาวน์โหลดไฟล์ไม่สำเร็จ"` จาก `downloadFile` เองถ้า response ไม่ ok)

---

## 4. CSV Export — เหตุการณ์ทั้งหมด (Events Export)

### 4.1 ที่มา

Endpoint: `GET /api/reports/events.csv` → เรียกฟังก์ชัน `events_to_csv()` ใน `backend/app/services/report_service.py:93-125`

Response header: `Content-Disposition: attachment; filename=driveguard-events.csv`, `media type: text/csv`, ส่งกลับเป็น `StreamingResponse` (`backend/app/api/reports.py:31-46`)

### 4.2 Column Specification

Header row มี 8 คอลัมน์ ตามลำดับนี้ (เขียนด้วย Python `csv.writer`, ไม่ใช่การแปลงจาก `EventOut` schema ตรงๆ แต่ derive ฟิลด์ตรงกันทุกตัวยกเว้นเพิ่ม `driver_name`):

| ลำดับ | คอลัมน์ใน CSV | ที่มา | Type / Format | หมายเหตุ |
|---|---|---|---|---|
| 1 | `event_id` | `Event.id` | UUID (string) | Primary key ของเหตุการณ์ |
| 2 | `trip_id` | `Event.trip_id` | UUID (string) | อ้างอิงทริปที่เหตุการณ์นี้เกิดขึ้น |
| 3 | `driver_name` | resolve ผ่าน `_driver_names_by_trip()` (join Event → Trip → Driver) | string | คอลัมน์นี้**ไม่มีใน `EventOut` schema** — เพิ่มเข้ามาเฉพาะใน CSV export เพื่อให้อ่านง่ายโดยไม่ต้องเปิดตาราง `trips`/`drivers` แยก ถ้าหา driver ไม่เจอ (เช่น ข้อมูลไม่สมบูรณ์) จะใส่ `"-"` |
| 4 | `severity` | `Event.severity` | string (`watch`/`warn`/`critical`) | ตรงกับ `EventOut.severity` |
| 5 | `ear_value` | `Event.ear_value` | float หรือ `""` | ค่าว่างถ้า `None` (ไม่ใช่ `null`/`None` literal) |
| 6 | `mar_value` | `Event.mar_value` | float หรือ `""` | ค่าว่างถ้า `None` |
| 7 | `head_pose_value` | `Event.head_pose_value` | float หรือ `""` | ปัจจุบันค่านี้จะเป็นค่าว่างเสมอในทางปฏิบัติ เพราะยังไม่มีการคำนวณ head pose จริง (REQ-2.4 = ❌ ตาม [requirement.md](../_Documents/requirement.md)) — ดูหมายเหตุหัวข้อ 4.5 |
| 8 | `created_at` | `Event.created_at` | ISO-8601 string (`.isoformat()`) | เช่น `2569-07-19T14:32:05.123456` (ปี ค.ศ./พ.ศ. ตามที่เก็บใน DB — ระบบเก็บเป็น UTC timestamp มาตรฐาน) |

**เทียบกับ `EventOut` schema** (`backend/app/schemas/event.py:18-26`, ใช้เป็น response model ของ `GET /api/events`): มีฟิลด์ `id, trip_id, severity, ear_value, mar_value, head_pose_value, created_at` — CSV ใช้ฟิลด์ชุดเดียวกันทั้งหมด (เปลี่ยนชื่อ `id` → `event_id` ใน header) และเพิ่ม `driver_name` เป็นคอลัมน์พิเศษเพื่อประโยชน์การอ่านรายงาน

### 4.3 Filter Parameters

`events_to_csv()` เรียก `query_events(db, driver_id, trip_id, severity, date_from, date_to)` — **ฟังก์ชันเดียวกันกับที่ `GET /api/events` ใช้** (`backend/app/services/event_service.py:51-72`) จึงรองรับ filter ชุดเดียวกันทุกตัว:

| Query Parameter | Type | ผลของ filter |
|---|---|---|
| `driver_id` | UUID (optional) | กรองเฉพาะเหตุการณ์ของคนขับรายนี้ (join ผ่าน `Trip.driver_id`) |
| `trip_id` | UUID (optional) | กรองเฉพาะเหตุการณ์ของทริปนี้ |
| `severity` | string (optional) | กรองเฉพาะระดับที่ระบุ (`watch`/`warn`/`critical`) |
| `date_from` | datetime (optional) | เหตุการณ์ที่ `created_at >= date_from` |
| `date_to` | datetime (optional) | เหตุการณ์ที่ `created_at <= date_to` |

ถ้าไม่ระบุ query parameter ใดเลย จะ export **ทุกเหตุการณ์ในระบบ** เรียงจากใหม่ไปเก่า (`ORDER BY Event.created_at DESC`)

### 4.4 Edge Case — ไม่มีข้อมูลตามเงื่อนไข

ถ้า filter ที่ระบุไม่พบเหตุการณ์ใดเลย ฟังก์ชันยังคืนไฟล์ CSV ที่มี **แค่ header row** (8 คอลัมน์ตามหัวข้อ 4.2) แทนที่จะ error หรือคืนไฟล์ว่างเปล่าที่ไม่มีความหมาย — เปิดไฟล์แล้วผู้ใช้เห็นชื่อคอลัมน์ชัดเจนว่า query สำเร็จแต่ไม่มีแถวข้อมูล ตรงตาม negative case ของ REQ-5.4 ("หากไม่มีข้อมูลตามเงื่อนไขที่เลือก export ต้องปฏิเสธหรือสร้างไฟล์ที่ระบุชัดว่า 'ไม่มีข้อมูล'") — ในการ implement นี้เลือกแนวทาง "สร้างไฟล์ที่ระบุชัด" (มี header แต่ไม่มีข้อมูล) แทนการปฏิเสธ (reject) คำขอ

### 4.5 ⚠️ ข้อจำกัดที่ควรทราบ — `head_pose_value`

เนื่องจาก REQ-2.4 (ตรวจจับมุมก้ม/เอียงศีรษะ) ยังไม่ได้ implement ในระบบจริง (สถานะ ❌ ใน `requirement.md`) คอลัมน์ `head_pose_value` ในไฟล์ CSV (และฟิลด์เดียวกันในหน้าจอ event history หัวข้อ 5) จะเป็นค่าว่างสำหรับทุกแถวเสมอในทางปฏิบัติ — โครงสร้าง schema/CSV รองรับค่านี้ไว้แล้วล่วงหน้า แต่ยังไม่มีข้อมูลจริงมาเติม จนกว่าจะ implement การคำนวณ head pose ฝั่ง `driver-client`

### 4.6 Filename Convention

| Endpoint | Content-Disposition filename |
|---|---|
| `GET /api/reports/events.csv` | `driveguard-events.csv` |

Frontend ฝั่ง `downloadEventsCsv()` (`control-center/src/lib/api.ts:198-222`) ใช้ helper กลาง `downloadFile()` เดียวกับ PDF (หัวข้อ 3.5) ปุ่มบน UI แสดงข้อความ `"ส่งออกเหตุการณ์ทั้งหมด (CSV)"` และเปลี่ยนเป็น `"กำลังส่งออก..."` ระหว่างดาวน์โหลด ถ้าล้มเหลวและ backend ไม่ส่งข้อความเฉพาะมา จะ fallback เป็น `"ส่งออก CSV ไม่สำเร็จ"`

> **⚠️ หมายเหตุ:** ปุ่ม CSV บนหน้า `/reports` ปัจจุบัน**ไม่มี UI ให้เลือก filter ก่อน export** (ไม่มี dropdown เลือก driver/severity/ช่วงวันที่ก่อนกดปุ่ม) — เมื่อกดปุ่มจะเรียก `GET /api/reports/events.csv` โดยไม่ส่ง query parameter ใดเลย ผลคือ export **ทุกเหตุการณ์ในระบบทั้งหมด** เสมอ แม้ backend จะรองรับ filter ครบ 5 ตัวตามหัวข้อ 4.3 ก็ตาม การใช้ filter จริงในปัจจุบันทำได้เฉพาะผ่านการเรียก endpoint ตรงๆ (เช่น ผ่าน API client หรือแก้ query string เอง) ไม่ใช่ผ่านหน้าเว็บ — นี่คือช่องว่างระหว่างความสามารถของ backend กับ UI ที่ยังไม่ได้เชื่อมกันสมบูรณ์

---

## 5. ประวัติเหตุการณ์รายคนขับ (Event History — หน้า DriverDetail)

### 5.1 ที่มา

หน้า `/drivers/{driver_id}` (component `control-center/src/components/DriverDetail.tsx`) ส่วน **"ประวัติเหตุการณ์ (จากฐานข้อมูลจริง)"** — ดึงข้อมูล event ทั้งหมดของคนขับรายนั้นมาแสดง (คำขอ backend ที่รองรับ query นี้คือ `GET /api/events?driver_id=...` ซึ่งจำกัดสิทธิ์ผู้เรียกเป็น operator/admin เท่านั้น) แล้วจัดการ pagination/แสดงผลทั้งหมดฝั่ง client (React state)

### 5.1.1 สรุปรายวันย้อนหลัง 14 วัน (Daily History)

นอกจากตารางประวัติเหตุการณ์แบบ pagination แล้ว หน้า `DriverDetail.tsx` ยังมีส่วน **"สรุปรายวันย้อนหลัง 14 วัน"** ที่ดึงข้อมูลจาก endpoint ใหม่ `GET /api/reports/drivers/{driver_id}/history` (query `days`, ค่าคงที่ฝั่ง frontend `HISTORY_DAYS = 14`, backend รองรับช่วง `1 ≤ days ≤ 90` — ถ้านอกช่วงตอบ 400 `"days ต้องอยู่ระหว่าง 1-90"`, ถ้าไม่พบคนขับตอบ 404 `"ไม่พบคนขับรายนี้"`) โดยเรียกพร้อมกัน (parallel) กับการดึง event history

ฟังก์ชัน `driver_history()` (`backend/app/services/report_service.py`) จัดกลุ่มทริปและเหตุการณ์ตามวัน แล้วเติมค่า 0 ให้ทุกวันในช่วงที่ไม่มีข้อมูล เพื่อไม่ให้ series มีวันขาดหาย ผลลัพธ์คือ `DriverHistory { driver_id, driver_name, days: DailyDriverStat[] }` โดยแต่ละวันมีฟิลด์ `date, trip_count, event_count, watch_count, warn_count, critical_count`

ส่วนแสดงผลบนหน้าจอมี 2 ส่วน:
- **การ์ดเปรียบเทียบวันนี้กับเมื่อวาน**: 4 การ์ดสถิติ ได้แก่ จำนวนเหตุการณ์รวมวันนี้ (พร้อม badge ▲/▼ เทียบกับเมื่อวาน), Watch วันนี้, Warn วันนี้, Critical วันนี้ (ตัวแดง)
- **ตารางรายวัน**: ตาราง Bootstrap `table-sm table-hover` เรียงจากวันล่าสุดไปเก่าสุด คอลัมน์: วันที่ (แบบไทย `th-TH`), ทริป, เหตุการณ์รวม, Watch, Warn, Critical (ไฮไลต์แดง/ตัวหนาถ้ามากกว่า 0)

> **หมายเหตุ:** ตารางรายวันบนหน้าจอถูก fix ไว้ที่ 14 วันตามค่าคงที่ฝั่ง frontend แม้ backend endpoint จะรองรับพารามิเตอร์ `days` ตั้งแต่ 1-90 วันก็ตาม — ปัจจุบัน UI ยังไม่มีช่องทางให้ผู้ใช้เลือกเปลี่ยนช่วงวันที่แสดงผล

### 5.2 คอลัมน์บนหน้าจอ

| คอลัมน์ | ที่มา (field) | รูปแบบการแสดงผล |
|---|---|---|
| เวลา | `event.created_at` | `new Date(...).toLocaleString("th-TH")` — แสดงเป็นวันที่/เวลาแบบไทย |
| ระดับ | `event.severity` | Badge สี ตาม `SEVERITY_CONFIG` (ดูหัวข้อ 5.4) |
| EAR | `event.ear_value` | ทศนิยม 2 ตำแหน่ง (`.toFixed(2)`) หรือ `"-"` ถ้าเป็น `null` |
| MAR | `event.mar_value` | ทศนิยม 2 ตำแหน่ง หรือ `"-"` ถ้าเป็น `null` |
| Head Pose | `event.head_pose_value` | ทศนิยม 2 ตำแหน่ง หรือ `"-"` ถ้าเป็น `null` — ⚠️ ในทางปฏิบัติจะเป็น `"-"` ทุกแถวเสมอ (เหตุผลเดียวกับหัวข้อ 4.5) |

### 5.3 Pagination

- ขนาดหน้า (`PAGE_SIZE`) = **10 รายการ/หน้า** คงที่ (ค่าคงที่ในโค้ด `DriverDetail.tsx:16`) — ตรงกับที่บันทึกไว้ใน [requirement.md](../_Documents/requirement.md) หัวข้อ "ฟีเจอร์ที่ทำแล้วแต่อยู่นอกขอบเขต requirement เดิม" แถว "Pagination ประวัติเหตุการณ์" ว่า "หน้า `DriverDetail.tsx` แบ่งหน้าละ 10 รายการ"
- Pagination เป็นแบบ **client-side**: ดึง event ทั้งหมดของคนขับรายนั้นมาครั้งเดียว แล้ว slice array ด้วย `page`/`PAGE_SIZE` ในเบราว์เซอร์ — ไม่ใช่ server-side pagination (ไม่มี `LIMIT`/`OFFSET` ส่งไปที่ backend)
- แสดงข้อความสรุปตำแหน่งหน้า: `"แสดง {start}–{end} จาก {total} เหตุการณ์"`
- ปุ่มเปลี่ยนหน้า: `"ก่อนหน้า"` / `"ถัดไป"` และตัวเลขหน้าปัจจุบัน (`{currentPage} / {totalPages}`) แบบ Bootstrap `btn-group` ปุ่มจะ disable อัตโนมัติเมื่ออยู่หน้าแรก/หน้าสุดท้าย
- Empty state: ถ้าคนขับยังไม่มีเหตุการณ์เลย แสดง `"ยังไม่มีเหตุการณ์ของคนขับรายนี้"` แทนตารางว่าง (ตอบโจทย์ negative case ของ REQ-4.3)

### 5.4 Severity Badge Config (`control-center/src/lib/severity.ts`)

| Severity value | ป้ายกำกับ (label) | สี badge |
|---|---|---|
| `normal` | ปกติ | `bg-success-subtle text-success-emphasis` |
| `watch` | เฝ้าระวัง | `bg-info-subtle text-info-emphasis` |
| `warn` | เตือน | `bg-warning-subtle text-warning-emphasis` |
| `critical` | วิกฤต | `bg-danger text-white` |

### 5.5 ⚠️ Filter UI — ช่องว่างระหว่างที่ backend รองรับกับที่หน้าจอมีจริง

Backend endpoint `GET /api/events` รองรับ filter ครบ 5 พารามิเตอร์ (`driver_id`, `trip_id`, `severity`, `date_from`, `date_to` — ดูหัวข้อ 4.3) ตาม REQ-5.3 แต่**หน้า `DriverDetail.tsx` ในโค้ดปัจจุบันไม่มี dropdown หรือ input ใดๆ ให้ผู้ใช้เลือกกรองตามระดับความรุนแรง (severity) หรือช่วงวันที่ (date range) เลย** — หน้านี้ fix พารามิเตอร์ `driver_id` เป็นคนขับรายที่กำลังดูอยู่เท่านั้น แล้วดึง event ทั้งหมดของคนขับคนนั้นมาทั้งชุด จากนั้นทำ pagination ฝั่ง client ล้วนๆ ตามหัวข้อ 5.3

กล่าวคือ:
- **REQ-5.3 (filter ตามคนขับ)** — ทำได้ผ่าน routing ของหน้า (`/drivers/{driver_id}` = filter ตาม driver_id โดยปริยาย) ✅
- **REQ-5.3 (filter ตามระดับ/severity)** — ยังไม่มี UI ควบคุมบนหน้าจอนี้ ⚠️ (มีเฉพาะฝั่ง backend endpoint ที่รองรับ query param แต่ frontend ยังไม่เรียกใช้ผ่าน UI)
- **REQ-5.3 (filter ตามช่วงเวลา/date range)** — ยังไม่มี UI ควบคุมบนหน้าจอนี้เช่นกัน ⚠️

ตาราง `requirement.md` ระบุสถานะ REQ-5.3 เป็น ✅ โดยอ้างอิงหลักฐานจากความสามารถของ `GET /api/events` เอง ("filter ได้ตาม driver_id/trip_id/severity/date_from/date_to") ซึ่งถูกต้องในระดับ API — แต่เอกสารฉบับนี้ขอบันทึกเพิ่มเติมให้ชัดว่า **ความสามารถ filter ระดับ severity/date range ยังไม่ถูกเปิดใช้งานผ่านหน้าจอ Event History ของ control-center** ทีมพัฒนาควรพิจารณาเพิ่ม dropdown เลือก severity และ date-range picker ในหน้า `DriverDetail.tsx` เพื่อให้ operator ใช้ประโยชน์จาก filter ฝั่ง backend ได้เต็มที่ในรอบพัฒนาถัดไป

---

## 6. สรุปช่องว่าง (Known Gaps) ที่ควรพิจารณาในรอบพัฒนาถัดไป

| # | ช่องว่าง | ผลกระทบ | อ้างอิง |
|---|---|---|---|
| 1 | PDF export ไม่มีโลโก้ระบบ, วันที่ออกรายงาน, และ footer/เลขหน้า | รายงานที่พิมพ์ออกมาไม่มีข้อมูล provenance (ใครออก เมื่อไร) ชัดเจน | หัวข้อ 3.2 |
| 2 | ปุ่ม CSV export บนหน้า `/reports` ไม่มี UI เลือก filter ก่อนดาวน์โหลด (export ทุกเหตุการณ์เสมอ) | operator ไม่สามารถ export เฉพาะช่วงที่สนใจผ่านหน้าเว็บได้ ต้อง export ทั้งหมดแล้วกรองเองภายหลัง | หัวข้อ 4.6 |
| 3 | หน้า Event History (`DriverDetail.tsx`) ไม่มี dropdown filter severity/date range แม้ backend endpoint รองรับ | ใช้ประโยชน์จาก REQ-5.3 ได้ไม่เต็มที่ผ่านหน้าจอ ต้องพึ่งเรียก API ตรงถ้าจะกรอง | หัวข้อ 5.5 |
| 4 | คอลัมน์ `head_pose_value` (ทั้งใน CSV และหน้าจอ) จะว่างเสมอในทางปฏิบัติ เพราะ REQ-2.4 (head pose detection) ยังไม่ implement | รายงานมีคอลัมน์ที่ไม่มีข้อมูลจริงอยู่เสมอ อาจทำให้ผู้ใช้เข้าใจผิดว่าเป็น bug | หัวข้อ 4.5, 5.2, [requirement.md](../_Documents/requirement.md) REQ-2.4 |
| 5 | ไม่มีการทดสอบ performance/stress สำหรับ export ไฟล์ CSV/PDF กับข้อมูลขนาดใหญ่ (เช่น หลายหมื่น event) | ⚠️ ไม่มีหลักฐานว่าระบบ export ได้เร็ว/เสถียรแค่ไหนเมื่อข้อมูลโตขึ้นมาก — ยังไม่เคยวัด | ไม่มีการทดสอบนี้ในโค้ด/เอกสารที่มีอยู่ |
| 6 | Pagination ของ Event History เป็นแบบ client-side (ดึง event ทั้งหมดของคนขับมาก่อนแล้วค่อย slice) ไม่ใช่ server-side pagination | ถ้าคนขับรายหนึ่งมี event สะสมจำนวนมากมาก (เช่น หลักหมื่น) หน้าเว็บจะโหลดข้อมูลทั้งหมดมาที่ browser ก่อนเสมอ แม้จะแสดงแค่ 10 แถว/หน้า | หัวข้อ 5.3 |

ช่องว่างทั้งหมดข้างต้นเป็นข้อสังเกตเพิ่มเติมจากการอ่านโค้ดจริงประกอบเอกสารนี้ ไม่ใช่ requirement ที่ล้มเหลว (REQ-5.2/5.3/5.4 ยังคงสถานะ ✅ ตาม [requirement.md](../_Documents/requirement.md) เพราะ acceptance criteria ที่ระบุไว้เดิมผ่านครบ) แต่เป็นรายละเอียดระดับ UX/completeness ที่ควรบันทึกไว้เพื่อวางแผนงานต่อ

---

## เอกสารอ้างอิง

- [README.md](../README.md) — ภาพรวมระบบ, ตาราง API endpoints (บรรทัด 369-371 สำหรับ reports)
- [requirement.md](../_Documents/requirement.md) — REQ-5.1 ถึง REQ-5.4, ตารางสถานะการพัฒนาจริง, รายการฟีเจอร์นอกขอบเขต (Noto Sans Thai font, Pagination)
- [06-Database-Design.md](./06-Database-Design.md) — โครงสร้างตาราง `events`, `trips`, `drivers` ที่รายงานทั้งหมดในเอกสารนี้ query ข้อมูลมา
- [SRS.md](../_Documents/SRS.md) — ข้อกำหนดเชิงฟังก์ชันต้นทางของ REQ-5.x
