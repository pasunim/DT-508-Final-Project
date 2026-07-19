// สร้าง test driver ผ่าน API จริง (ไม่แตะ DB ตรงๆ) โดยใช้บัญชี admin ที่ seed ไว้แล้ว
// (backend/app/seed.py) — รันครั้งเดียวก่อนทุก test suite ผลลัพธ์ (email/password ของ
// driver) ถูกส่งต่อให้ test ผ่าน env var เพื่อไม่ต้อง seed ซ้ำทุกไฟล์ test

const API_URL = process.env.API_URL ?? "http://localhost:8000";
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "admin@driveguard.app";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "admin123";

export const E2E_DRIVER_EMAIL = "e2e-driver@driveguard.app";
export const E2E_DRIVER_PASSWORD = "e2edriver123";

async function globalSetup() {
  const loginRes = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  if (!loginRes.ok) {
    throw new Error(
      `E2E global-setup: เข้าสู่ระบบ admin ไม่สำเร็จ (${loginRes.status}) — ตรวจสอบว่า:\n` +
        `  1) backend รันอยู่ที่ ${API_URL}\n` +
        `  2) รัน migration แล้ว (alembic upgrade head)\n` +
        `  3) seed ผู้ใช้ admin/operator แล้ว (python -m app.seed)`,
    );
  }
  const { access_token: token } = await loginRes.json();

  // idempotent: ถ้ามี driver ทดสอบอยู่แล้ว (รัน E2E ซ้ำโดยไม่ล้าง DB) ให้ข้ามการสร้าง
  const existingRes = await fetch(`${API_URL}/api/drivers`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const existing = existingRes.ok ? await existingRes.json() : [];
  const alreadyExists = existing.some(
    (d: { email: string | null }) => d.email === E2E_DRIVER_EMAIL,
  );
  if (alreadyExists) return;

  const createRes = await fetch(`${API_URL}/api/drivers`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      name: "E2E ทดสอบ คนขับ",
      license_no: `E2E-${Date.now()}`,
      consent: true,
      email: E2E_DRIVER_EMAIL,
      password: E2E_DRIVER_PASSWORD,
    }),
  });
  if (!createRes.ok) {
    const body = await createRes.text();
    throw new Error(`E2E global-setup: สร้าง test driver ไม่สำเร็จ (${createRes.status}) ${body}`);
  }
}

export default globalSetup;
