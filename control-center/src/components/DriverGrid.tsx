"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SEVERITY_CONFIG, type Severity } from "@/lib/severity";
import ThemeToggle from "@/components/ThemeToggle";
import {
  clearSession,
  fetchDrivers,
  fetchDriverSummary,
  type Driver,
} from "@/lib/api";
import { useAuthGuard } from "@/lib/useAuthGuard";
import {
  useControlCenterSocket,
  type DriverEventMessage,
  type WsStatus,
} from "@/lib/useControlCenterSocket";

type DriverCard = {
  driver: Driver;
  eventCount: number;
  worstSeverity: Severity | null;
};

// ลำดับความรุนแรงเพื่อหา "แย่สุด" ของแต่ละคนขับ
const SEVERITY_RANK: Record<Severity, number> = {
  normal: 0,
  watch: 1,
  warn: 2,
  critical: 3,
};

const WS_STATUS_LABEL: Record<WsStatus, { text: string; dotClass: string }> = {
  connecting: { text: "กำลังเชื่อมต่อ...", dotClass: "bg-warning" },
  connected: { text: "เชื่อมต่อแล้ว (real-time)", dotClass: "bg-success" },
  reconnecting: { text: "หลุดการเชื่อมต่อ กำลังเชื่อมต่อใหม่...", dotClass: "bg-warning" },
  disabled: { text: "ไม่ได้เชื่อมต่อ", dotClass: "bg-secondary" },
};

export default function DriverGrid() {
  const router = useRouter();
  const { ready, user } = useAuthGuard();
  const [cards, setCards] = useState<DriverCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      // ยิงแค่ 2 request (drivers + summary) แทน N+1 (fetchEvents ทีละคน) —
      // summary นับ event/severity ฝั่ง server ให้แล้ว, drivers ให้ metadata (license_no)
      const [drivers, summary] = await Promise.all([
        fetchDrivers(),
        fetchDriverSummary(),
      ]);
      const summaryById = new Map(summary.map((s) => [s.driver_id, s]));
      const cardData: DriverCard[] = drivers.map((driver) => {
        const s = summaryById.get(driver.id);
        const worst: Severity | null = !s
          ? null
          : s.critical_count > 0
            ? "critical"
            : s.warn_count > 0
              ? "warn"
              : s.watch_count > 0
                ? "watch"
                : s.event_count > 0
                  ? "normal"
                  : null;
        return { driver, eventCount: s?.event_count ?? 0, worstSeverity: worst };
      });
      setCards(cardData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ready) void loadData();
  }, [ready, loadData]);

  // อัปเดต card ทันทีเมื่อได้รับ event ใหม่ผ่าน WebSocket (REQ-4.2) — ไม่ต้อง
  // fetch ซ้ำทั้งหน้า merge เฉพาะ card ของคนขับที่ event นั้นเกี่ยวข้อง
  const handleRealtimeEvent = useCallback((msg: DriverEventMessage) => {
    setCards((prev) =>
      prev.map((card) => {
        if (card.driver.id !== msg.driver_id) return card;
        const incomingSev = msg.severity as Severity;
        const currentRank = card.worstSeverity ? SEVERITY_RANK[card.worstSeverity] : -1;
        const worstSeverity =
          SEVERITY_RANK[incomingSev] > currentRank ? incomingSev : card.worstSeverity;
        return { ...card, eventCount: card.eventCount + 1, worstSeverity };
      }),
    );
  }, []);

  const { status: wsStatus } = useControlCenterSocket(handleRealtimeEvent);

  function handleLogout() {
    clearSession();
    router.replace("/login");
  }

  if (!ready) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center text-body-secondary">
        กำลังตรวจสอบสิทธิ์...
      </div>
    );
  }

  const wsCfg = WS_STATUS_LABEL[wsStatus];

  return (
    <div className="min-vh-100">
      <header className="d-flex justify-content-between align-items-center px-3 px-md-4 py-3 border-bottom flex-wrap gap-2">
        <div className="d-flex align-items-center gap-2">
          <Image src="/assets/images/icon.png" alt="DriveGuard" width={36} height={36} priority />
          <div>
            <div className="fw-bold fs-5">DriveGuard — Control Center</div>
            <div className="small text-body-secondary">
              {user ? `เข้าสู่ระบบเป็น ${user.email} (${user.role})` : "Control Center"}
            </div>
          </div>
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <span className="d-flex align-items-center gap-2 small">
            <span className={`ws-dot ${wsCfg.dotClass}`} />
            <span className="d-none d-md-inline">{wsCfg.text}</span>
          </span>
          <Link href="/drivers" className="btn btn-outline-secondary btn-sm">
            จัดการคนขับ
          </Link>
          <Link href="/reports" className="btn btn-outline-secondary btn-sm">
            รายงาน
          </Link>
          <Link href="/rule-models" className="btn btn-outline-secondary btn-sm">
            Rule Model
          </Link>
          <button
            className="btn btn-outline-secondary btn-sm"
            onClick={loadData}
            disabled={loading}
          >
            รีเฟรช
          </button>
          <button className="btn btn-outline-danger btn-sm" onClick={handleLogout}>
            ออกจากระบบ
          </button>
          <ThemeToggle />
        </div>
      </header>

      <main className="container-fluid px-3 px-md-4 py-4">
        {loading ? (
          <div className="text-center text-body-secondary py-5">
            กำลังโหลดข้อมูลจากฐานข้อมูล...
          </div>
        ) : error ? (
          <div className="alert alert-danger">{error}</div>
        ) : cards.length === 0 ? (
          <div className="text-center text-body-secondary py-5">
            ยังไม่มีคนขับในระบบ —{" "}
            <Link href="/drivers">ลงทะเบียนคนขับ</Link>
          </div>
        ) : (
          <div className="row g-3">
            {cards.map(({ driver, eventCount, worstSeverity }) => {
              const config = SEVERITY_CONFIG[worstSeverity ?? "normal"];
              return (
                <div className="col-6 col-md-4 col-lg-3" key={driver.id}>
                  <Link href={`/drivers/${driver.id}`} className="text-decoration-none">
                    <div
                      className={`card driver-card h-100 ${config.cardClass} ${
                        worstSeverity === "critical" ? "pulse-critical" : ""
                      }`}
                    >
                      <div className="card-body">
                        <div className="d-flex justify-content-between align-items-start mb-2">
                          <h3 className="h6 mb-0">{driver.name}</h3>
                          <span className={`badge ${config.badgeClass}`}>
                            {config.label}
                          </span>
                        </div>
                        <div className="small text-body-secondary mb-2">
                          {driver.license_no}
                        </div>
                        <div className="small">จำนวนเหตุการณ์สะสม: {eventCount}</div>
                      </div>
                    </div>
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
