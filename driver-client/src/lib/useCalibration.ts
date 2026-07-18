"use client";

import { useCallback, useRef, useState } from "react";
import { DEFAULT_BASELINE_EAR } from "@/lib/drowsiness";

const CALIBRATION_DURATION_MS = 3000;

/**
 * เก็บค่า EAR ระหว่างช่วง calibration (คนขับลืมตาปกติ ~3 วิ ก่อนเริ่มตรวจจับจริง)
 * แล้วคำนวณ baseline เฉลี่ยของคนขับคนนั้น เพื่อใช้แทนค่าคงที่ตายตัว
 * (แก้ปัญหา false-positive ในคนที่ตา/รูปหน้าต่างจากค่าเฉลี่ยทั่วไป)
 */
export function useCalibration() {
  const [calibrating, setCalibrating] = useState(false);
  const [baselineEar, setBaselineEar] = useState<number | null>(null);
  const samples = useRef<number[]>([]);
  const startedAt = useRef(0);
  const doneCallback = useRef<((baseline: number) => void) | null>(null);

  const start = useCallback((onDone: (baseline: number) => void) => {
    samples.current = [];
    startedAt.current = performance.now();
    doneCallback.current = onDone;
    setBaselineEar(null);
    setCalibrating(true);
  }, []);

  // เรียกทุกเฟรมระหว่าง calibrating — เก็บค่า EAR เฉพาะตอนตรวจพบใบหน้าจริง
  // สำคัญ: เช็คเวลาหมดอายุ "ทุกเฟรม" ไม่ใช่แค่ตอนเจอหน้า — ถ้าไม่เจอหน้าเลย
  // ตลอดช่วง calibration (เช่น หันหน้าหนีชั่วคราว) ต้อง fallback เป็นค่า default
  // แทนการค้าง calibrating ไปตลอดกาล
  const addSample = useCallback((ear: number, faceDetected: boolean) => {
    if (faceDetected) {
      samples.current.push(ear);
    }

    const elapsed = performance.now() - startedAt.current;
    if (elapsed >= CALIBRATION_DURATION_MS) {
      const valid = samples.current.filter((v) => v > 0);
      const baseline =
        valid.length > 0
          ? valid.reduce((a, b) => a + b, 0) / valid.length
          : DEFAULT_BASELINE_EAR;
      setBaselineEar(baseline);
      setCalibrating(false);
      doneCallback.current?.(baseline);
      doneCallback.current = null;
    }
  }, []);

  return { calibrating, baselineEar, start, addSample };
}
