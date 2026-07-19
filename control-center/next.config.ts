import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // สร้าง .next/standalone/server.js สำหรับ deploy ผ่าน Docker แบบ image เล็ก
  // (copy เฉพาะ node_modules ที่จำเป็น) — ดู Dockerfile
  output: "standalone",
};

export default nextConfig;
