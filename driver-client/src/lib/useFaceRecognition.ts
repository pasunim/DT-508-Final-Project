"use client";

import { useCallback, useRef, useState } from "react";

export type FaceRecognitionStatus = "idle" | "loading" | "ready" | "error";

const MODEL_URL = "/face-models";

/**
 * โหลด face-api.js (self-host เหมือน mediapipe ใน useFaceLandmarker.ts) แล้วสกัด
 * face descriptor 128 มิติจากภาพ/วิดีโอ ใช้ทั้งฝั่ง admin ตอนลงทะเบียนใบหน้า (REQ-1.1)
 * และฝั่งคนขับตอนยืนยันตัวตนก่อนเริ่มทริป (REQ-1.3)
 */
export function useFaceRecognition() {
  const [status, setStatus] = useState<FaceRecognitionStatus>("idle");
  const [error, setError] = useState("");
  const loadedRef = useRef(false);

  const loadModels = useCallback(async () => {
    if (loadedRef.current) {
      setStatus("ready");
      return;
    }
    setStatus("loading");
    setError("");
    try {
      const faceapi = await import("@vladmandic/face-api");
      await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
      await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
      await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
      loadedRef.current = true;
      setStatus("ready");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "โหลดโมเดลจดจำใบหน้าไม่สำเร็จ");
    }
  }, []);

  /** สกัด descriptor 128 มิติจาก video/image element — คืน null ถ้าไม่พบใบหน้า */
  const extractDescriptor = useCallback(
    async (input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement) => {
      const faceapi = await import("@vladmandic/face-api");
      const detection = await faceapi
        .detectSingleFace(
          input,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.3 }),
        )
        .withFaceLandmarks()
        .withFaceDescriptor();
      if (!detection) return null;
      return Array.from(detection.descriptor);
    },
    [],
  );

  return { status, error, loadModels, extractDescriptor };
}
