// คำนวณ EAR/MAR/head pose จาก facial landmark ของ MediaPipe FaceLandmarker (468 จุด)
// อ้างอิง REQ-2.1 (EAR), REQ-2.3 (MAR), REQ-2.4 (head pose), FR-2.1/FR-2.2 ใน SRS

export type Point = { x: number; y: number };

// index landmark ของ MediaPipe FaceMesh
// ตา: ใช้จุดขอบตาแนวนอน 2 จุด + แนวตั้ง 2 คู่ (ซ้าย/ขวา)
const LEFT_EYE = { h: [33, 133], v: [[160, 144], [158, 153]] };
const RIGHT_EYE = { h: [362, 263], v: [[385, 380], [387, 373]] };
// ปาก: มุมปาก 2 จุด (แนวนอน) + ริมฝีปากบน-ล่าง 2 คู่ (แนวตั้ง)
const MOUTH = { h: [61, 291], v: [[13, 14], [0, 17]] };
// head pose (pitch/สัปหงก): ใช้จุดหน้าผาก(10) - จมูก(1) - คาง(152) ตามแนวตั้ง
// เมื่อก้มหน้า สัดส่วนระยะจมูก→คาง เทียบกับ หน้าผาก→คาง จะเปลี่ยน (คางเข้าใกล้จมูกในภาพ 2D)
const FOREHEAD = 10;
const NOSE_TIP = 1;
const CHIN = 152;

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

/**
 * ประเมิน "การก้มหน้า" (pitch) จาก landmark แบบ 2D (REQ-2.4)
 * คืนสัดส่วน = ระยะแนวตั้ง(จมูก→คาง) / ระยะแนวตั้ง(หน้าผาก→คาง)
 * - มองตรง: จมูกอยู่กลางๆ ระหว่างหน้าผากกับคาง → สัดส่วน ~0.5
 * - ก้มหน้า: หน้าถูกบีบในแนวตั้ง คางเลื่อนเข้าใกล้จมูกในภาพ → สัดส่วนเล็กลง
 * ใช้เฉพาะระยะแนวตั้ง (แกน y) เพื่อไม่ให้การหันซ้าย-ขวา (yaw) รบกวน
 * ค่าเป็น scale-invariant (หารกัน) จึงไม่ผูกกับระยะห่างจากกล้อง
 */
export function computePitchRatio(landmarks: Point[]): number {
  const forehead = landmarks[FOREHEAD];
  const nose = landmarks[NOSE_TIP];
  const chin = landmarks[CHIN];
  const faceHeight = Math.abs(chin.y - forehead.y);
  if (faceHeight === 0) return 0.5;
  return Math.abs(chin.y - nose.y) / faceHeight;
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
// head pose: ก้มหน้าจนสัดส่วน pitch ต่ำกว่า 82% ของ baseline (ตอนมองตรง) = กำลังสัปหงก
export const PITCH_NOD_RATIO = 0.82;
export const DEFAULT_BASELINE_PITCH = 0.5; // ค่า fallback (จมูกอยู่กึ่งกลางหน้าเมื่อมองตรง)

export type Severity = "normal" | "watch" | "warn" | "critical";

export type DrowsinessState = {
  // นับเฟรมที่ตาปิดต่อเนื่อง เพื่อวัดระยะเวลาหลับตา
  closedFrames: number;
  yawnFrames: number;
  // นับเฟรมที่ก้มหน้าต่อเนื่อง (สัปหงก)
  nodFrames: number;
};

export function initState(): DrowsinessState {
  return { closedFrames: 0, yawnFrames: 0, nodFrames: 0 };
}

/**
 * อัปเดต state จาก EAR/MAR/pitch เฟรมปัจจุบัน แล้วคืน severity
 * ใช้จำนวนเฟรมต่อเนื่องแทนเวลา (ที่ ~15-20fps: 15 เฟรม ≈ 1 วิ)
 *
 * @param baselineEar ค่า EAR ตอนลืมตาปกติของคนขับคนนี้ (จาก calibration)
 * @param pitch ค่า pitch ratio เฟรมปัจจุบัน (จาก computePitchRatio) — ไม่ส่งมา = ไม่คิด head pose
 * @param baselinePitch ค่า pitch ตอนมองตรงของคนขับคนนี้ (จาก calibration)
 *
 * ตรรกะการรวมสัญญาณ (REQ-2.6): หลายสัญญาณพร้อมกันต้องได้ severity สูงกว่าสัญญาณเดียว —
 * ที่นี่คืนค่า severity ที่ "สูงสุด" ในบรรดาสัญญาณ (หลับตา/หาว/สัปหงก) ที่ตรวจพบ
 */
export function classify(
  state: DrowsinessState,
  ear: number,
  mar: number,
  baselineEar: number = DEFAULT_BASELINE_EAR,
  pitch?: number,
  baselinePitch: number = DEFAULT_BASELINE_PITCH,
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

  // head pose: ก้มหน้าจน pitch ต่ำกว่า threshold ต่อเนื่อง = สัปหงก (REQ-2.4)
  const nodThreshold = baselinePitch * PITCH_NOD_RATIO;
  if (pitch !== undefined && pitch < nodThreshold) {
    state.nodFrames += 1;
  } else {
    state.nodFrames = 0;
  }

  // รวมสัญญาณ: หา severity สูงสุดจากทุกสัญญาณ (rank normal<watch<warn<critical)
  const rank: Record<Severity, number> = { normal: 0, watch: 1, warn: 2, critical: 3 };
  let worst: Severity = "normal";
  const raise = (s: Severity) => {
    if (rank[s] > rank[worst]) worst = s;
  };

  // หลับตานานต่อเนื่อง = อันตรายสุด
  if (state.closedFrames >= 45) raise("critical"); // ~3 วิ
  else if (state.closedFrames >= 20) raise("warn"); // ~1.3 วิ
  else if (state.closedFrames >= 12) raise("watch"); // ~0.8 วิ (กันหรี่ตา/กระพริบธรรมดา)

  // หาวค้างนาน
  if (state.yawnFrames >= 15) raise("warn");
  else if (state.yawnFrames >= 7) raise("watch");

  // สัปหงก (ก้มหน้าต่อเนื่อง) — ก้มชั่วครู่ (<1 วิ) ไม่นับ กันการก้มมองอุปกรณ์
  if (state.nodFrames >= 30) raise("critical"); // ~2 วิ ก้มค้าง
  else if (state.nodFrames >= 18) raise("warn"); // ~1.2 วิ

  return worst;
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
