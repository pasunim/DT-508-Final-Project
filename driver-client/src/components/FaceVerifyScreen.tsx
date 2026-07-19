"use client";

import { useEffect, useRef, useState } from "react";
import { verifyFace } from "@/lib/api";
import { useFaceRecognition } from "@/lib/useFaceRecognition";

/**
 * ยืนยันตัวตนคนขับด้วยใบหน้าก่อนเริ่มทริป (REQ-1.3) — ทำงานคู่กับ login (2FA แบบ)
 * ไม่ใช่แทนที่ login: ต้อง login ด้วยบัญชีตัวเองมาก่อนแล้ว (กันเลือกผิดคน/ปลอม driver_id)
 * ขั้นนี้เพิ่มการยืนยันด้วยใบหน้าจริงเพื่อกันคนอื่นสวมรอยใช้บัญชีที่ login ค้างไว้
 */
export default function FaceVerifyScreen({
  driverId,
  onVerified,
  onCancel,
}: {
  driverId: string;
  onVerified: () => void;
  onCancel: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { status, error, loadModels, extractDescriptor } = useFaceRecognition();
  const [camReady, setCamReady] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState("");

  useEffect(() => {
    void loadModels();
  }, [loadModels]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 480, height: 360, facingMode: "user" },
          audio: false,
        });
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setCamReady(true);
      } catch {
        setVerifyError("เปิดกล้องไม่สำเร็จ — ตรวจสอบสิทธิ์การเข้าถึงกล้อง");
      }
    }
    void startCamera();
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function handleVerify() {
    const video = videoRef.current;
    if (!video || status !== "ready") return;
    setVerifying(true);
    setVerifyError("");
    try {
      const descriptor = await Promise.race([
        extractDescriptor(video),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("ตรวจจับใบหน้าใช้เวลานานเกินไป — กรุณาลองใหม่")), 8000),
        ),
      ]);
      if (!descriptor) {
        setVerifyError("ไม่พบใบหน้าในกล้อง — มองกล้องตรงๆ ในที่แสงเพียงพอ");
        return;
      }
      const result = await verifyFace(driverId, descriptor);
      if (result.matched) {
        onVerified();
      } else {
        setVerifyError("ใบหน้าไม่ตรงกับที่ลงทะเบียนไว้ — กรุณาลองใหม่ หรือติดต่อ admin");
      }
    } catch (err) {
      setVerifyError(err instanceof Error ? err.message : "ยืนยันใบหน้าไม่สำเร็จ");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div className="card mx-auto" style={{ maxWidth: 480 }}>
      <div className="card-body">
        <h2 className="h6 mb-1">ยืนยันตัวตนด้วยใบหน้า</h2>
        <p className="text-body-secondary small mb-3">
          มองกล้องตรงๆ แล้วกดปุ่มยืนยัน เพื่อป้องกันการสวมรอยใช้บัญชีคนอื่น
        </p>
        <video
          ref={videoRef}
          playsInline
          muted
          style={{ width: "100%", height: 240 }}
          className="mb-3 bg-dark face-preview"
        />
        <div className="d-flex gap-2">
          <button
            className="btn btn-primary flex-grow-1"
            onClick={handleVerify}
            disabled={!camReady || status !== "ready" || verifying}
          >
            {status === "loading"
              ? "กำลังโหลดโมเดล..."
              : verifying
                ? "กำลังยืนยัน..."
                : "ยืนยันใบหน้า"}
          </button>
          <button className="btn btn-outline-secondary" onClick={onCancel}>
            ยกเลิก
          </button>
        </div>
        {(error || verifyError) && (
          <div className="alert alert-danger py-2 small mt-2 mb-0">{error || verifyError}</div>
        )}
      </div>
    </div>
  );
}
