# DriveGuard E2E (Playwright)

ครอบคลุม flow ที่ automate ได้จริงโดยไม่ต้องพึ่งกล้อง/ใบหน้าจริง:
login (admin/operator/driver), operator dashboard, drivers management,
reports export (CSV/PDF), driver-client login + หน้า "พร้อมเริ่มทริป"

**ไม่ครอบคลุม**: face verify, drowsiness detection, liveness/calibration —
ต้องใช้กล้องจริงหน้าเครื่อง ทดสอบด้วยมือเท่านั้น (ตามที่ตกลงกับผู้ใช้ไว้)

## รันครั้งแรก

```bash
npm install
npx playwright install --with-deps chromium
```

## เตรียมระบบก่อนรัน (สำคัญ: ใช้ database แยกจาก dev/Neon เสมอ)

E2E ต้องมี backend + ทั้งสอง frontend รันอยู่จริง ชี้ไปที่ database ที่แยกจาก
dev (Neon) และแยกจาก pytest test DB (port 5433 ใช้ชื่อ db คนละตัวได้)

```bash
# 1. เตรียม database ว่างสำหรับ E2E (ตัวอย่างใช้ container เดียวกับ pytest แต่คนละ database)
docker exec <pg-container> psql -U test -d postgres -c "CREATE DATABASE driveguard_e2e"

# 2. migrate + seed admin/operator
cd backend
DATABASE_URL="postgresql+psycopg://test:test@localhost:5433/driveguard_e2e" alembic upgrade head
DATABASE_URL="postgresql+psycopg://test:test@localhost:5433/driveguard_e2e" python -m app.seed

# 3. รัน backend (ต้องเปิด CORS ให้ตรงกับพอร์ตที่ frontend จะรัน)
DATABASE_URL="postgresql+psycopg://test:test@localhost:5433/driveguard_e2e" \
JWT_SECRET="e2e-test-secret-not-for-production-32bytes" \
CORS_ORIGINS="http://localhost:3010,http://localhost:3011" \
uvicorn app.main:app --host 0.0.0.0 --port 8090

# 4. รัน frontend ทั้งสองตัว (คนละ terminal) ชี้ไปที่ backend E2E
cd driver-client && NEXT_PUBLIC_API_URL=http://localhost:8090 npm run dev -- -p 3010
cd control-center && NEXT_PUBLIC_API_URL=http://localhost:8090 npm run dev -- -p 3011
```

## รัน test

```bash
API_URL=http://localhost:8090 \
CONTROL_CENTER_URL=http://localhost:3011 \
DRIVER_CLIENT_URL=http://localhost:3010 \
npm test
```

`global-setup.ts` จะ login ด้วยบัญชี admin ที่ seed ไว้ แล้วสร้าง driver ทดสอบ
(`e2e-driver@driveguard.app`) ผ่าน API จริงโดยอัตโนมัติ — idempotent, รันซ้ำได้
โดยไม่ error (ข้ามถ้ามีอยู่แล้ว)

รันเฉพาะแอปใดแอปหนึ่ง:

```bash
npm run test:control-center
npm run test:driver-client
```

ดู UI runner (debug ทีละ test):

```bash
npm run test:ui
```

## Environment variables ที่ปรับได้

| ตัวแปร | default | ใช้ทำอะไร |
|---|---|---|
| `API_URL` | `http://localhost:8000` | backend ที่ global-setup ใช้สร้าง test driver |
| `CONTROL_CENTER_URL` | `http://localhost:3002` | base URL ของ control-center ใน Playwright config |
| `DRIVER_CLIENT_URL` | `http://localhost:3000` | base URL ของ driver-client ใน Playwright config |
| `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` | บัญชี seed มาตรฐาน | ใช้ login เป็น admin ทั้งใน setup และใน spec |
| `E2E_OPERATOR_EMAIL` / `E2E_OPERATOR_PASSWORD` | บัญชี seed มาตรฐาน | ใช้ทดสอบ login เป็น operator |

## ทำไมไม่ใช้ docker-compose.yml ตัวหลักตรงๆ

`docker-compose.yml` ที่ root เป็น environment สำหรับ dev/deploy จริง (มี
volume ข้อมูลถาวร) — E2E ควรรันบน database ที่สร้าง/ทำลายได้อิสระในทุกรอบ CI
โดยไม่เสี่ยงชนกับข้อมูล dev จึงแนะนำให้ตั้ง database แยก (เช่น
`driveguard_e2e`) แทนการรันทับ compose stack ตรงๆ
