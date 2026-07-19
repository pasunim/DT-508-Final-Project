"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import {
  activateRuleModel,
  deactivateRuleModel,
  deleteRuleModel,
  fetchRuleModels,
  uploadRuleModel,
  type RuleModelInfo,
} from "@/lib/api";
import { useAuthGuard } from "@/lib/useAuthGuard";

export default function RuleModelManager() {
  const { ready, user } = useAuthGuard();
  const isAdmin = user?.role === "admin";

  const [models, setModels] = useState<RuleModelInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [name, setName] = useState("");
  const modelJsonRef = useRef<HTMLInputElement>(null);
  const weightsRef = useRef<HTMLInputElement>(null);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);

  const loadModels = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setModels(await fetchRuleModels());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "โหลดรายชื่อโมเดลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ready) void loadModels();
  }, [ready, loadModels]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    const modelJsonFile = modelJsonRef.current?.files?.[0];
    const weightsFile = weightsRef.current?.files?.[0];
    if (!modelJsonFile || !weightsFile) {
      setUploadError("ต้องเลือกทั้งไฟล์ model.json และไฟล์ weights (.bin)");
      return;
    }
    setUploadError("");
    setUploading(true);
    try {
      await uploadRuleModel(name, modelJsonFile, weightsFile);
      setName("");
      if (modelJsonRef.current) modelJsonRef.current.value = "";
      if (weightsRef.current) weightsRef.current.value = "";
      await loadModels();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "อัปโหลดโมเดลไม่สำเร็จ");
    } finally {
      setUploading(false);
    }
  }

  async function handleToggleActive(model: RuleModelInfo) {
    setBusyId(model.id);
    try {
      if (model.is_active) {
        await deactivateRuleModel(model.id);
      } else {
        await activateRuleModel(model.id);
      }
      await loadModels();
    } catch (err) {
      alert(err instanceof Error ? err.message : "เปลี่ยนสถานะไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(model: RuleModelInfo) {
    if (!confirm(`ลบโมเดล "${model.name}" ?`)) return;
    setBusyId(model.id);
    try {
      await deleteRuleModel(model.id);
      await loadModels();
    } catch (err) {
      alert(err instanceof Error ? err.message : "ลบไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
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
          <div className="fw-bold fs-5">จัดการ Rule Model (TFJS)</div>
        </div>
        <ThemeToggle />
      </header>

      <main className="container-fluid px-3 px-md-4 py-4">
        <div className="row g-4">
          <div className="col-12 col-lg-4">
            <div className="card">
              <div className="card-body">
                <h2 className="h6 mb-1">อัปโหลดโมเดลใหม่</h2>
                <p className="text-body-secondary small mb-3">
                  โมเดลจาก Teachable Machine (TensorFlow.js export) — ต้องมีทั้งไฟล์
                  model.json และไฟล์ weights (.bin)
                </p>
                {!isAdmin && (
                  <div className="alert alert-warning py-2 small">
                    เฉพาะ admin เท่านั้นที่จัดการโมเดลได้
                  </div>
                )}
                <form onSubmit={handleUpload}>
                  <div className="mb-3">
                    <label className="form-label small">ชื่อโมเดล</label>
                    <input
                      className="form-control"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={!isAdmin}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label small">ไฟล์ model.json</label>
                    <input
                      type="file"
                      className="form-control"
                      accept="application/json,.json"
                      ref={modelJsonRef}
                      disabled={!isAdmin}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label small">ไฟล์ weights (.bin)</label>
                    <input
                      type="file"
                      className="form-control"
                      accept=".bin"
                      ref={weightsRef}
                      disabled={!isAdmin}
                      required
                    />
                  </div>
                  {uploadError && (
                    <div className="alert alert-danger py-2 small">{uploadError}</div>
                  )}
                  <button
                    type="submit"
                    className="btn btn-primary w-100"
                    disabled={!isAdmin || uploading}
                  >
                    {uploading ? "กำลังอัปโหลด..." : "อัปโหลด"}
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-8">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h2 className="h6 mb-0">โมเดลในระบบ ({models.length})</h2>
              <button
                className="btn btn-outline-secondary btn-sm"
                onClick={loadModels}
                disabled={loading}
              >
                รีเฟรช
              </button>
            </div>

            {loading ? (
              <div className="text-body-secondary">กำลังโหลด...</div>
            ) : loadError ? (
              <div className="alert alert-danger py-2 small">{loadError}</div>
            ) : models.length === 0 ? (
              <div className="text-body-secondary small">
                ยังไม่มีโมเดลในระบบ — อัปโหลดโมเดลแรกทางซ้าย
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle">
                  <thead>
                    <tr>
                      <th>ชื่อโมเดล</th>
                      <th>อัปโหลดเมื่อ</th>
                      <th>สถานะ</th>
                      {isAdmin && <th></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {models.map((m) => (
                      <tr key={m.id}>
                        <td>{m.name}</td>
                        <td className="small text-body-secondary">
                          {new Date(m.created_at).toLocaleString("th-TH")}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              m.is_active
                                ? "bg-success-subtle text-success-emphasis"
                                : "bg-secondary-subtle text-secondary-emphasis"
                            }`}
                          >
                            {m.is_active ? "ใช้งานอยู่" : "ปิดใช้งาน"}
                          </span>
                        </td>
                        {isAdmin && (
                          <td className="text-end d-flex gap-2 justify-content-end">
                            <button
                              className="btn btn-outline-secondary btn-sm"
                              onClick={() => handleToggleActive(m)}
                              disabled={busyId === m.id}
                            >
                              {m.is_active ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                            </button>
                            <button
                              className="btn btn-outline-danger btn-sm"
                              onClick={() => handleDelete(m)}
                              disabled={busyId === m.id}
                            >
                              ลบ
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
