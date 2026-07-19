"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createDriver,
  createDriverAccount,
  deleteDriver,
  deleteFaceEmbedding,
  enrollFace,
  fetchDrivers,
  resetDriverPassword,
  clearSession,
  type Driver,
} from "@/lib/api";
import { useAuthGuard } from "@/lib/useAuthGuard";
import ThemeToggle from "@/components/ThemeToggle";
import FaceCapture from "@/components/FaceCapture";

export default function DriverManager() {
  const router = useRouter();
  const { ready, user } = useAuthGuard();

  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [name, setName] = useState("");
  const [licenseNo, setLicenseNo] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // ตั้งบัญชี login ย้อนหลังให้คนขับที่ยังไม่มีบัญชี (แถวเดียวเปิดฟอร์มได้ทีละแถว)
  const [accountDriverId, setAccountDriverId] = useState<string | null>(null);
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");
  const [accountError, setAccountError] = useState("");
  const [accountSubmitting, setAccountSubmitting] = useState(false);

  // รีเซ็ตรหัสผ่านคนขับที่มีบัญชีอยู่แล้ว (แทน "forgot password" — ยังไม่มี email
  // service จึงให้ admin ตั้งรหัสใหม่ให้แทนการส่ง reset link)
  const [resetDriverId, setResetDriverId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetSubmitting, setResetSubmitting] = useState(false);

  // ลงทะเบียน/ลบใบหน้า (REQ-1.1/1.5) — เปิดฟอร์มถ่ายภาพได้ทีละแถวเหมือน account/reset
  const [faceDriverId, setFaceDriverId] = useState<string | null>(null);
  const [faceError, setFaceError] = useState("");
  const [faceSubmitting, setFaceSubmitting] = useState(false);

  const isAdmin = user?.role === "admin";

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setDrivers(await fetchDrivers());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // โหลดรายชื่อคนขับหลังผ่าน auth guard - data fetching หลัง mount เป็น pattern มาตรฐาน
    // (setState เกิดใน async callback ของ loadDrivers ไม่ใช่ sync ตรงๆ ใน effect body)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ready) void loadDrivers();
  }, [ready, loadDrivers]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setSubmitting(true);
    try {
      await createDriver({ name, license_no: licenseNo, consent, email, password });
      setName("");
      setLicenseNo("");
      setEmail("");
      setPassword("");
      setConsent(false);
      await loadDrivers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "เพิ่มคนขับไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string, driverName: string) {
    if (!confirm(`ลบคนขับ "${driverName}" ?`)) return;
    try {
      await deleteDriver(id);
      await loadDrivers();
    } catch (err) {
      alert(err instanceof Error ? err.message : "ลบไม่สำเร็จ");
    }
  }

  function openAccountForm(driverId: string) {
    setAccountDriverId(driverId);
    setAccountEmail("");
    setAccountPassword("");
    setAccountError("");
  }

  async function handleCreateAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!accountDriverId) return;
    setAccountError("");
    setAccountSubmitting(true);
    try {
      await createDriverAccount(accountDriverId, {
        email: accountEmail,
        password: accountPassword,
      });
      setAccountDriverId(null);
      await loadDrivers();
    } catch (err) {
      setAccountError(err instanceof Error ? err.message : "ตั้งบัญชีไม่สำเร็จ");
    } finally {
      setAccountSubmitting(false);
    }
  }

  function openResetForm(driverId: string) {
    setResetDriverId(driverId);
    setResetPassword("");
    setResetError("");
    setResetSuccess(false);
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetDriverId) return;
    setResetError("");
    setResetSuccess(false);
    setResetSubmitting(true);
    try {
      await resetDriverPassword(resetDriverId, resetPassword);
      setResetSuccess(true);
      setResetPassword("");
    } catch (err) {
      setResetError(err instanceof Error ? err.message : "รีเซ็ตรหัสผ่านไม่สำเร็จ");
    } finally {
      setResetSubmitting(false);
    }
  }

  function openFaceForm(driverId: string) {
    setFaceDriverId(driverId);
    setFaceError("");
  }

  async function handleFaceCaptured(embedding: number[]) {
    if (!faceDriverId) return;
    setFaceSubmitting(true);
    setFaceError("");
    try {
      await enrollFace(faceDriverId, embedding);
      setFaceDriverId(null);
      await loadDrivers();
    } catch (err) {
      setFaceError(err instanceof Error ? err.message : "ลงทะเบียนใบหน้าไม่สำเร็จ");
    } finally {
      setFaceSubmitting(false);
    }
  }

  async function handleDeleteFace(driverId: string, driverName: string) {
    if (!confirm(`ลบข้อมูลใบหน้าของ "${driverName}" ?`)) return;
    try {
      await deleteFaceEmbedding(driverId);
      await loadDrivers();
    } catch (err) {
      alert(err instanceof Error ? err.message : "ลบข้อมูลใบหน้าไม่สำเร็จ");
    }
  }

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

  return (
    <div className="min-vh-100">
      <header className="d-flex justify-content-between align-items-center px-3 px-md-4 py-3 border-bottom flex-wrap gap-2">
        <div>
          <div className="fw-bold fs-5">DriveGuard — จัดการคนขับ</div>
          <div className="small text-body-secondary">
            {user ? `${user.email} (${user.role})` : ""}
          </div>
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <Link href="/" className="btn btn-outline-secondary btn-sm">
            Dashboard
          </Link>
          <button className="btn btn-outline-danger btn-sm" onClick={handleLogout}>
            ออกจากระบบ
          </button>
          <ThemeToggle />
        </div>
      </header>

      <main className="container-fluid px-3 px-md-4 py-4">
        <div className="row g-4">
          {/* ฟอร์มลงทะเบียนคนขับ */}
          <div className="col-12 col-lg-4">
            <div className="card">
              <div className="card-body">
                <h2 className="h6 mb-1">ลงทะเบียนคนขับใหม่</h2>
                <p className="text-body-secondary small mb-3">
                  ต้องตั้งอีเมล/รหัสผ่านให้คนขับด้วย — ใช้ล็อกอินเข้า driver-client
                  ด้วยตัวเอง (กันเลือกผิดคน/แกล้งกันจากการเลือกจาก dropdown)
                </p>
                {!isAdmin && (
                  <div className="alert alert-warning py-2 small">
                    เฉพาะ admin เท่านั้นที่เพิ่มคนขับได้
                  </div>
                )}
                <form onSubmit={handleSubmit}>
                  <div className="mb-3">
                    <label className="form-label small">ชื่อ-นามสกุล</label>
                    <input
                      className="form-control"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={!isAdmin}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label small">เลขใบขับขี่</label>
                    <input
                      className="form-control"
                      value={licenseNo}
                      onChange={(e) => setLicenseNo(e.target.value)}
                      disabled={!isAdmin}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label small">
                      อีเมล (สำหรับคนขับล็อกอิน)
                    </label>
                    <input
                      className="form-control"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={!isAdmin}
                      required
                    />
                  </div>
                  <div className="mb-3">
                    <label className="form-label small">รหัสผ่านเริ่มต้น</label>
                    <input
                      className="form-control"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={!isAdmin}
                      minLength={6}
                      required
                    />
                  </div>
                  <div className="form-check mb-3">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id="consent"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      disabled={!isAdmin}
                    />
                    <label className="form-check-label small" htmlFor="consent">
                      คนขับยินยอมให้เก็บข้อมูล (จำเป็น)
                    </label>
                  </div>
                  {formError && (
                    <div className="alert alert-danger py-2 small">{formError}</div>
                  )}
                  <button
                    type="submit"
                    className="btn btn-primary w-100"
                    disabled={!isAdmin || submitting}
                  >
                    {submitting ? "กำลังบันทึก..." : "ลงทะเบียน"}
                  </button>
                </form>
              </div>
            </div>
          </div>

          {/* รายชื่อคนขับ */}
          <div className="col-12 col-lg-8">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h2 className="h6 mb-0">รายชื่อคนขับในระบบ ({drivers.length})</h2>
              <button
                className="btn btn-outline-secondary btn-sm"
                onClick={loadDrivers}
                disabled={loading}
              >
                รีเฟรช
              </button>
            </div>

            {loading ? (
              <div className="text-body-secondary">กำลังโหลด...</div>
            ) : loadError ? (
              <div className="alert alert-danger py-2 small">{loadError}</div>
            ) : drivers.length === 0 ? (
              <div className="text-body-secondary small">
                ยังไม่มีคนขับในระบบ — ลงทะเบียนคนแรกทางซ้าย
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle">
                  <thead>
                    <tr>
                      <th>ชื่อ-นามสกุล</th>
                      <th>เลขใบขับขี่</th>
                      <th>อีเมล (login)</th>
                      <th>ใบหน้า</th>
                      <th>ยินยอมเมื่อ</th>
                      {isAdmin && <th></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {drivers.map((d) => (
                      <Fragment key={d.id}>
                        <tr>
                          <td>{d.name}</td>
                          <td>{d.license_no}</td>
                          <td className="small">
                            {d.email ? (
                              <div className="d-flex align-items-center gap-2 flex-wrap">
                                <span>{d.email}</span>
                                <button
                                  className="btn btn-outline-secondary btn-sm"
                                  onClick={() => openResetForm(d.id)}
                                  disabled={!isAdmin}
                                >
                                  รีเซ็ตรหัสผ่าน
                                </button>
                              </div>
                            ) : (
                              <button
                                className="btn btn-outline-warning btn-sm"
                                onClick={() => openAccountForm(d.id)}
                                disabled={!isAdmin}
                              >
                                ตั้งบัญชี login
                              </button>
                            )}
                          </td>
                          <td className="small">
                            {d.has_face_embedding ? (
                              <div className="d-flex align-items-center gap-2 flex-wrap">
                                <span className="badge bg-success-subtle text-success-emphasis">
                                  ลงทะเบียนแล้ว
                                </span>
                                <button
                                  className="btn btn-outline-danger btn-sm"
                                  onClick={() => handleDeleteFace(d.id, d.name)}
                                  disabled={!isAdmin}
                                >
                                  ลบใบหน้า
                                </button>
                              </div>
                            ) : (
                              <button
                                className="btn btn-outline-warning btn-sm"
                                onClick={() => openFaceForm(d.id)}
                                disabled={!isAdmin}
                              >
                                ลงทะเบียนใบหน้า
                              </button>
                            )}
                          </td>
                          <td className="small text-body-secondary">
                            {d.consent_given_at
                              ? new Date(d.consent_given_at).toLocaleString("th-TH")
                              : "-"}
                          </td>
                          {isAdmin && (
                            <td className="text-end">
                              <button
                                className="btn btn-outline-danger btn-sm"
                                onClick={() => handleDelete(d.id, d.name)}
                              >
                                ลบ
                              </button>
                            </td>
                          )}
                        </tr>
                        {faceDriverId === d.id && (
                          <tr>
                            <td colSpan={isAdmin ? 6 : 5} className="bg-body-tertiary">
                              <div className="py-2">
                                <FaceCapture
                                  onCaptured={handleFaceCaptured}
                                  onCancel={() => setFaceDriverId(null)}
                                />
                                {faceSubmitting && (
                                  <div className="small text-body-secondary mt-1">
                                    กำลังบันทึก...
                                  </div>
                                )}
                                {faceError && (
                                  <div className="alert alert-danger py-1 px-2 small mt-2 mb-0">
                                    {faceError}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                        {accountDriverId === d.id && (
                          <tr>
                            <td colSpan={isAdmin ? 6 : 5} className="bg-body-tertiary">
                              <form
                                onSubmit={handleCreateAccount}
                                className="d-flex align-items-end gap-2 flex-wrap py-2"
                              >
                                <div>
                                  <label className="form-label small mb-1">
                                    อีเมลสำหรับ {d.name}
                                  </label>
                                  <input
                                    type="email"
                                    className="form-control form-control-sm"
                                    value={accountEmail}
                                    onChange={(e) => setAccountEmail(e.target.value)}
                                    required
                                    autoFocus
                                  />
                                </div>
                                <div>
                                  <label className="form-label small mb-1">รหัสผ่าน</label>
                                  <input
                                    type="password"
                                    className="form-control form-control-sm"
                                    value={accountPassword}
                                    onChange={(e) => setAccountPassword(e.target.value)}
                                    minLength={6}
                                    required
                                  />
                                </div>
                                <button
                                  type="submit"
                                  className="btn btn-primary btn-sm"
                                  disabled={accountSubmitting}
                                >
                                  {accountSubmitting ? "กำลังบันทึก..." : "บันทึก"}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline-secondary btn-sm"
                                  onClick={() => setAccountDriverId(null)}
                                >
                                  ยกเลิก
                                </button>
                                {accountError && (
                                  <div className="alert alert-danger py-1 px-2 small mb-0 w-100">
                                    {accountError}
                                  </div>
                                )}
                              </form>
                            </td>
                          </tr>
                        )}
                        {resetDriverId === d.id && (
                          <tr>
                            <td colSpan={isAdmin ? 6 : 5} className="bg-body-tertiary">
                              <form
                                onSubmit={handleResetPassword}
                                className="d-flex align-items-end gap-2 flex-wrap py-2"
                              >
                                <div>
                                  <label className="form-label small mb-1">
                                    รหัสผ่านใหม่สำหรับ {d.name}
                                  </label>
                                  <input
                                    type="password"
                                    className="form-control form-control-sm"
                                    value={resetPassword}
                                    onChange={(e) => setResetPassword(e.target.value)}
                                    minLength={6}
                                    required
                                    autoFocus
                                  />
                                </div>
                                <button
                                  type="submit"
                                  className="btn btn-primary btn-sm"
                                  disabled={resetSubmitting}
                                >
                                  {resetSubmitting ? "กำลังบันทึก..." : "ยืนยันรีเซ็ต"}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline-secondary btn-sm"
                                  onClick={() => setResetDriverId(null)}
                                >
                                  ปิด
                                </button>
                                {resetSuccess && (
                                  <div className="alert alert-success py-1 px-2 small mb-0 w-100">
                                    รีเซ็ตรหัสผ่านสำเร็จ — แจ้งรหัสใหม่ให้คนขับด้วยช่องทางอื่น
                                  </div>
                                )}
                                {resetError && (
                                  <div className="alert alert-danger py-1 px-2 small mb-0 w-100">
                                    {resetError}
                                  </div>
                                )}
                              </form>
                            </td>
                          </tr>
                        )}
                      </Fragment>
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
