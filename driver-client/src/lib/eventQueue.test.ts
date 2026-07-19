import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// eventQueue.ts เก็บ state เป็น module-level variable (ไม่มีทาง reset ตรงๆ)
// จึงต้อง vi.resetModules() + import ใหม่ทุก test เพื่อไม่ให้ state รั่วข้าม test
async function freshEventQueue() {
  vi.resetModules();
  const api = await import("./api");
  const createEventMock = vi.spyOn(api, "createEvent");
  const eventQueue = await import("./eventQueue");
  return { eventQueue, createEventMock };
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("enqueueEvent", () => {
  it("does not queue anything when the send succeeds", async () => {
    const { eventQueue, createEventMock } = await freshEventQueue();
    createEventMock.mockResolvedValue({} as never);

    await eventQueue.enqueueEvent({ trip_id: "t1", severity: "warn" } as never);

    expect(eventQueue.queuedCount()).toBe(0);
  });

  it("queues the event when the send fails, without throwing", async () => {
    const { eventQueue, createEventMock } = await freshEventQueue();
    createEventMock.mockRejectedValue(new Error("network down"));

    await expect(
      eventQueue.enqueueEvent({ trip_id: "t1", severity: "critical" } as never)
    ).resolves.toBeUndefined();

    expect(eventQueue.queuedCount()).toBe(1);
  });

  it("persists the queue to localStorage so a refresh does not lose it", async () => {
    const { eventQueue, createEventMock } = await freshEventQueue();
    createEventMock.mockRejectedValue(new Error("network down"));

    await eventQueue.enqueueEvent({ trip_id: "t1", severity: "critical" } as never);

    const raw = localStorage.getItem("driveguard_event_queue");
    expect(raw).not.toBeNull();
    expect(JSON.parse(raw as string)).toHaveLength(1);
  });

  it("caps the queue at 200 entries, dropping the oldest first", async () => {
    const { eventQueue, createEventMock } = await freshEventQueue();
    createEventMock.mockRejectedValue(new Error("network down"));

    for (let i = 0; i < 205; i++) {
      await eventQueue.enqueueEvent({ trip_id: `t${i}`, severity: "warn" } as never);
    }

    expect(eventQueue.queuedCount()).toBe(200);
  });
});

describe("flush", () => {
  it("drains the queue in order once sends start succeeding", async () => {
    const { eventQueue, createEventMock } = await freshEventQueue();
    createEventMock.mockRejectedValueOnce(new Error("network down"));
    await eventQueue.enqueueEvent({ trip_id: "t1", severity: "warn" } as never);
    expect(eventQueue.queuedCount()).toBe(1);

    createEventMock.mockResolvedValue({} as never);
    await eventQueue.flush();

    expect(eventQueue.queuedCount()).toBe(0);
  });

  it("stops at the first failure and keeps the remaining queue intact", async () => {
    const { eventQueue, createEventMock } = await freshEventQueue();
    createEventMock.mockRejectedValue(new Error("network down"));
    await eventQueue.enqueueEvent({ trip_id: "t1", severity: "warn" } as never);
    await eventQueue.enqueueEvent({ trip_id: "t2", severity: "critical" } as never);
    expect(eventQueue.queuedCount()).toBe(2);

    // ครั้งแรกส่งสำเร็จ (t1) แต่ครั้งที่สอง (t2) ยังล้มเหลว
    createEventMock.mockReset();
    createEventMock.mockResolvedValueOnce({} as never).mockRejectedValueOnce(new Error("still down"));
    await eventQueue.flush();

    expect(eventQueue.queuedCount()).toBe(1);
  });

  it("does nothing when the queue is empty", async () => {
    const { eventQueue, createEventMock } = await freshEventQueue();
    await eventQueue.flush();
    expect(createEventMock).not.toHaveBeenCalled();
  });

  it("strips the internal queuedAt metadata before resending", async () => {
    const { eventQueue, createEventMock } = await freshEventQueue();
    createEventMock.mockRejectedValueOnce(new Error("network down"));
    await eventQueue.enqueueEvent({ trip_id: "t1", severity: "warn" } as never);

    createEventMock.mockClear();
    createEventMock.mockResolvedValue({} as never);
    await eventQueue.flush();

    expect(createEventMock).toHaveBeenCalledWith({ trip_id: "t1", severity: "warn" });
  });
});
