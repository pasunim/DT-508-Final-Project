FROM python:3.12-slim

# ไม่ให้ python เขียนไฟล์ .pyc และ flush log ทันที (เห็น log ครบตอนรันใน container)
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# ติดตั้ง dependencies ก่อน (cache layer ถ้า requirements ไม่เปลี่ยน) — ไม่ต้องมี libgl/opencv
# เพราะ face recognition รันฝั่ง browser (face-api.js) ไม่ใช่ backend
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# รันด้วย non-root user เพื่อความปลอดภัย (กันโค้ดใน container มีสิทธิ์ root)
RUN useradd --create-home --uid 1000 appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

# entrypoint: รัน migration ก่อน (idempotent — ถ้า DB migrate แล้วเป็น no-op ไม่แตะข้อมูลเดิม)
# แล้ว start uvicorn
#
# UVICORN_WORKERS default = 1 โดยตั้งใจ: WebSocket connection manager
# (ControlCenterManager/DriverConnectionManager) เก็บ state ใน memory ของ process เดียว
# ถ้าเพิ่ม worker หลายตัว broadcast จะไปไม่ถึง client ที่ต่อกับ worker อื่น
# → หากต้อง scale เกิน 1 worker/instance ต้องเพิ่ม Redis pub/sub backplane ก่อน
# (เป้าหมายปัจจุบัน ~20 users รับได้สบายด้วย 1 worker + async event loop)
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers ${UVICORN_WORKERS:-1}"]
