# Deploy DriveGuard บน AWS EC2 (self-host, docker-compose + Nginx + HTTPS)

โดเมนที่ใช้ (ตัวอย่างในเอกสารนี้ — ของจริงคือโดเมนที่คุณเป็นเจ้าของบน Cloudflare):

| Service           | โดเมน                     | Container port (bind 127.0.0.1) |
| ----------------- | -------------------------- | -------------------------------- |
| driver-client     | `driver.pasu.app`         | 3000                              |
| control-center    | `control-center.pasu.app` | 3002                              |
| backend (API+WS)  | `driver-api.pasu.app`     | 8000                              |

db (5432) และ redis (6379) **ไม่เปิดสู่ public** — bind เฉพาะ `127.0.0.1`, ใช้กันเองใน docker network ภายใน

เอกสารนี้เขียนจากการ deploy จริงครั้งหนึ่งบน EC2 `t4g.small` (ARM, 2 vCPU/2GB RAM) — ทุกปัญหาที่ระบุไว้ใน "ปัญหาที่เจอจริง" ของแต่ละหัวข้อคือสิ่งที่เกิดขึ้นจริงระหว่างทาง ไม่ใช่สมมุติฐาน

---

## 0. เลือก instance type ก่อนเริ่ม

| Instance | vCPU / RAM | Architecture | หมายเหตุ |
| -------- | ---------- | ------------- | -------- |
| `t3.medium` (แนะนำ) | 2 / 4GB | x86_64 | Build 3 image พร้อมกันได้โดยไม่มีปัญหา RAM |
| `t4g.small` (ฟรี tier) | 2 / 2GB | ARM (Graviton) | ใช้ได้จริง แต่ **ต้อง build ทีละ service** (ดูขั้นตอน 5) ไม่งั้น RAM ไม่พอ และ build ใช้เวลานานกว่า x86 |

ถ้าเลือก `t4g.small` เพื่อประหยัด/ใช้ free tier ให้เตรียมใจว่า `npm run build` ของแต่ละ Next.js app (driver-client, control-center) ใช้เวลา **15-20 นาทีต่อตัว** บนเครื่องนี้ — ต้องรันผ่าน `tmux` เพื่อไม่ให้ build หลุดตอน SSH disconnect (ขั้นตอน 5)

---

## 1. เตรียม EC2 instance

1. EC2 Console → **Launch instance**
   - AMI: **Ubuntu Server 24.04 LTS** (หรือใหม่กว่า)
   - Instance type: ดูตารางข้อ 0
   - Key pair: สร้างใหม่ (`.pem`) — ดาวน์โหลดแล้วเก็บให้ดี ห้ามหาย
   - Storage: อย่างน้อย **30GB** (8GB default ไม่พอ — 3 Docker image + build cache ใช้พื้นที่เยอะ)
   - Security group: ดูข้อ 1.1
2. **Elastic IP**: EC2 Console → Network & Security → Elastic IPs → Allocate → Associate กับ instance ที่เพิ่งสร้าง (กัน IP เปลี่ยนตอน stop/start — ต้องรู้ IP นี้ก่อนตั้ง DNS)

### 1.1 Security Group — ตั้งให้ถูกตั้งแต่แรก

สร้าง/แก้ security group ให้มี inbound rules **เท่านี้**:

| Type | Port | Source |
| ---- | ---- | ------ |
| SSH | 22 | My IP (ไม่ใช่ Anywhere) |
| HTTP | 80 | Anywhere-IPv4 (0.0.0.0/0) |
| HTTPS | 443 | Anywhere-IPv4 (0.0.0.0/0) |

**ห้ามเปิด** 3000/3002/8000/5432/6379 สู่ public — Nginx เป็นทางเข้าเดียว, container ports bind แค่ `127.0.0.1` อยู่แล้วในระดับ docker-compose

**ปัญหาที่เจอจริง**: ตอนแก้ security group ที่มาจาก default (มี rule "All traffic" อ้างอิง security group ตัวเอง) แล้วพยายามแก้ rule เดิมให้เป็น SSH+My IP โดยตรง จะเจอ error `You may not specify an IPv4 CIDR for an existing referenced group id rule` — วิธีแก้คือ **ลบ rule เดิมทั้งแถวแล้วสร้างใหม่** แทนการแก้ของเดิม

---

## 2. ตั้ง DNS บน Cloudflare

เพิ่ม A record ชี้ไปที่ Elastic IP ของ EC2 (ตั้ง Proxy status เป็น **DNS only** ก่อน เพื่อให้ Certbot verify domain ได้ตรงๆ — เปลี่ยนเป็น Proxied ทีหลังได้ถ้าต้องการ ดูข้อควรระวังท้ายเอกสาร):

```
A   driver.pasu.app            <Elastic-IP>   DNS only
A   control-center.pasu.app    <Elastic-IP>   DNS only
A   driver-api.pasu.app        <Elastic-IP>   DNS only
```

รอ DNS propagate (เช็คด้วย `dig +short driver.pasu.app` จากเครื่อง local จนกว่าจะเห็น Elastic IP ถูกต้องครบทั้ง 3 โดเมน — ปกติภายใน 1-2 นาที)

---

## 3. SSH เข้า EC2

```bash
chmod 400 ~/Downloads/driveguard-key.pem
ssh -i ~/Downloads/driveguard-key.pem ubuntu@<Elastic-IP>
```

ครั้งแรกจะถาม "Are you sure you want to continue connecting" → พิมพ์ `yes`

---

## 4. ติดตั้ง Docker + Nginx + Certbot

### 4.1 ติดตั้ง package พื้นฐาน

```bash
sudo apt update
sudo apt install -y docker.io nginx certbot python3-certbot-nginx git
```

**ปัญหาที่เจอจริง**: บน Ubuntu รุ่นใหม่ (เช่น 26.04) package `docker-compose-plugin` **ไม่มีใน apt repo มาตรฐาน** (`Error: Unable to locate package docker-compose-plugin`) ต้องเพิ่ม Docker's official repository ก่อน:

### 4.2 เพิ่ม Docker official repo แล้วติดตั้ง compose plugin

```bash
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update
sudo apt install -y docker-compose-plugin
```

### 4.3 ให้ user รัน docker โดยไม่ต้อง sudo

```bash
sudo usermod -aG docker $USER
exit
```

**ต้อง logout แล้ว SSH เข้าใหม่** ให้ group membership มีผล:

```bash
ssh -i ~/Downloads/driveguard-key.pem ubuntu@<Elastic-IP>
docker ps   # ควรรันได้โดยไม่มี error permission denied
```

---

## 5. Clone repo, ตั้งค่า .env, และ build

### 5.1 Clone

```bash
git clone <your-repo-url> driveguard
cd driveguard
cp .env.example .env
```

ถ้าเจอ `cp: cannot stat '.env.example': No such file or directory` — แปลว่า commit ที่มีไฟล์นี้ยังไม่ถูก push ขึ้น remote (เช็คด้วย `git status`/`git log origin/main` บนเครื่อง dev ว่า push ครบหรือยัง) แก้แล้วกลับมา `git pull origin main` ที่ EC2 ใหม่

### 5.2 ตั้งค่า .env

```bash
openssl rand -hex 32   # ใช้ผลลัพธ์เป็น JWT_SECRET
nano .env
```

แก้ในไฟล์:
- `POSTGRES_PASSWORD` → รหัสผ่านสุ่มที่แข็งแรง
- `JWT_SECRET` → ผลลัพธ์จาก `openssl rand -hex 32`
- `CORS_ORIGINS` / `NEXT_PUBLIC_API_URL` → ตรวจว่าตรงกับโดเมนจริง (ค่า default ในไฟล์ควรตรงอยู่แล้ว)

**ปัญหาที่เจอจริง — สำคัญมาก**: ถ้า `POSTGRES_PASSWORD` มีอักขระ **`$` หรือ backtick `` ` ``** อยู่ในค่า (เช่นรหัสผ่านที่สุ่มมาจากเครื่องมือบางตัวมีสัญลักษณ์เหล่านี้ปน) docker compose จะตีความ `$xxx` เป็นการอ้างอิงตัวแปร shell-style และ expand ผิด เกิด warning แบบ `The "xxx" variable is not set. Defaulting to a blank string.` และรหัสผ่านจริงจะเพี้ยน ทำให้ service เชื่อมต่อ DB กันไม่ตรง — **ใช้รหัสผ่านที่ไม่มี `$ \` { }` เท่านั้น** สร้างได้ปลอดภัยด้วย:

```bash
openssl rand -base64 24 | tr -d '/+=$`{}'
```

Save ไฟล์: `Ctrl+X` → `Y` → `Enter`

### 5.3 Build image — ทีละ service ถ้า RAM จำกัด (เช่น t4g.small 2GB)

ถ้าใช้เครื่องที่ RAM ≥ 4GB (เช่น `t3.medium`) รันได้ตรงๆ:

```bash
docker compose up --build -d
```

ถ้าใช้เครื่อง RAM จำกัด (2GB) การ build 3 image พร้อมกัน (backend + driver-client + control-center) จะกิน RAM/CPU สูงมาก เสี่ยง SSH connection หลุดกลางทาง (`Connection reset by peer`) แม้ build จะยังทำงานต่อในเบื้องหลังบน docker daemon ก็ตาม — แนะนำให้:

1. ติดตั้งและเข้า `tmux` ก่อน (กัน SSH หลุดขัดจังหวะการดู progress):
   ```bash
   sudo apt install -y tmux
   tmux new -s build
   ```
2. ใน tmux session, build **ทีละ service**:
   ```bash
   cd ~/driveguard
   docker compose build backend
   docker compose build driver-client
   docker compose build control-center
   ```
   แต่ละ Next.js build (`driver-client`, `control-center`) ใช้เวลาประมาณ 15-20 นาทีบน t4g.small — รอให้จบทีละตัว
3. หลัง build ครบ 3 image แล้ว start ทุก service (เร็วมาก เพราะไม่ต้อง build ซ้ำ):
   ```bash
   docker compose up -d
   ```

ถ้า SSH หลุดระหว่าง build ไม่ต้องตกใจ — SSH กลับเข้าไปใหม่แล้ว `tmux attach -t build` เพื่อกลับเข้าไปดู session เดิมที่ build ยังทำงานต่ออยู่

### 5.4 ตรวจสอบว่าทุก service รันและ bind port ถูกต้อง

```bash
docker compose ps
```

ตรวจว่าทุก service เป็น `Up`/`healthy` **และ** คอลัมน์ PORTS ของทุก service ขึ้นต้นด้วย `127.0.0.1:` (ไม่ใช่ `0.0.0.0:`) — ถ้า `db`/`redis` ขึ้น `0.0.0.0:5432->5432` แปลว่า docker-compose.yml เวอร์ชันที่ clone มายังไม่ได้ bind เฉพาะ localhost ให้ตรวจ/แก้ไฟล์แล้ว `docker compose up -d` ใหม่ (ไม่ต้อง build ซ้ำ)

### 5.5 Seed ข้อมูล admin/operator เริ่มต้น — ห้ามลืมขั้นตอนนี้

```bash
docker compose exec backend python -m app.seed
```

ไม่รันขั้นตอนนี้จะ login เข้า control-center ไม่ได้ (error "อีเมลหรือรหัสผ่านไม่ถูกต้อง" แม้ backend/DB จะเชื่อมต่อกันปกติ เพราะยังไม่มี user ในตาราง)

### 5.6 ทดสอบว่า backend ตอบผ่าน localhost

```bash
curl http://127.0.0.1:8000/api/health
# → {"status":"ok","database":"connected"}
```

---

## 6. ตั้ง Nginx reverse proxy

```bash
sudo cp deploy/nginx/driveguard.conf /etc/nginx/sites-available/driveguard.conf
sudo ln -s /etc/nginx/sites-available/driveguard.conf /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default   # ปิด default site กันชนกัน
sudo nginx -t                                  # ต้องขึ้น "syntax is ok" และ "test is successful"
sudo systemctl reload nginx
```

ทดสอบว่าแต่ละโดเมนตอบผ่าน HTTP ก่อน (ยังไม่มี SSL):

```bash
curl -H "Host: driver-api.pasu.app" http://127.0.0.1/api/health
```

---

## 7. ขอ HTTPS certificate ด้วย Certbot (Let's Encrypt)

```bash
sudo certbot --nginx -d driver.pasu.app -d control-center.pasu.app -d driver-api.pasu.app
```

จะถามตามลำดับ:
1. Email address — ใช้แจ้งเตือนก่อน cert หมดอายุ
2. Terms of Service → `Y`
3. Share email with EFF → `Y`/`N` ตามใจ (ไม่บังคับ)

Certbot จะแก้ `driveguard.conf` ให้เองเพื่อเพิ่ม `listen 443 ssl` + redirect HTTP→HTTPS และตั้ง auto-renew ให้อัตโนมัติ (ทดสอบ renew ด้วย `sudo certbot renew --dry-run`)

ผลลัพธ์ที่ต้องเห็น: `Congratulations! You have successfully enabled HTTPS on https://...` ครบทั้ง 3 โดเมน

---

## 8. ทดสอบทั้งระบบ

```bash
curl https://driver-api.pasu.app/api/health
# → {"status":"ok","database":"connected"}
```

เปิดในเบราว์เซอร์:
- **https://driver.pasu.app** — หน้า Driver Client โหลดได้ปกติ ไม่มี certificate warning
- **https://control-center.pasu.app** — login ด้วย `admin@driveguard.app` / `admin123` (ต้องรัน seed ในขั้นตอน 5.5 มาก่อน ไม่งั้น login ไม่ผ่าน) หลัง login ควรเห็นสถานะ "เชื่อมต่อแล้ว (real-time)" แสดงว่า WebSocket ผ่าน HTTPS/WSS ทำงานถูกต้อง

---

## หมายเหตุสำคัญ

- **ถ้าเปลี่ยนโดเมนทีหลัง**: ต้องแก้ `.env` (`CORS_ORIGINS`, `NEXT_PUBLIC_API_URL`) แล้ว `docker compose up --build -d` ใหม่ เพราะ `NEXT_PUBLIC_API_URL` ถูก inline ตอน build ของ frontend ไม่ใช่ runtime env
- **Redeploy โค้ดใหม่**: `git pull && docker compose up --build -d` (หรือ build ทีละ service ตามข้อ 5.3 ถ้า RAM จำกัด) — migration รันอัตโนมัติทุกครั้งที่ backend start (idempotent, ปลอดภัย)
- **ข้อมูล Postgres** อยู่ใน named volume `driveguard_pgdata` — รอดจาก `docker compose down` (แต่ไม่รอดจาก `down -v`)
- **Cloudflare Proxy (สีส้ม)**: ถ้าจะเปิดใช้ทีหลัง ต้องตั้ง SSL mode เป็น "Full (strict)" เพราะ origin มี valid cert จาก Let's Encrypt แล้ว — อย่าใช้ "Flexible" (จะเกิด redirect loop กับ Nginx ที่ force HTTPS)
- **Backup**: ควรตั้ง cron สำรอง Postgres เป็นระยะด้วย `docker compose exec db pg_dump -U driveguard driveguard > backup-$(date +%F).sql` แล้วโอนไฟล์ออกนอกเครื่อง (scp/S3) เพราะ EC2 เดียวไม่มี managed backup แบบ Neon
- **เก็บ credentials ให้ปลอดภัย**: ไฟล์ `.pem` key, `POSTGRES_PASSWORD`, `JWT_SECRET` ควรเก็บใน password manager — ไม่ commit `.env` ขึ้น git (`.gitignore` กันไว้แล้ว แต่ตรวจสอบก่อน push เสมอ)
