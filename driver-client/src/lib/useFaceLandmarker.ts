"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { computeEAR, computeMAR, computePitchRatio, type Point } from "@/lib/drowsiness";

export type FaceMetrics = {
  ear: number;
  mar: number;
  pitch: number;
  faceDetected: boolean;
};

type LandmarkerStatus = "idle" | "loading" | "ready" | "error";

/**
 * Hook โหลด MediaPipe FaceLandmarker (client-only, WASM) + ต่อกล้อง
 * แล้ว callback ส่งค่า EAR/MAR ทุกเฟรมผ่าน onMetrics
 */
export function useFaceLandmarker(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  onMetrics: (m: FaceMetrics) => void,
) {
  const [status, setStatus] = useState<LandmarkerStatus>("idle");
  const [error, setError] = useState("");

  // เก็บ mutable state ทั้งหมดใน ref เดียว (mediapipe instance, raf id, running flag, callback)
  const ctx = useRef({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    landmarker: null as any,
    rafId: null as number | null,
    running: false,
    onMetrics,
  });

  // อัปเดต callback ล่าสุดใน effect (ห้ามแตะ ref ระหว่าง render)
  useEffect(() => {
    ctx.current.onMetrics = onMetrics;
  }, [onMetrics]);

  const start = useCallback(async () => {
    const c = ctx.current;
    if (c.running) return;
    setStatus("loading");
    setError("");
    // MediaPipe (TFLite) เขียน log "INFO:" ผ่าน console.error/info ทำให้ Next.js dev overlay
    // เด้งเหมือนเป็น error ทั้งที่เป็นแค่ข้อความแจ้งสถานะ — กรองเฉพาะ INFO ออก ระหว่าง init
    const origError = console.error;
    const origInfo = console.info;
    const isMediapipeInfo = (args: unknown[]) =>
      typeof args[0] === "string" && args[0].startsWith("INFO:");
    console.error = (...args: unknown[]) => {
      if (isMediapipeInfo(args)) return;
      origError(...args);
    };
    console.info = (...args: unknown[]) => {
      if (isMediapipeInfo(args)) return;
      origInfo(...args);
    };
    try {
      // dynamic import — mediapipe ใช้ WASM รันได้เฉพาะฝั่ง browser
      const { FaceLandmarker, FilesetResolver } = await import(
        "@mediapipe/tasks-vision"
      );
      const fileset = await FilesetResolver.forVisionTasks("/wasm");
      c.landmarker = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: "/models/face_landmarker.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numFaces: 1,
      });

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
        audio: false,
      });
      const video = videoRef.current;
      if (!video) throw new Error("ไม่พบ video element");
      video.srcObject = stream;
      await video.play();

      c.running = true;
      setStatus("ready");

      const tick = () => {
        const cur = ctx.current;
        const v = videoRef.current;
        if (!cur.running || !v || !cur.landmarker) return;
        // ครอบ try รายเฟรม — ถ้า detectForVideo เฟรมใดพลาด จะข้ามเฟรมนั้น
        // ไม่ทำให้ทั้ง loop ตาย (detectForVideo อาจ throw ชั่วคราวตอน video ยังไม่พร้อม)
        try {
          if (v.readyState >= 2 && v.videoWidth > 0) {
            const result = cur.landmarker.detectForVideo(v, performance.now());
            const faces = result?.faceLandmarks;
            if (faces && faces.length > 0) {
              const lm = faces[0] as Point[];
              cur.onMetrics({
                ear: computeEAR(lm),
                mar: computeMAR(lm),
                pitch: computePitchRatio(lm),
                faceDetected: true,
              });
            } else {
              cur.onMetrics({ ear: 0, mar: 0, pitch: 0, faceDetected: false });
            }
          }
        } catch {
          // ข้ามเฟรมที่ประมวลผลไม่สำเร็จ
        }
        cur.rafId = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "โหลดกล้อง/โมเดลไม่สำเร็จ");
    }
  }, [videoRef]);

  const stop = useCallback(() => {
    const c = ctx.current;
    c.running = false;
    if (c.rafId !== null) cancelAnimationFrame(c.rafId);
    const video = videoRef.current;
    if (video?.srcObject) {
      (video.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    }
    setStatus("idle");
  }, [videoRef]);

  // cleanup ตอน unmount
  useEffect(() => {
    return () => stop();
  }, [stop]);

  return { status, error, start, stop };
}
