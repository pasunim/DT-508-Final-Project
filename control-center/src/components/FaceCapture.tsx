"use client";

import { useEffect, useRef, useState } from "react";
import { useFaceRecognition } from "@/lib/useFaceRecognition";

/**
 * เปิดกล้อง ให้ admin จับภาพใบหน้าคนขับตอนลงทะเบียน แล้วสกัด descriptor 128 มิติ
 * ด้วย face-api.js ฝั่ง browser ล้วน — ส่งแค่ descriptor ออกไป ไม่ส่ง/ไม่เก็บภาพดิบ (REQ-7.3)
 */
export default function FaceCapture({
  onCaptured,
  onCancel,
}: {
  onCaptured: (embedding: number[]) => void;
  onCancel: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { status, error, loadModels, extractDescriptor } = useFaceRecognition();
  const [camReady, setCamReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [captureError, setCaptureError] = useState("");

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
        setCaptureError("เปิดกล้องไม่สำเร็จ — ตรวจสอบสิทธิ์การเข้าถึงกล้อง");
      }
    }
    void startCamera();
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function handleCapture() {
    const video = videoRef.current;
    if (!video || status !== "ready") return;
    setCapturing(true);
    setCaptureError("");
    try {
      const descriptor = await extractDescriptor(video);
      if (!descriptor) {
        setCaptureError("ไม่พบใบหน้าในภาพ — ให้คนขับมองกล้องตรงๆ ในที่แสงเพียงพอ");
        return;
      }
      onCaptured(descriptor);
    } catch {
      setCaptureError("สกัดข้อมูลใบหน้าไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setCapturing(false);
    }
  }

  return (
    <div className="border rounded p-3 bg-body-tertiary">
      <div className="d-flex justify-content-between align-items-center mb-2">
        <span className="small fw-bold">ลงทะเบียนใบหน้า</span>
        <button type="button" className="btn-close" onClick={onCancel} aria-label="ปิด" />
      </div>
      <video
        ref={videoRef}
        playsInline
        muted
        style={{ width: 240, height: 180, objectFit: "cover", borderRadius: 8 }}
        className="mb-2 bg-dark"
      />
      <div className="d-flex gap-2 flex-wrap">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={handleCapture}
          disabled={!camReady || status !== "ready" || capturing}
        >
          {status === "loading"
            ? "กำลังโหลดโมเดล..."
            : capturing
              ? "กำลังประมวลผล..."
              : "ถ่ายภาพและบันทึก"}
        </button>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onCancel}>
          ยกเลิก
        </button>
      </div>
      {(error || captureError) && (
        <div className="alert alert-danger py-1 px-2 small mt-2 mb-0">
          {error || captureError}
        </div>
      )}
    </div>
  );
}
