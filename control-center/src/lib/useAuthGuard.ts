"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getToken, getUser } from "@/lib/api";

type Status = "checking" | "authed" | "unauthed";

/**
 * Auth guard — ตรวจ token ใน localStorage หลัง mount (client-side)
 *
 * เริ่มด้วย status "checking" เท่ากันทั้ง server และ client เพื่อกัน hydration mismatch
 * แล้วค่อยเปลี่ยนเป็น authed/unauthed ครั้งเดียวหลัง mount ถ้าไม่มี token → redirect ไป /login
 */
export function useAuthGuard(): {
  ready: boolean;
  user: { email: string; role: string } | null;
} {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("checking");
  const checked = useRef(false);

  useEffect(() => {
    if (checked.current) return;
    checked.current = true;

    // อ่าน token จาก localStorage ได้เฉพาะหลัง mount (client-only) จึงต้อง setState ที่นี่
    // เอกสาร Next.js ระบุว่า useEffect เป็นวิธีที่ถูกต้องสำหรับ client-only state แบบนี้
    // (preventing-flash-before-hydration) — เป็นข้อยกเว้นที่สมเหตุผลของ rule นี้
    if (getToken()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus("authed");
    } else {
      setStatus("unauthed");
      router.replace("/login");
    }
  }, [router]);

  return {
    ready: status === "authed",
    user: status === "authed" ? getUser() : null,
  };
}
