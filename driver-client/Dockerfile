# ---- build stage ----
FROM node:22-slim AS builder
WORKDIR /app

# ติดตั้ง dependencies ก่อน (cache layer นี้ไว้ถ้า lockfile ไม่เปลี่ยน)
COPY package.json package-lock.json ./
RUN npm ci

# build ด้วย output: "standalone" (ตั้งใน next.config.ts)
COPY . .
# NEXT_PUBLIC_* ถูก inline ตอน build (ไม่ใช่ runtime) — รับผ่าน build ARG เพื่อ override ได้
# ตอน deploy จริง (เช่น URL ของ backend บน Render) ค่า default http://localhost:8000
# ถูกต้องสำหรับ docker compose local (browser บน host คุยกับ backend ที่ publish port 8000)
ARG NEXT_PUBLIC_API_URL=http://localhost:8000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN npm run build

# ---- runtime stage ----
FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

# standalone server.js ไม่ copy public/ และ .next/static ให้เอง ต้อง copy เพิ่มเอง
# (public/ ของ driver-client มี face-models/wasm/models ~40MB ที่จำเป็นตอน runtime)
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0
CMD ["node", "server.js"]
