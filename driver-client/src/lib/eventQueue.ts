"use client";

import { createEvent, type EventInput } from "@/lib/api";

// คิวส่ง event ที่ทนต่อเน็ตหลุด (REQ-3.2 negative case): ถ้า POST /api/events ล้มเหลว
// (เน็ตหลุดชั่วคราวขณะเกิด critical event) ห้ามปล่อยให้ event หายเงียบ — ให้เก็บเข้าคิว
// แล้ว retry อัตโนมัติจนกว่าจะสำเร็จ แทนการ .catch() ทิ้งเฉยๆ
//
// เก็บคิวใน localStorage ด้วย เผื่อรีเฟรช/ปิดแท็บกลางคัน event ที่ยังส่งไม่สำเร็จจะไม่หาย

const STORAGE_KEY = "driveguard_event_queue";
const MAX_QUEUE = 200; // กันคิวบวมไม่จำกัดถ้าออฟไลน์ยาวมาก (เก็บ event ล่าสุดไว้)
const RETRY_BASE_MS = 2000;
const RETRY_MAX_MS = 30000;

type QueuedEvent = EventInput & { queuedAt: number };

let queue: QueuedEvent[] = [];
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = RETRY_BASE_MS;
let flushing = false;

function load(): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    queue = raw ? JSON.parse(raw) : [];
  } catch {
    queue = [];
  }
}

function persist(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // localStorage เต็ม/ถูกปิด — ยังทำงานต่อด้วยคิวใน memory ได้
  }
}

let loaded = false;
function ensureLoaded(): void {
  if (!loaded) {
    load();
    loaded = true;
  }
}

/**
 * ส่ง event; ถ้าสำเร็จจบเลย ถ้าล้มเหลวเข้าคิวไว้ retry (ไม่ throw ออกไปให้ UI พัง)
 * critical event ที่ส่งตอนเน็ตหลุดจะถูกเก็บไว้และส่งซ้ำเมื่อเน็ตกลับมา
 */
export async function enqueueEvent(input: EventInput): Promise<void> {
  ensureLoaded();
  try {
    await createEvent(input);
  } catch {
    queue.push({ ...input, queuedAt: Date.now() });
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
    persist();
    scheduleRetry();
  }
}

function scheduleRetry(): void {
  if (retryTimer !== null) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void flush();
  }, retryDelay);
}

/** พยายามส่งทุก event ในคิวตามลำดับ — สำเร็จก็เอาออกจากคิว, ล้มเหลวก็ backoff แล้วลองใหม่ */
export async function flush(): Promise<void> {
  ensureLoaded();
  if (flushing || queue.length === 0) return;
  flushing = true;
  try {
    while (queue.length > 0) {
      const next = queue[0];
      try {
        // ส่งเฉพาะฟิลด์ event จริง (ตัด queuedAt ที่เป็น metadata ภายในออก)
        const { queuedAt: _q, ...payload } = next;
        void _q;
        await createEvent(payload);
        queue.shift();
        persist();
      } catch {
        // ยังส่งไม่ได้ — เพิ่ม backoff แล้วนัด retry รอบใหม่ (เก็บคิวไว้เหมือนเดิม)
        retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
        scheduleRetry();
        return;
      }
    }
    // คิวว่างแล้ว — รีเซ็ต backoff กลับค่าเริ่มต้น
    retryDelay = RETRY_BASE_MS;
  } finally {
    flushing = false;
  }
}

export function queuedCount(): number {
  ensureLoaded();
  return queue.length;
}
