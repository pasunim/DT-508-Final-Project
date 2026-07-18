// คำนวณ EAR/MAR จาก facial landmark ของ MediaPipe FaceLandmarker (468 จุด)
// อ้างอิง REQ-2.1 (EAR), REQ-2.3 (MAR), FR-2.1/FR-2.2 ใน SRS

export type Point = { x: number; y: number };

// index landmark ของ MediaPipe FaceMesh
// ตา: ใช้จุดขอบตาแนวนอน 2 จุด + แนวตั้ง 2 คู่ (ซ้าย/ขวา)
const LEFT_EYE = { h: [33, 133], v: [[160, 144], [158, 153]] };
const RIGHT_EYE = { h: [362, 263], v: [[385, 380], [387, 373]] };
// ปาก: มุมปาก 2 จุด (แนวนอน) + ริมฝีปากบน-ล่าง 2 คู่ (แนวตั้ง)
const MOUTH = { h: [61, 291], v: [[13, 14], [0, 17]] };

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function aspectRatio(
  lm: Point[],
  spec: { h: number[]; v: number[][] },
): number {
  const hDist = dist(lm[spec.h[0]], lm[spec.h[1]]);
  if (hDist === 0) return 0;
  const vSum = spec.v.reduce((sum, [a, b]) => sum + dist(lm[a], lm[b]), 0);
  return vSum / (spec.v.length * hDist);
}

export function computeEAR(landmarks: Point[]): number {
  // เฉลี่ยตาซ้าย+ขวา
  const left = aspectRatio(landmarks, LEFT_EYE);
  const right = aspectRatio(landmarks, RIGHT_EYE);
  return (left + right) / 2;
}

export function computeMAR(landmarks: Point[]): number {
  return aspectRatio(landmarks, MOUTH);
}

// ---- Threshold + ตรรกะจำแนก severity (ปรับจูนได้ ตาม SRS ภาคผนวก A) ----
//
// สำคัญ: EAR เป็นค่าที่ผูกกับรูปทรงตาของแต่ละคน (คนตาเล็ก/ตาตี่มี baseline ต่ำกว่า
// คนตาโตตามธรรมชาติ แม้ลืมตาเต็มที่) การใช้ threshold แบบ absolute (เช่น < 0.2)
// จึงทำให้ false-positive ถี่มากในคนที่ baseline ต่ำอยู่แล้ว
// วิธีแก้: calibrate หา "baseline EAR" ของคนขับแต่ละคนตอนเริ่มทริป (ลืมตาปกติ)
// แล้วเทียบเป็น % ที่ลดลงจาก baseline แทนค่าคงที่ — งานวิจัย drowsiness detection
// ทั่วไปใช้เกณฑ์ EAR ลดลง ~70-80% ของ baseline ถือว่าหลับตา
export const EAR_CLOSED_RATIO = 0.75; // EAR ต่ำกว่า 75% ของ baseline = ถือว่าตาปิด
export const MAR_YAWN_THRESHOLD = 0.6; // สูงกว่านี้ = อ้าปาก/หาว (ไม่ผูกกับรูปหน้ามากเท่า EAR)
export const DEFAULT_BASELINE_EAR = 0.28; // ค่า fallback ถ้ายังไม่ได้ calibrate

export type Severity = "normal" | "watch" | "warn" | "critical";

export type DrowsinessState = {
  // นับเฟรมที่ตาปิดต่อเนื่อง เพื่อวัดระยะเวลาหลับตา
  closedFrames: number;
  yawnFrames: number;
};

export function initState(): DrowsinessState {
  return { closedFrames: 0, yawnFrames: 0 };
}

/**
 * อัปเดต state จาก EAR/MAR เฟรมปัจจุบัน แล้วคืน severity
 * ใช้จำนวนเฟรมต่อเนื่องแทนเวลา (ที่ ~15-20fps: 15 เฟรม ≈ 1 วิ)
 *
 * @param baselineEar ค่า EAR ตอนลืมตาปกติของคนขับคนนี้ (จาก calibration) —
 *   ใช้ DEFAULT_BASELINE_EAR ถ้ายังไม่ได้ calibrate
 */
export function classify(
  state: DrowsinessState,
  ear: number,
  mar: number,
  baselineEar: number = DEFAULT_BASELINE_EAR,
): Severity {
  const closedThreshold = baselineEar * EAR_CLOSED_RATIO;

  if (ear < closedThreshold) {
    state.closedFrames += 1;
  } else {
    state.closedFrames = 0;
  }

  if (mar > MAR_YAWN_THRESHOLD) {
    state.yawnFrames += 1;
  } else {
    state.yawnFrames = 0;
  }

  // หลับตานานต่อเนื่อง = อันตรายสุด
  if (state.closedFrames >= 45) return "critical"; // ~3 วิ
  if (state.closedFrames >= 20) return "warn"; // ~1.3 วิ
  if (state.closedFrames >= 12) return "watch"; // ~0.8 วิ (กันหรี่ตา/กระพริบธรรมดา)
  // หาวค้างนาน
  if (state.yawnFrames >= 15) return "warn";
  if (state.yawnFrames >= 7) return "watch";
  return "normal";
}

// REQ-3.4: ถ้าอยู่ใน severity warn ต่อเนื่อง (ไม่เคยกลับ normal/watch เลย) นานเกิน
// NO_RESPONSE_ESCALATE_MS ให้ถือว่าคนขับ "ไม่ตอบสนอง" แล้วยกระดับเป็น critical เอง
// นิยาม "response" = severity หลุดจาก warn กลับไป normal/watch ได้จริงอย่างน้อยครั้งเดียว
export const NO_RESPONSE_ESCALATE_MS = 8000;

export function shouldEscalateNoResponse(
  severity: Severity,
  warnStartedAt: number | null,
  now: number,
): boolean {
  if (severity !== "warn" || warnStartedAt === null) return false;
  return now - warnStartedAt >= NO_RESPONSE_ESCALATE_MS;
}
