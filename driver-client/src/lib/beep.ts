// เสียงเตือนแบบ beep ผ่าน Web Audio API (ไม่ต้องพึ่งไฟล์เสียง/Speech Synthesis)
// warn = ปิ๊บช้าๆ ห่างๆ เสียงเบา, critical = ปิ๊บถี่ เสียงดังกว่า (คล้าย smoke detector)

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    audioCtx = new AudioContext();
  }
  return audioCtx;
}

function playTone(ctx: AudioContext, startAt: number, duration: number, freq: number, gain: number) {
  const osc = ctx.createOscillator();
  const gainNode = ctx.createGain();
  osc.type = "square";
  osc.frequency.value = freq;
  gainNode.gain.value = gain;
  osc.connect(gainNode);
  gainNode.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + duration);
}

export type BeepPattern = {
  beeps: number; // จำนวนปิ๊บต่อชุด
  beepDuration: number; // ความยาวแต่ละปิ๊บ (วินาที)
  gap: number; // ช่วงห่างระหว่างปิ๊บ (วินาที)
  freq: number; // ความถี่เสียง (Hz)
  gain: number; // ความดัง 0-1
};

export const WARN_PATTERN: BeepPattern = {
  beeps: 1,
  beepDuration: 0.15,
  gap: 0.15,
  freq: 880,
  gain: 0.15,
};

export const CRITICAL_PATTERN: BeepPattern = {
  beeps: 3,
  beepDuration: 0.12,
  gap: 0.08,
  freq: 1200,
  gain: 0.3,
};

// เสียงแจ้งข้อความจาก operator (REQ-3.3) — โทนต่ำกว่า warn/critical ให้แยกแยะได้ว่า
// เป็นข้อความจากคน ไม่ใช่การเตือนความง่วงจากระบบ
export const OPERATOR_MESSAGE_PATTERN: BeepPattern = {
  beeps: 2,
  beepDuration: 0.1,
  gap: 0.1,
  freq: 660,
  gain: 0.2,
};

export function playBeepPattern(pattern: BeepPattern): void {
  try {
    const ctx = getAudioContext();
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    let t = ctx.currentTime;
    for (let i = 0; i < pattern.beeps; i++) {
      playTone(ctx, t, pattern.beepDuration, pattern.freq, pattern.gain);
      t += pattern.beepDuration + pattern.gap;
    }
  } catch {
    // เบราว์เซอร์บางตัวอาจ block AudioContext ก่อน user interaction — ไม่ให้ล้มทั้งแอป
  }
}
