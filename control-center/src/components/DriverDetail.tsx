"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SEVERITY_CONFIG, type Severity } from "@/lib/severity";
import {
  fetchDriverHistory,
  fetchDrivers,
  fetchEvents,
  sendMessageToDriver,
  type Driver,
  type DriverEvent,
  type DriverHistory,
} from "@/lib/api";
import { useAuthGuard } from "@/lib/useAuthGuard";
import ThemeToggle from "@/components/ThemeToggle";

const PAGE_SIZE = 10;
const HISTORY_DAYS = 14;

export default function DriverDetail({ driverId }: { driverId: string }) {
  const { ready } = useAuthGuard();
  const [driver, setDriver] = useState<Driver | null>(null);
  const [events, setEvents] = useState<DriverEvent[]>([]);
  const [history, setHistory] = useState<DriverHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);

  const [messageText, setMessageText] = useState("");
  const [messageSeverity, setMessageSeverity] = useState<"info" | "warn" | "critical">("info");
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<{ ok: boolean; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      // ใช้ fetchDrivers แล้วหา (เพราะ list ถูก cache ง่าย + endpoint get เดี่ยวก็มี)
      const [drivers, evts, hist] = await Promise.all([
        fetchDrivers(),
        fetchEvents({ driver_id: driverId }),
        fetchDriverHistory(driverId, HISTORY_DAYS),
      ]);
      setDriver(drivers.find((d) => d.id === driverId) ?? null);
      setEvents(evts);
      setHistory(hist);
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [driverId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ready) void loadData();
  }, [ready, loadData]);

  if (!ready || loading) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center text-body-secondary">
        กำลังโหลด...
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-vh-100 d-flex flex-column align-items-center justify-content-center gap-3">
        <div className="alert alert-danger">{error}</div>
        <Link href="/" className="btn btn-outline-secondary btn-sm">
          กลับหน้า Dashboard
        </Link>
      </div>
    );
  }

  if (!driver) {
    return (
      <div className="min-vh-100 d-flex flex-column align-items-center justify-content-center gap-3">
        <div>ไม่พบข้อมูลคนขับรายนี้</div>
        <Link href="/" className="btn btn-outline-secondary btn-sm">
          กลับหน้า Dashboard
        </Link>
      </div>
    );
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setSendResult(null);
    try {
      const result = await sendMessageToDriver(driverId, {
        text: messageText,
        severity: messageSeverity,
      });
      setSendResult(
        result.delivered
          ? { ok: true, text: "ส่งข้อความสำเร็จ — คนขับได้รับแล้ว" }
          : { ok: false, text: "ส่งไม่สำเร็จ — คนขับไม่ได้ออนไลน์อยู่ในขณะนี้" },
      );
      if (result.delivered) setMessageText("");
    } catch (err) {
      setSendResult({
        ok: false,
        text: err instanceof Error ? err.message : "ส่งข้อความไม่สำเร็จ",
      });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="min-vh-100">
      <header className="d-flex justify-content-between align-items-center px-3 px-md-4 py-3 border-bottom flex-wrap gap-2">
        <div>
          <Link href="/" className="small text-body-secondary">
            ← กลับหน้า Dashboard
          </Link>
          <div className="fw-bold fs-5">{driver.name}</div>
        </div>
        <ThemeToggle />
      </header>

      <main className="container-fluid px-3 px-md-4 py-4">
        <section className="row g-3 mb-4">
          <div className="col-12 col-md-5">
            <div className="card h-100">
              <div className="card-body">
                <h2 className="h6 text-body-secondary">ข้อมูลคนขับ</h2>
                <div className="small mb-1">เลขใบขับขี่: {driver.license_no}</div>
                <div className="small mb-1">
                  ยินยอมเก็บข้อมูลเมื่อ:{" "}
                  {driver.consent_given_at
                    ? new Date(driver.consent_given_at).toLocaleString("th-TH")
                    : "-"}
                </div>
                <div className="small">จำนวนเหตุการณ์ทั้งหมด: {events.length}</div>
              </div>
            </div>
          </div>

          <div className="col-12 col-md-7">
            <div className="card h-100">
              <div className="card-body">
                <h2 className="h6 text-body-secondary">ส่งข้อความ/เสียงเตือนถึงคนขับ</h2>
                <form onSubmit={handleSendMessage} className="d-flex flex-column gap-2">
                  <textarea
                    className="form-control"
                    rows={2}
                    placeholder="พิมพ์ข้อความถึงคนขับ..."
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    required
                    maxLength={500}
                  />
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <select
                      className="form-select form-select-sm w-auto"
                      value={messageSeverity}
                      onChange={(e) =>
                        setMessageSeverity(e.target.value as "info" | "warn" | "critical")
                      }
                    >
                      <option value="info">ทั่วไป</option>
                      <option value="warn">เตือน</option>
                      <option value="critical">วิกฤต</option>
                    </select>
                    <button
                      className="btn btn-primary btn-sm"
                      type="submit"
                      disabled={sending || !messageText.trim()}
                    >
                      {sending ? "กำลังส่ง..." : "ส่งข้อความ"}
                    </button>
                  </div>
                  {sendResult && (
                    <div className={`small ${sendResult.ok ? "text-success" : "text-danger"}`}>
                      {sendResult.text}
                    </div>
                  )}
                </form>
              </div>
            </div>
          </div>
        </section>

        {history && (
          <section className="mb-4">
            <h2 className="h6 text-body-secondary">
              สรุปรายวันย้อนหลัง {HISTORY_DAYS} วัน
            </h2>
            {(() => {
              const days = history.days;
              const today = days[days.length - 1];
              const yesterday = days.length >= 2 ? days[days.length - 2] : null;
              const diff = yesterday ? today.event_count - yesterday.event_count : null;
              return (
                <>
                  <div className="row g-3 mb-3">
                    <div className="col-6 col-md-3">
                      <div className="card h-100">
                        <div className="card-body">
                          <div className="small text-body-secondary">วันนี้ — เหตุการณ์ทั้งหมด</div>
                          <div className="fs-4 fw-bold">{today.event_count}</div>
                          {diff !== null && (
                            <div
                              className={`small ${diff > 0 ? "text-danger" : diff < 0 ? "text-success" : "text-body-secondary"}`}
                            >
                              {diff > 0 ? `▲ +${diff}` : diff < 0 ? `▼ ${diff}` : "เท่าเดิม"}{" "}
                              เทียบเมื่อวาน
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div className="card h-100">
                        <div className="card-body">
                          <div className="small text-body-secondary">วันนี้ — Watch</div>
                          <div className="fs-4 fw-bold">{today.watch_count}</div>
                        </div>
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div className="card h-100">
                        <div className="card-body">
                          <div className="small text-body-secondary">วันนี้ — Warn</div>
                          <div className="fs-4 fw-bold">{today.warn_count}</div>
                        </div>
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div className="card h-100">
                        <div className="card-body">
                          <div className="small text-body-secondary">วันนี้ — Critical</div>
                          <div className="fs-4 fw-bold text-danger">{today.critical_count}</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="table-responsive">
                    <table className="table table-sm table-hover align-middle">
                      <thead>
                        <tr>
                          <th>วันที่</th>
                          <th>ทริป</th>
                          <th>เหตุการณ์รวม</th>
                          <th>Watch</th>
                          <th>Warn</th>
                          <th>Critical</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...days].reverse().map((d) => (
                          <tr key={d.date}>
                            <td className="small">
                              {new Date(d.date).toLocaleDateString("th-TH", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </td>
                            <td>{d.trip_count}</td>
                            <td>{d.event_count}</td>
                            <td>{d.watch_count}</td>
                            <td>{d.warn_count}</td>
                            <td className={d.critical_count > 0 ? "text-danger fw-semibold" : undefined}>
                              {d.critical_count}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}
          </section>
        )}

        <section>
          <h2 className="h6 text-body-secondary">ประวัติเหตุการณ์ (จากฐานข้อมูลจริง)</h2>
          {events.length === 0 ? (
            <div className="text-body-secondary small">ยังไม่มีเหตุการณ์ของคนขับรายนี้</div>
          ) : (
            (() => {
              const totalPages = Math.ceil(events.length / PAGE_SIZE);
              const currentPage = Math.min(page, totalPages);
              const startIdx = (currentPage - 1) * PAGE_SIZE;
              const pageEvents = events.slice(startIdx, startIdx + PAGE_SIZE);
              return (
                <>
                  <div className="table-responsive">
                    <table className="table table-hover align-middle">
                      <thead>
                        <tr>
                          <th>เวลา</th>
                          <th>ระดับ</th>
                          <th>EAR</th>
                          <th>MAR</th>
                          <th>Head Pose</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageEvents.map((event) => {
                          const sev = event.severity as Severity;
                          const cfg = SEVERITY_CONFIG[sev] ?? SEVERITY_CONFIG.normal;
                          return (
                            <tr key={event.id}>
                              <td className="small">
                                {new Date(event.created_at).toLocaleString("th-TH")}
                              </td>
                              <td>
                                <span className={`badge ${cfg.badgeClass}`}>{cfg.label}</span>
                              </td>
                              <td>{event.ear_value?.toFixed(2) ?? "-"}</td>
                              <td>{event.mar_value?.toFixed(2) ?? "-"}</td>
                              <td>{event.head_pose_value?.toFixed(2) ?? "-"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
                    <span className="small text-body-secondary">
                      แสดง {startIdx + 1}–{startIdx + pageEvents.length} จาก {events.length} เหตุการณ์
                    </span>
                    <div className="btn-group">
                      <button
                        className="btn btn-outline-secondary btn-sm"
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={currentPage <= 1}
                      >
                        ก่อนหน้า
                      </button>
                      <span className="btn btn-outline-secondary btn-sm disabled">
                        {currentPage} / {totalPages}
                      </span>
                      <button
                        className="btn btn-outline-secondary btn-sm"
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={currentPage >= totalPages}
                      >
                        ถัดไป
                      </button>
                    </div>
                  </div>
                </>
              );
            })()
          )}
        </section>
      </main>
    </div>
  );
}
