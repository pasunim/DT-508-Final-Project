"use client";

import { useCallback, useRef, useState } from "react";
import { DEFAULT_BASELINE_EAR, DEFAULT_BASELINE_PITCH } from "@/lib/drowsiness";

const CALIBRATION_DURATION_MS = 3000;
// liveness: ต้องเห็น EAR ตกต่ำกว่า 70% ของ baseline อย่างน้อย 1 ครั้ง (กระพริบตาจริง)
// แล้วกลับมาปกติ — รูปถ่ายนิ่งจะไม่มีการกระพริบ EAR จะคงที่ตลอด (REQ-2.7)
const BLINK_RATIO = 0.7;

export type CalibrationResult = {
  baselineEar: number;
  baselinePitch: number;
  livenessPassed: boolean;
};

/**
 * เก็บค่า EAR/pitch ระหว่างช่วง calibration (คนขับลืมตาปกติ + มองตรง ~3 วิ ก่อนเริ่มตรวจจับจริง)
 * แล้วคำนวณ baseline ของคนขับคนนั้น เพื่อใช้แทนค่าคงที่ตายตัว
 * (แก้ปัญหา false-positive ในคนที่ตา/รูปหน้าต่างจากค่าเฉลี่ยทั่วไป)
 *
 * พร้อมตรวจ liveness (REQ-2.7): ต้องตรวจพบการกระพริบตาจริงอย่างน้อย 1 ครั้งในช่วงนี้
 * ถ้าเป็นรูปถ่ายนิ่งจ่อกล้อง EAR จะไม่เปลี่ยน → liveness ไม่ผ่าน
 */
export function useCalibration() {
  const [calibrating, setCalibrating] = useState(false);
  const [baselineEar, setBaselineEar] = useState<number | null>(null);
  const earSamples = useRef<number[]>([]);
  const pitchSamples = useRef<number[]>([]);
  const sawBlink = useRef(false);
  const startedAt = useRef(0);
  const doneCallback = useRef<((result: CalibrationResult) => void) | null>(null);

  const start = useCallback((onDone: (result: CalibrationResult) => void) => {
    earSamples.current = [];
    pitchSamples.current = [];
    sawBlink.current = false;
    startedAt.current = performance.now();
    doneCallback.current = onDone;
    setBaselineEar(null);
    setCalibrating(true);
  }, []);

  // เรียกทุกเฟรมระหว่าง calibrating — เก็บค่า EAR/pitch เฉพาะตอนตรวจพบใบหน้าจริง
  // สำคัญ: เช็คเวลาหมดอายุ "ทุกเฟรม" ไม่ใช่แค่ตอนเจอหน้า — ถ้าไม่เจอหน้าเลย
  // ตลอดช่วง calibration ต้อง fallback เป็นค่า default แทนการค้าง calibrating ไปตลอดกาล
  const addSample = useCallback(
    (ear: number, faceDetected: boolean, pitch?: number) => {
      if (faceDetected) {
        earSamples.current.push(ear);
        if (pitch !== undefined) pitchSamples.current.push(pitch);
        // ตรวจกระพริบตา: EAR ตกต่ำกว่า 70% ของค่าเฉลี่ยที่เก็บมาแล้ว = กระพริบจริง (liveness)
        const collected = earSamples.current.filter((v) => v > 0);
        if (collected.length >= 5) {
          const mean = collected.reduce((a, b) => a + b, 0) / collected.length;
          if (ear > 0 && ear < mean * BLINK_RATIO) {
            sawBlink.current = true;
          }
        }
      }

      const elapsed = performance.now() - startedAt.current;
      if (elapsed >= CALIBRATION_DURATION_MS) {
        const validEar = earSamples.current.filter((v) => v > 0);
        const baselineEarValue =
          validEar.length > 0
            ? validEar.reduce((a, b) => a + b, 0) / validEar.length
            : DEFAULT_BASELINE_EAR;
        const validPitch = pitchSamples.current.filter((v) => v > 0);
        const baselinePitchValue =
          validPitch.length > 0
            ? validPitch.reduce((a, b) => a + b, 0) / validPitch.length
            : DEFAULT_BASELINE_PITCH;
        setBaselineEar(baselineEarValue);
        setCalibrating(false);
        doneCallback.current?.({
          baselineEar: baselineEarValue,
          baselinePitch: baselinePitchValue,
          livenessPassed: sawBlink.current,
        });
        doneCallback.current = null;
      }
    },
    [],
  );

  return { calibrating, baselineEar, start, addSample };
}
