"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { login, saveSession } from "@/lib/api";
import ThemeToggle from "@/components/ThemeToggle";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await login(email, password);
      saveSession(data);
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "เข้าสู่ระบบไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-vh-100 d-flex flex-column align-items-center justify-content-center px-3 position-relative">
      <div className="position-absolute top-0 end-0 p-3">
        <ThemeToggle />
      </div>
      <div className="card w-100" style={{ maxWidth: 380 }}>
        <div className="card-body p-4">
          <div className="d-flex align-items-center gap-2 mb-1">
            <Image src="/assets/images/icon.png" alt="DriveGuard" width={40} height={40} priority />
            <h1 className="h4 mb-0">DriveGuard</h1>
          </div>
          <p className="text-body-secondary small mb-4">Control Center — เข้าสู่ระบบ</p>

          <form onSubmit={handleSubmit}>
            <div className="mb-3">
              <label className="form-label small">อีเมล</label>
              <input
                type="email"
                className="form-control"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="mb-3">
              <label className="form-label small">รหัสผ่าน</label>
              <input
                type="password"
                className="form-control"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {error && <div className="alert alert-danger py-2 small">{error}</div>}

            <button
              type="submit"
              className="btn btn-primary w-100"
              disabled={loading}
            >
              {loading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
            </button>
          </form>

          <div className="mt-3 small text-body-secondary">
            บัญชีทดสอบ: admin@driveguard.app / admin123
          </div>
        </div>
      </div>
    </div>
  );
}
