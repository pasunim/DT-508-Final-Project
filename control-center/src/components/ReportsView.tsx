"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import {
  downloadDriverSummaryPdf,
  downloadEventsCsv,
  fetchDriverSummary,
  type DriverSummary,
} from "@/lib/api";
import { useAuthGuard } from "@/lib/useAuthGuard";

export default function ReportsView() {
  const { ready } = useAuthGuard();
  const [summary, setSummary] = useState<DriverSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);
  const [exportError, setExportError] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setSummary(
        await fetchDriverSummary({
          date_from: dateFrom || undefined,
          date_to: dateTo || undefined,
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดรายงานไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ready) void loadData();
  }, [ready, loadData]);

  async function handleExportCsv() {
    setExporting("csv");
    setExportError("");
    try {
      await downloadEventsCsv();
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "ส่งออก CSV ไม่สำเร็จ");
    } finally {
      setExporting(null);
    }
  }

  async function handleExportPdf() {
    setExporting("pdf");
    setExportError("");
    try {
      await downloadDriverSummaryPdf({
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      });
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "ส่งออก PDF ไม่สำเร็จ");
    } finally {
      setExporting(null);
    }
  }

  function handleClearRange() {
    setDateFrom("");
    setDateTo("");
  }

  if (!ready) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center text-body-secondary">
        กำลังตรวจสอบสิทธิ์...
      </div>
    );
  }

  return (
    <div className="min-vh-100">
      <header className="d-flex justify-content-between align-items-center px-3 px-md-4 py-3 border-bottom flex-wrap gap-2">
        <div>
          <Link href="/" className="small text-body-secondary">
            ← กลับหน้า Dashboard
          </Link>
          <div className="fw-bold fs-5">รายงานสรุปสถิติ</div>
        </div>
        <ThemeToggle />
      </header>

      <main className="container-fluid px-3 px-md-4 py-4">
        <div className="d-flex flex-wrap align-items-end gap-2 mb-3">
          <div>
            <label className="form-label small mb-1" htmlFor="date-from">
              จากวันที่
            </label>
            <input
              id="date-from"
              type="date"
              className="form-control form-control-sm"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => setDateFrom(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label small mb-1" htmlFor="date-to">
              ถึงวันที่
            </label>
            <input
              id="date-to"
              type="date"
              className="form-control form-control-sm"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
          {(dateFrom || dateTo) && (
            <button className="btn btn-link btn-sm" onClick={handleClearRange}>
              ล้างช่วงวันที่
            </button>
          )}
        </div>

        <div className="d-flex flex-wrap gap-2 mb-3">
          <button
            className="btn btn-outline-secondary btn-sm"
            onClick={handleExportCsv}
            disabled={exporting !== null}
          >
            {exporting === "csv" ? "กำลังส่งออก..." : "ส่งออกเหตุการณ์ทั้งหมด (CSV)"}
          </button>
          <button
            className="btn btn-outline-secondary btn-sm"
            onClick={handleExportPdf}
            disabled={exporting !== null}
          >
            {exporting === "pdf" ? "กำลังส่งออก..." : "ส่งออกรายงานสรุป (PDF)"}
          </button>
        </div>
        {exportError && <div className="alert alert-danger py-2 small">{exportError}</div>}

        {loading ? (
          <div className="text-center text-body-secondary py-5">กำลังโหลดรายงาน...</div>
        ) : error ? (
          <div className="alert alert-danger">{error}</div>
        ) : summary.length === 0 ? (
          <div className="text-center text-body-secondary py-5">ยังไม่มีคนขับในระบบ</div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle">
              <thead>
                <tr>
                  <th>ชื่อคนขับ</th>
                  <th>จำนวนทริป</th>
                  <th>เหตุการณ์ทั้งหมด</th>
                  <th>Watch</th>
                  <th>Warn</th>
                  <th>Critical</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((row) => (
                  <tr key={row.driver_id}>
                    <td>
                      <Link href={`/drivers/${row.driver_id}`}>{row.driver_name}</Link>
                    </td>
                    <td>{row.trip_count}</td>
                    <td>{row.event_count}</td>
                    <td>{row.watch_count}</td>
                    <td>{row.warn_count}</td>
                    <td>{row.critical_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
