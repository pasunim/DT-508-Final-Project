# Deploy DriveGuard บน AWS EC2 (self-host, docker-compose + Nginx + HTTPS)

โดเมนที่ใช้ (ตัวอย่างในเอกสารนี้ — ของจริงคือโดเมนที่คุณเป็นเจ้าของบน Cloudflare):

| Service          | โดเมน                  | Container port (bind 127.0.0.1) |
| ---------------- | --------------------------- | ------------------------------- |
| driver-client    | `driver.pasu.app`         | 3000                            |
| control-center   | `control-center.pasu.app` | 3002                            |
| backend (API+WS) | `driver-api.pasu.app`     | 8000                            |

db (5432) และ redis (6379) **ไม่เปิดสู่ public** — ใช้กันเองใน docker network ภายใน

---

## 1. เตรียม EC2 instance

- Ubuntu 22.04/24.04 LTS, อย่างน้อย `t3.medium` (2 vCPU / 4GB RAM), disk ≥ 20GB
- Security Group เปิดเฉพาะ:
  - `22` (SSH) — จำกัด source เป็น IP ของคุณเท่านั้น
  - `80`, `443` (HTTP/HTTPS) — เปิดกว้าง (0.0.0.0/0) เพราะ Nginx + Let's Encrypt ต้องใช้
  - **ห้ามเปิด** 3000/3002/8000/5432/6379 สู่ public — compose bind แค่ 127.0.0.1 อยู่แล้ว
- จอง **Elastic IP** แล้วผูกกับ instance (กัน IP เปลี่ยนตอน restart — ต้องรู้ IP นี้ก่อนตั้ง DNS)

## 2. ตั้ง DNS บน Cloudflare

เพิ่ม A record ชี้ไปที่ Elastic IP ของ EC2 (ตอนแรกตั้ง Proxy status เป็น **DNS only** ก่อน เพื่อให้ Certbot verify domain ได้ตรงๆ — เปลี่ยนเป็น Proxied ทีหลังได้ถ้าต้องการ):

```
A   driver.pasu.app            <Elastic-IP>   DNS only
A   control-center.pasu.app    <Elastic-IP>   DNS only
A   driver-api.pasu.app        <Elastic-IP>   DNS only
```

รอ DNS propagate (เช็คด้วย `dig driver.pasu.app` จากเครื่อง local จนกว่าจะเห็น IP ถูกต้อง)

## 3. ติดตั้ง Docker + Nginx + Certbot บน EC2

```bash
sudo apt update && sudo apt install -y docker.io docker-compose-plugin nginx certbot python3-certbot-nginx
sudo usermod -aG docker $USER
# logout แล้ว ssh เข้าใหม่ให้ group มีผล
```

## 4. Clone repo + ตั้งค่า .env

```bash
git clone <your-repo-url> driveguard
cd driveguard
cp .env.example .env
```

แก้ `.env`:

- `POSTGRES_PASSWORD` → รหัสผ่านสุ่มที่แข็งแรง
- `JWT_SECRET` → รันคำสั่ง `openssl rand -hex 32` แล้วเอาผลลัพธ์มาใส่
- `CORS_ORIGINS` / `NEXT_PUBLIC_API_URL` → ตรวจว่าเป็นโดเมนจริงถูกต้องแล้ว (ค่า default ในไฟล์ตรงกับโดเมนที่ตกลงกันไว้)

## 5. รัน docker compose (ครั้งแรก — ยังไม่มี HTTPS ก็รันได้ เพราะ Nginx คุยกับ container ผ่าน localhost)

```bash
docker compose up --build -d
docker compose ps        # เช็คว่าทุก service healthy/running
docker compose exec backend python -m app.seed   # seed admin/operator ครั้งแรก
```

ทดสอบว่า backend ตอบผ่าน localhost ก่อนไปต่อ:

```bash
curl http://127.0.0.1:8000/api/health
```

## 6. ตั้ง Nginx reverse proxy

```bash
sudo cp deploy/nginx/driveguard.conf /etc/nginx/sites-available/driveguard.conf
sudo ln -s /etc/nginx/sites-available/driveguard.conf /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default   # ปิด default site กันชนกัน
sudo nginx -t                                  # ตรวจ syntax ก่อน reload
sudo systemctl reload nginx
```

ทดสอบว่าแต่ละโดเมนตอบผ่าน HTTP ก่อน (ยังไม่มี SSL):

```bash
curl -H "Host: driver-api.pasu.app" http://127.0.0.1/api/health
```

## 7. ขอ HTTPS certificate ด้วย Certbot (Let's Encrypt)

```bash
sudo certbot --nginx -d driver.pasu.app -d control-center.pasu.app -d driver-api.pasu.app
```

Certbot จะแก้ `driveguard.conf` ให้เองเพื่อเพิ่ม `listen 443 ssl` + redirect HTTP→HTTPS และตั้ง auto-renew ให้อัตโนมัติ (ทดสอบ renew ด้วย `sudo certbot renew --dry-run`)

## 8. ทดสอบทั้งระบบ

```bash
curl https://driver-api.pasu.app/api/health
```

เปิด `https://driver.pasu.app` และ `https://control-center.pasu.app` ในเบราว์เซอร์ ทดสอบ login และ WebSocket (control-center ควรแสดง "เชื่อมต่อแล้ว (real-time)")

---

## หมายเหตุสำคัญ

- **ถ้าเปลี่ยนโดเมนทีหลัง**: ต้องแก้ `.env` (`CORS_ORIGINS`, `NEXT_PUBLIC_API_URL`) แล้ว `docker compose up --build -d` ใหม่ เพราะ `NEXT_PUBLIC_API_URL` ถูก inline ตอน build ของ frontend ไม่ใช่ runtime env
- **Redeploy โค้ดใหม่**: `git pull && docker compose up --build -d` — migration รันอัตโนมัติทุกครั้งที่ backend start (idempotent, ปลอดภัย)
- **ข้อมูล Postgres** อยู่ใน named volume `driveguard_pgdata` — รอดจาก `docker compose down` (แต่ไม่รอดจาก `down -v`)
- **Cloudflare Proxy (สีส้ม)**: ถ้าจะเปิดใช้ทีหลัง ต้องตั้ง SSL mode เป็น "Full (strict)" เพราะ origin มี valid cert จาก Let's Encrypt แล้ว — อย่าใช้ "Flexible" (จะเกิด redirect loop กับ Nginx ที่ force HTTPS)
- **Backup**: ควรตั้ง cron สำรอง Postgres เป็นระยะด้วย `docker compose exec db pg_dump -U driveguard driveguard > backup.sql` เพราะ EC2 เดียวไม่มี managed backup แบบ Neon
