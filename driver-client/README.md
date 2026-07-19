# DriveGuard — Driver Client

แอปฝั่ง **คนขับ** ของระบบ DriveGuard (Next.js 16, App Router) — รันตรวจจับความง่วงในเบราว์เซอร์ของคนขับเอง

## หน้าที่ของแอปนี้

- **เข้าสู่ระบบ** ด้วยบัญชีคนขับ (อีเมล/รหัสผ่านที่ admin ตั้งให้)
- **ยืนยันใบหน้า (2FA)** ก่อนเริ่มทริป ถ้าคนขับลงทะเบียนใบหน้าไว้ — ใช้ `face-api.js` ในเบราว์เซอร์ (REQ-1.3)
- **Calibration + Liveness** — วัดค่าพื้นฐานดวงตา ~3 วิ และตรวจการกระพริบตาจริง (กันรูปถ่ายหลอกกล้อง, REQ-2.7)
- **ตรวจจับความง่วงแบบ real-time** ด้วย MediaPipe FaceLandmarker: ตาปิดนาน (EAR), หาว (MAR), สัปหงก/ก้มหน้า (head pose)
- **แจ้งเตือนด้วยเสียง beep** (warn/critical ต่างกัน) ผ่าน Web Audio API
- **ส่ง event เข้า backend** เมื่อถึงระดับ warn/critical — มีคิว retry ถ้าเน็ตหลุด event ไม่หาย (REQ-3.2)
- **รับข้อความจาก operator** แบบ real-time ผ่าน WebSocket (REQ-3.3)
- รองรับ **มือถือ** และ **theme สว่าง/มืด/ระบบ**

## เทคโนโลยีหลัก

| ส่วน | ใช้ |
|---|---|
| Framework | Next.js 16 (App Router), React 19 |
| Face landmark | `@mediapipe/tasks-vision` (WASM, self-host ที่ `public/wasm`, `public/models`) |
| Face recognition | `face-api.js` (self-host ที่ `public/face-models`) |
| Rule model (เสริม) | `@tensorflow/tfjs` โหลดโมเดล TFJS ที่ admin เปิดใช้งาน |
| UI | Bootstrap 5 |

> **หมายเหตุ Next.js 16:** เวอร์ชันนี้มี breaking change จากที่คุ้นเคย — ดู `AGENTS.md` และอ่าน `node_modules/next/dist/docs/` ก่อนแก้โค้ด

## รันในเครื่อง (Local Development)

ต้องมี **backend รันอยู่ก่อน** (ดู [`../backend/README.md`](../backend/README.md)) — default ชี้ไป `http://localhost:8000`

```bash
npm install
npm run dev          # → http://localhost:3000
```

สร้างไฟล์ `.env.local` ถ้าต้องการชี้ backend ไปที่อื่น:

```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

> **สำคัญ:** `NEXT_PUBLIC_API_URL` ถูก inline ตอน build (ไม่ใช่ runtime) — ถ้าเปลี่ยนต้อง rebuild
> client จะแปลง `http://` เป็น `ws://` เองสำหรับ WebSocket (ไม่มีตัวแปร `NEXT_PUBLIC_WS_URL` แยก)

## Testing

26 Vitest unit tests ครอบคลุม `drowsiness.ts` (EAR/MAR/head-pose classification logic) และ `eventQueue.ts` (offline retry queue):

```bash
npm test           # รันครั้งเดียว (vitest run)
npm run test:watch # watch mode
```

> ไม่มีการ mock กล้อง/MediaPipe/face-api.js ใน unit test เหล่านี้ — เทส logic ล้วนๆ ของ `lib/*.ts` เท่านั้น flow ที่ต้องใช้กล้องจริง (face verify, liveness, drowsiness detection แบบ end-to-end) ทดสอบผ่าน E2E บางส่วน (login/ready-screen) และด้วยมือสำหรับส่วนที่เหลือ — ดู [`../e2e/README.md`](../e2e/README.md)

## Build / Production

```bash
npm run build        # สร้าง .next/standalone (output: "standalone")
npm start            # dev-style start
# หรือรัน standalone server โดยตรง:
node .next/standalone/server.js
```

## รันด้วย Docker

มี `Dockerfile` (multi-stage, standalone output, non-root) — ปกติรันผ่าน `docker compose` ที่ root ของ repo:

```bash
# ที่ root ของ repo (รันทั้งระบบ)
docker compose up --build     # driver-client → http://localhost:3000
```

## โครงสร้างสำคัญ

```
src/
├── app/                       # หน้า Next.js (App Router)
├── components/
│   ├── DriverScreen.tsx       # หน้าจอหลัก (login/ready/face-verify/calibrate/active)
│   ├── FaceVerifyScreen.tsx   # ยืนยันใบหน้าก่อนเริ่มทริป
│   └── ThemeToggle.tsx
└── lib/
    ├── drowsiness.ts          # คำนวณ EAR/MAR/head pose + จำแนก severity
    ├── useFaceLandmarker.ts   # MediaPipe loop
    ├── useCalibration.ts      # baseline + liveness (blink)
    ├── useFaceRecognition.ts  # face-api.js descriptor
    ├── useRuleModel.ts        # โหลด+รัน TFJS rule model
    ├── useDriverMessageSocket.ts  # รับข้อความ operator
    ├── eventQueue.ts          # คิว retry event กันเน็ตหลุด
    ├── beep.ts                # เสียงเตือน
    └── api.ts                 # เรียก REST + จัดการ session
```
