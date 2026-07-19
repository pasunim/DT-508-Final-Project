# DriveGuard — Control Center

แดชบอร์ดฝั่ง **ศูนย์ควบคุม** ของระบบ DriveGuard (Next.js 16, App Router) — สำหรับ admin/operator

## หน้าที่ของแอปนี้

- **Dashboard** — แสดงคนขับทั้งหมดเป็น grid พร้อมสีตามระดับความเสี่ยงล่าสุด อัปเดต **real-time** ผ่าน WebSocket ไม่ต้อง refresh (REQ-4.1/4.2)
- **จัดการคนขับ** — ลงทะเบียน/ลบ, ตั้งบัญชี login, รีเซ็ตรหัสผ่าน, **ลงทะเบียนใบหน้า** (ถ่ายผ่านกล้อง สกัด descriptor ด้วย `face-api.js` ส่งเฉพาะ vector ไม่เก็บภาพดิบ)
- **รายละเอียดคนขับ** — ประวัติเหตุการณ์ (pagination) + **ส่งข้อความ/เสียงเตือนกลับหาคนขับ** แบบ real-time (REQ-3.3)
- **รายงาน** — สรุปสถิติรายคนขับ + export **CSV/PDF** (PDF รองรับภาษาไทย)
- **Rule Model** — อัปโหลด/validate/เปิด-ปิด โมเดล TFJS เสริม (REQ-6.x)
- **theme สว่าง/มืด/ระบบ**

> เฉพาะ role `admin`/`operator` เท่านั้นที่เข้าถึงได้ — คนขับ (`driver`) ล็อกอินที่นี่ไม่ได้

## เทคโนโลยีหลัก

| ส่วน | ใช้ |
|---|---|
| Framework | Next.js 16 (App Router), React 19 |
| Face recognition | `face-api.js` (self-host ที่ `public/face-models`) — ใช้ตอนลงทะเบียนใบหน้า |
| Real-time | WebSocket (`useControlCenterSocket.ts`) auto-reconnect exponential backoff |
| UI | Bootstrap 5 |

> **หมายเหตุ Next.js 16:** เวอร์ชันนี้มี breaking change จากที่คุ้นเคย — ดู `AGENTS.md` และอ่าน `node_modules/next/dist/docs/` ก่อนแก้โค้ด

## รันในเครื่อง (Local Development)

ต้องมี **backend รันอยู่ก่อน** (ดู [`../backend/README.md`](../backend/README.md)) — default ชี้ไป `http://localhost:8000`

```bash
npm install
npm run dev -- -p 3002     # → http://localhost:3002 (ใช้ port 3002 เพื่อไม่ชนกับ driver-client)
```

`.env.local` (ถ้าต้องการชี้ backend ที่อื่น):

```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

> `NEXT_PUBLIC_API_URL` inline ตอน build — เปลี่ยนแล้วต้อง rebuild; client แปลงเป็น `ws://` เองสำหรับ WebSocket

**บัญชีทดสอบ** (จาก seed): `admin@driveguard.app` / `admin123`, `operator@driveguard.app` / `operator123`

## Build / Production

```bash
npm run build        # สร้าง .next/standalone (output: "standalone")
node .next/standalone/server.js
```

## รันด้วย Docker

มี `Dockerfile` (multi-stage, standalone, non-root) — ปกติรันผ่าน `docker compose` ที่ root:

```bash
# ที่ root ของ repo
docker compose up --build     # control-center → http://localhost:3002
```

## Testing

`control-center` ไม่มี unit test แยกของตัวเอง (ไม่มี business logic ซับซ้อนแบบ `drowsiness.ts` ของ driver-client) — ครอบคลุมด้วย **Playwright E2E** จากโฟลเดอร์ `e2e/` ที่ root แทน: login (admin/operator), dashboard real-time grid, drivers management, reports export (CSV/PDF) — รวม 11 tests เฉพาะฝั่ง control-center (จาก 16 tests ทั้งหมดของ E2E suite)

```bash
cd ../e2e
npm test                        # รันทั้ง suite (ทั้ง control-center และ driver-client)
npm run test:control-center     # รันเฉพาะ control-center
```

ดูวิธีตั้งค่าเต็ม (test DB แยก, ports, env vars) ที่ [`../e2e/README.md`](../e2e/README.md)

## หน้า (routes)

```
/                    Dashboard (grid คนขับ real-time)
/login               เข้าสู่ระบบ admin/operator
/drivers             จัดการคนขับ (CRUD + ใบหน้า + บัญชี)
/drivers/[id]        รายละเอียด + ประวัติ + ส่งข้อความ
/reports             สรุปสถิติ + export CSV/PDF
/rule-models         จัดการ TFJS rule model
```
