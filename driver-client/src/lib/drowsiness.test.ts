import { describe, expect, it } from "vitest";
import {
  classify,
  computeEAR,
  computeMAR,
  computePitchRatio,
  initState,
  shouldEscalateNoResponse,
  type Point,
} from "./drowsiness";

// สร้าง landmark array ขนาด 468 จุด (ตาม MediaPipe FaceMesh) โดยตั้งค่าเฉพาะ index ที่ใช้จริง
function makeLandmarks(overrides: Record<number, Point>): Point[] {
  const lm: Point[] = Array.from({ length: 468 }, () => ({ x: 0, y: 0 }));
  for (const [idx, point] of Object.entries(overrides)) {
    lm[Number(idx)] = point;
  }
  return lm;
}

// ตาเปิดปกติ: ระยะแนวตั้ง (v) เทียบกับแนวนอน (h) ยังมีสัดส่วนพอสมควร
const EYES_OPEN = makeLandmarks({
  33: { x: 0, y: 0 },
  133: { x: 10, y: 0 },
  160: { x: 3, y: -3 },
  144: { x: 3, y: 3 },
  158: { x: 7, y: -3 },
  153: { x: 7, y: 3 },
  362: { x: 0, y: 0 },
  263: { x: 10, y: 0 },
  385: { x: 3, y: -3 },
  380: { x: 3, y: 3 },
  387: { x: 7, y: -3 },
  373: { x: 7, y: 3 },
});

// ตาปิด: จุดบน-ล่างเกือบชิดกัน (v ระยะสั้นมาก)
const EYES_CLOSED = makeLandmarks({
  33: { x: 0, y: 0 },
  133: { x: 10, y: 0 },
  160: { x: 3, y: -0.2 },
  144: { x: 3, y: 0.2 },
  158: { x: 7, y: -0.2 },
  153: { x: 7, y: 0.2 },
  362: { x: 0, y: 0 },
  263: { x: 10, y: 0 },
  385: { x: 3, y: -0.2 },
  380: { x: 3, y: 0.2 },
  387: { x: 7, y: -0.2 },
  373: { x: 7, y: 0.2 },
});

const MOUTH_CLOSED = makeLandmarks({
  61: { x: 0, y: 0 },
  291: { x: 10, y: 0 },
  13: { x: 5, y: -0.2 },
  14: { x: 5, y: 0.2 },
  0: { x: 5, y: -0.1 },
  17: { x: 5, y: 0.1 },
});

const MOUTH_OPEN = makeLandmarks({
  61: { x: 0, y: 0 },
  291: { x: 10, y: 0 },
  13: { x: 5, y: -5 },
  14: { x: 5, y: 5 },
  0: { x: 5, y: -4 },
  17: { x: 5, y: 4 },
});

const HEAD_STRAIGHT = makeLandmarks({
  10: { x: 5, y: 0 }, // forehead
  1: { x: 5, y: 5 }, // nose
  152: { x: 5, y: 10 }, // chin
});

const HEAD_NODDED = makeLandmarks({
  10: { x: 5, y: 0 },
  1: { x: 5, y: 9 }, // จมูกเลื่อนเข้าใกล้คางมากขึ้น (ก้มหน้า)
  152: { x: 5, y: 10 },
});

describe("computeEAR", () => {
  it("returns a higher ratio for open eyes than closed eyes", () => {
    expect(computeEAR(EYES_OPEN)).toBeGreaterThan(computeEAR(EYES_CLOSED));
  });
});

describe("computeMAR", () => {
  it("returns a higher ratio for an open mouth than a closed mouth", () => {
    expect(computeMAR(MOUTH_OPEN)).toBeGreaterThan(computeMAR(MOUTH_CLOSED));
  });
});

describe("computePitchRatio", () => {
  it("returns ~0.5 when looking straight ahead", () => {
    expect(computePitchRatio(HEAD_STRAIGHT)).toBeCloseTo(0.5, 5);
  });

  it("returns a lower ratio when nodding forward", () => {
    expect(computePitchRatio(HEAD_NODDED)).toBeLessThan(computePitchRatio(HEAD_STRAIGHT));
  });

  it("falls back to 0.5 when forehead and chin coincide (zero face height)", () => {
    const degenerate = makeLandmarks({
      10: { x: 5, y: 5 },
      1: { x: 5, y: 5 },
      152: { x: 5, y: 5 },
    });
    expect(computePitchRatio(degenerate)).toBe(0.5);
  });
});

describe("classify", () => {
  const baselineEar = computeEAR(EYES_OPEN);
  const baselinePitch = 0.5;

  it("stays normal for a single frame of eyes closed (below watch threshold)", () => {
    const state = initState();
    const ear = computeEAR(EYES_CLOSED);
    const severity = classify(state, ear, computeMAR(MOUTH_CLOSED), baselineEar);
    expect(severity).toBe("normal");
  });

  it("escalates to watch after ~12 consecutive closed-eye frames", () => {
    const state = initState();
    const ear = computeEAR(EYES_CLOSED);
    let severity;
    for (let i = 0; i < 12; i++) {
      severity = classify(state, ear, computeMAR(MOUTH_CLOSED), baselineEar);
    }
    expect(severity).toBe("watch");
  });

  it("escalates to warn after ~20 consecutive closed-eye frames", () => {
    const state = initState();
    const ear = computeEAR(EYES_CLOSED);
    let severity;
    for (let i = 0; i < 20; i++) {
      severity = classify(state, ear, computeMAR(MOUTH_CLOSED), baselineEar);
    }
    expect(severity).toBe("warn");
  });

  it("escalates to critical after ~45 consecutive closed-eye frames", () => {
    const state = initState();
    const ear = computeEAR(EYES_CLOSED);
    let severity;
    for (let i = 0; i < 45; i++) {
      severity = classify(state, ear, computeMAR(MOUTH_CLOSED), baselineEar);
    }
    expect(severity).toBe("critical");
  });

  it("resets closedFrames when eyes reopen", () => {
    const state = initState();
    const closedEar = computeEAR(EYES_CLOSED);
    const openEar = computeEAR(EYES_OPEN);
    for (let i = 0; i < 20; i++) {
      classify(state, closedEar, computeMAR(MOUTH_CLOSED), baselineEar);
    }
    expect(state.closedFrames).toBeGreaterThan(0);
    classify(state, openEar, computeMAR(MOUTH_CLOSED), baselineEar);
    expect(state.closedFrames).toBe(0);
  });

  it("escalates to warn from sustained yawning (REQ-2.3)", () => {
    const state = initState();
    const openEar = computeEAR(EYES_OPEN);
    const yawnMar = computeMAR(MOUTH_OPEN);
    let severity;
    for (let i = 0; i < 15; i++) {
      severity = classify(state, openEar, yawnMar, baselineEar);
    }
    expect(severity).toBe("warn");
  });

  it("escalates to critical from sustained head nodding (REQ-2.4)", () => {
    const state = initState();
    const openEar = computeEAR(EYES_OPEN);
    const closedMar = computeMAR(MOUTH_CLOSED);
    const nodPitch = computePitchRatio(HEAD_NODDED);
    let severity;
    for (let i = 0; i < 30; i++) {
      severity = classify(state, openEar, closedMar, baselineEar, nodPitch, baselinePitch);
    }
    expect(severity).toBe("critical");
  });

  it("ignores head pose entirely when pitch is not provided", () => {
    const state = initState();
    const openEar = computeEAR(EYES_OPEN);
    const closedMar = computeMAR(MOUTH_CLOSED);
    let severity;
    for (let i = 0; i < 30; i++) {
      severity = classify(state, openEar, closedMar, baselineEar, undefined, baselinePitch);
    }
    expect(severity).toBe("normal");
  });

  it("combines signals and reports the worst severity (REQ-2.6)", () => {
    const state = initState();
    const closedEar = computeEAR(EYES_CLOSED); // จะไปถึง critical (45 เฟรม)
    const yawnMar = computeMAR(MOUTH_OPEN); // จะไปถึง warn เท่านั้น (15 เฟรม)
    let severity;
    for (let i = 0; i < 45; i++) {
      severity = classify(state, closedEar, yawnMar, baselineEar);
    }
    // สัญญาณตาปิด (critical) ต้องชนะสัญญาณหาว (warn)
    expect(severity).toBe("critical");
  });
});

describe("shouldEscalateNoResponse", () => {
  it("does not escalate when severity is not warn", () => {
    expect(shouldEscalateNoResponse("normal", 0, 9000)).toBe(false);
    expect(shouldEscalateNoResponse("critical", 0, 9000)).toBe(false);
  });

  it("does not escalate when warnStartedAt is null", () => {
    expect(shouldEscalateNoResponse("warn", null, 9000)).toBe(false);
  });

  it("does not escalate before the threshold elapses", () => {
    expect(shouldEscalateNoResponse("warn", 1000, 1000 + 7999)).toBe(false);
  });

  it("escalates once the no-response threshold elapses", () => {
    expect(shouldEscalateNoResponse("warn", 1000, 1000 + 8000)).toBe(true);
  });
});
