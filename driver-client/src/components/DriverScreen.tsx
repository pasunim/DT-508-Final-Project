"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ThemeToggle from "@/components/ThemeToggle";
import {
  clearToken,
  createEvent,
  endTrip,
  getSession,
  login,
  startTrip,
  type Session,
} from "@/lib/api";
import {
  classify,
  initState,
  shouldEscalateNoResponse,
  type Severity,
} from "@/lib/drowsiness";
import { useFaceLandmarker, type FaceMetrics } from "@/lib/useFaceLandmarker";
import { playBeepPattern, WARN_PATTERN, CRITICAL_PATTERN, OPERATOR_MESSAGE_PATTERN } from "@/lib/beep";
import { useCalibration } from "@/lib/useCalibration";
import { useDriverMessageSocket, type OperatorMessage } from "@/lib/useDriverMessageSocket";

const SEVERITY_LABEL: Record<Severity, { text: string; cls: string }> = {
  normal: { text: "ปกติ", cls: "bg-success-subtle text-success-emphasis" },
  watch: { text: "เฝ้าระวัง", cls: "bg-info-subtle text-info-emphasis" },
  warn: { text: "เตือน", cls: "bg-warning-subtle text-warning-emphasis" },
  critical: { text: "วิกฤต", cls: "bg-danger text-white" },
};

// เริ่มเป็น "checking" เท่ากันทั้ง server/client กัน hydration mismatch
// แล้วเช็ค token จริงใน effect หลัง mount ค่อยตัดสินว่าไป login หรือ ready
// "calibrating" = เปิดกล้องแล้ว กำลังวัด baseline EAR ก่อนเริ่มตรวจจับจริง
type Phase = "checking" | "login" | "ready" | "calibrating" | "active";

export default function DriverScreen() {
  const videoRef = useRef<HTMLVideoElement>(null);

  const [phase, setPhase] = useState<Phase>("checking");
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [startError, setStartError] = useState("");
  const [starting, setStarting] = useState(false);

  const [tripId, setTripId] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<FaceMetrics>({ ear: 0, mar: 0, faceDetected: false });
  const [severity, setSeverity] = useState<Severity>("normal");
  const [eventLog, setEventLog] = useState<{ severity: Severity; time: string }[]>([]);
  const [operatorMessage, setOperatorMessage] = useState<OperatorMessage | null>(null);

  const drowsyState = useRef(initState());
  const tripIdRef = useRef<string | null>(null);
  const lastSentSeverity = useRef<Severity>("normal");
  const lastSpokenAt = useRef(0);
  const warnStartedAt = useRef<number | null>(null);
  const baselineEarRef = useRef<number | undefined>(undefined);
  const phaseRef = useRef<Phase>("checking");

  const { calibrating, baselineEar, start: startCalibration, addSample } =
    useCalibration();

  // sync tripId/phase เข้า ref ผ่าน effect (ห้ามแตะ ref ระหว่าง render)
  useEffect(() => {
    tripIdRef.current = tripId;
  }, [tripId]);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // เรียกทุกเฟรมจาก mediapipe
  const handleMetrics = useCallback((m: FaceMetrics) => {
    setMetrics(m);

    // ระหว่าง calibrating ให้เก็บค่า EAR เป็น baseline แทนการตรวจจับความง่วงจริง
    if (phaseRef.current === "calibrating") {
      addSample(m.ear, m.faceDetected);
      return;
    }

    if (!m.faceDetected) return;

    let sev = classify(drowsyState.current, m.ear, m.mar, baselineEarRef.current);

    // REQ-3.4: ถ้าค้างอยู่ที่ warn นานเกินไปโดยไม่เคยกลับ normal/watch เลย = ไม่ตอบสนอง → ยกระดับ critical
    const now = performance.now();
    if (sev === "warn") {
      if (warnStartedAt.current === null) warnStartedAt.current = now;
      if (shouldEscalateNoResponse(sev, warnStartedAt.current, now)) {
        sev = "critical";
      }
    } else if (sev === "normal" || sev === "watch") {
      warnStartedAt.current = null;
    }
    setSeverity(sev);

    // เตือนเสียง beep เมื่อ warn ขึ้นไป — critical เตือนถี่กว่า warn (คล้าย smoke detector)
    if (sev === "warn" || sev === "critical") {
      const cooldown = sev === "critical" ? 1500 : 4000;
      if (now - lastSpokenAt.current > cooldown) {
        lastSpokenAt.current = now;
        playBeepPattern(sev === "critical" ? CRITICAL_PATTERN : WARN_PATTERN);
      }
    }

    // ส่ง event เข้า DB เมื่อ severity เปลี่ยนเป็นระดับ warn/critical (ไม่ spam ทุกเฟรม)
    const trip = tripIdRef.current;
    if (
      trip &&
      (sev === "warn" || sev === "critical") &&
      sev !== lastSentSeverity.current
    ) {
      lastSentSeverity.current = sev;
      const time = new Date().toLocaleTimeString("th-TH");
      setEventLog((log) => [{ severity: sev, time }, ...log].slice(0, 10));
      createEvent({
        trip_id: trip,
        severity: sev,
        ear_value: Number(m.ear.toFixed(3)),
        mar_value: Number(m.mar.toFixed(3)),
      }).catch(() => {
        // ถ้าส่งไม่สำเร็จก็ไม่ให้ล้มทั้งแอป (event log ฝั่ง UI ยังแสดง)
      });
    }
    if (sev === "normal" || sev === "watch") {
      lastSentSeverity.current = sev;
    }
  }, [addSample]);

  // รับข้อความจาก operator แบบ real-time (REQ-3.3) — subscribe ตราบใดที่ login อยู่
  // (ไม่ใช่แค่ตอน active) เผื่อ operator ส่งมาตอนคนขับยังไม่ได้เริ่มทริป
  const handleOperatorMessage = useCallback((msg: OperatorMessage) => {
    setOperatorMessage(msg);
    playBeepPattern(OPERATOR_MESSAGE_PATTERN);
  }, []);
  useDriverMessageSocket(!!session, handleOperatorMessage);

  // ปิดข้อความ operator อัตโนมัติหลัง 10 วิ
  useEffect(() => {
    if (!operatorMessage) return;
    const timer = setTimeout(() => setOperatorMessage(null), 10000);
    return () => clearTimeout(timer);
  }, [operatorMessage]);

  const { status: camStatus, error: camError, start: startCam, stop: stopCam } =
    useFaceLandmarker(videoRef, handleMetrics);

  // เช็ค session ครั้งเดียวหลัง mount → ถ้ามี token ของ driver อยู่แล้วข้ามหน้า login
  const checked = useRef(false);
  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    const existing = getSession();
    if (existing && existing.role === "driver") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSession(existing);
      setPhase("ready");
    } else {
      setPhase("login");
    }
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");
    try {
      const data = await login(email, password);
      if (data.role !== "driver") {
        setLoginError(
          "บัญชีนี้ไม่ใช่บัญชีคนขับ — driver-client ใช้ได้เฉพาะบัญชีคนขับที่ admin ลงทะเบียนไว้เท่านั้น",
        );
        return;
      }
      setSession(data);
      setPhase("ready");
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "เข้าสู่ระบบไม่สำเร็จ");
    }
  }

  async function handleStartTrip() {
    setStartError("");
    setStarting(true);
    try {
      // ไม่ส่ง driver_id — backend ระบุคนขับจาก token ของบัญชีที่ login อยู่เสมอ
      // (กันเลือกผิดคน/ปลอมเป็นคนอื่น ตามที่เคยเป็นช่องโหว่ตอนใช้ dropdown)
      const trip = await startTrip();
      setTripId(trip.id);
      drowsyState.current = initState();
      lastSentSeverity.current = "normal";
      warnStartedAt.current = null;
      baselineEarRef.current = undefined;
      setEventLog([]);
      setPhase("calibrating");
      await startCam();
      // วัด baseline EAR ~3 วิ (ลืมตาปกติ) ก่อนเริ่มตรวจจับความง่วงจริง — กัน
      // false-positive ในคนตาเล็ก/ตาตี่ที่ EAR ปกติต่ำกว่าค่าเฉลี่ยอยู่แล้ว
      startCalibration((baseline) => {
        baselineEarRef.current = baseline;
        setPhase("active");
      });
    } catch (err) {
      setStartError(err instanceof Error ? err.message : "เริ่มทริปไม่สำเร็จ");
    } finally {
      setStarting(false);
    }
  }

  async function handleEndTrip() {
    stopCam();
    if (tripId) {
      await endTrip(tripId).catch(() => {});
    }
    setTripId(null);
    setSeverity("normal");
    setMetrics({ ear: 0, mar: 0, faceDetected: false });
    setPhase("ready");
  }

  function handleLogout() {
    clearToken();
    setSession(null);
    setEmail("");
    setPassword("");
    setPhase("login");
  }

  const sevCfg = SEVERITY_LABEL[severity];
  // ห้าม logout ระหว่างขับ/ปรับเทียบ — ต้องกดจบทริปก่อนเสมอ กันตัดการตรวจจับกลางทาง
  const canLogout = phase === "ready" || phase === "login";

  return (
    <div className="min-vh-100 d-flex flex-column">
      <header className="d-flex justify-content-between align-items-center px-3 py-2 border-bottom">
        <div>
          <div className="fw-bold">DriveGuard</div>
          <div className="small text-body-secondary">
            {session ? session.email : "Driver Client"}
          </div>
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap justify-content-end">
          <ThemeToggle />
          {session && canLogout && (
            <button
              className="btn btn-outline-danger btn-sm"
              onClick={handleLogout}
            >
              ออกจากระบบ
            </button>
          )}
        </div>
      </header>

      <main className="flex-grow-1 container py-3" style={{ maxWidth: 720 }}>
        {operatorMessage && (
          <div
            className={`alert d-flex justify-content-between align-items-start gap-2 ${
              operatorMessage.severity === "critical"
                ? "alert-danger"
                : operatorMessage.severity === "warn"
                  ? "alert-warning"
                  : "alert-info"
            }`}
            role="alert"
          >
            <div>
              <div className="fw-bold small">ข้อความจากศูนย์ควบคุม</div>
              <div>{operatorMessage.text}</div>
            </div>
            <button
              type="button"
              className="btn-close"
              aria-label="ปิด"
              onClick={() => setOperatorMessage(null)}
            />
          </div>
        )}

        {phase === "checking" && (
          <div className="text-center text-body-secondary py-5">กำลังตรวจสอบสิทธิ์...</div>
        )}

        {phase === "login" && (
          <form onSubmit={handleLogin} className="card mx-auto" style={{ maxWidth: 380 }}>
            <div className="card-body">
              <h2 className="h6 mb-1">เข้าสู่ระบบคนขับ</h2>
              <p className="text-body-secondary small mb-3">
                เข้าสู่ระบบด้วยบัญชีคนขับของคุณเอง (อีเมล/รหัสผ่านที่ admin ตั้งให้ตอนลงทะเบียน)
              </p>
              <label className="form-label small">อีเมล</label>
              <input
                className="form-control mb-2"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="อีเมล"
                required
                autoFocus
              />
              <label className="form-label small">รหัสผ่าน</label>
              <input
                className="form-control mb-2"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="รหัสผ่าน"
                required
              />
              {loginError && <div className="alert alert-danger py-2 small">{loginError}</div>}
              <button className="btn btn-primary w-100" type="submit">
                เข้าสู่ระบบ
              </button>
            </div>
          </form>
        )}

        {phase === "ready" && (
          <div className="card mx-auto" style={{ maxWidth: 480 }}>
            <div className="card-body">
              <h2 className="h6 mb-1">พร้อมเริ่มทริป</h2>
              <p className="text-body-secondary small mb-3">
                ยืนยันตัวตนแล้วในฐานะ <strong>{session?.email}</strong> — กดเริ่มทริปเพื่อเปิดกล้องตรวจจับความง่วง
              </p>
              <button
                className="btn btn-primary w-100"
                onClick={handleStartTrip}
                disabled={starting}
              >
                {starting ? "กำลังเริ่มทริป..." : "เริ่มทริป + เปิดกล้อง"}
              </button>
              {startError && (
                <div className="alert alert-danger py-2 small mt-2">{startError}</div>
              )}
            </div>
          </div>
        )}

        {(phase === "calibrating" || phase === "active") && (
          <>
            {phase === "calibrating" ? (
              <div className="d-flex align-items-center justify-content-between mb-3 p-2 rounded bg-info-subtle text-info-emphasis flex-wrap gap-1">
                <span className="fw-bold fs-5">กำลังปรับเทียบ</span>
                <span className="small">โปรดลืมตาปกติ มองกล้องตรงๆ ~3 วินาที</span>
              </div>
            ) : (
              <div className={`d-flex align-items-center justify-content-between mb-3 p-2 rounded ${sevCfg.cls} ${severity === "critical" ? "pulse-critical" : ""} flex-wrap gap-1`}>
                <span className="fw-bold fs-5">{sevCfg.text}</span>
                <span className="small">
                  {metrics.faceDetected ? "ตรวจพบใบหน้า" : "ไม่พบใบหน้าในกล้อง"}
                </span>
              </div>
            )}

            <div className="camera-frame mb-3">
              <video ref={videoRef} playsInline muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              {camStatus === "loading" && (
                <div className="camera-frame__placeholder position-absolute top-50 start-50 translate-middle">
                  กำลังโหลดโมเดล + เปิดกล้อง...
                </div>
              )}
              {phase === "calibrating" && calibrating && camStatus === "ready" && (
                <div className="position-absolute bottom-0 start-0 end-0 p-2 text-center bg-dark bg-opacity-75 text-white small">
                  วัดค่าพื้นฐานดวงตาของคุณ...
                </div>
              )}
            </div>

            {camError && <div className="alert alert-danger py-2 small">{camError}</div>}

            {phase === "active" && (
              <>
                <div className="d-flex gap-2 mb-3 flex-wrap">
                  <span className="metric-chip">EAR: {metrics.ear.toFixed(3)}</span>
                  <span className="metric-chip">MAR: {metrics.mar.toFixed(3)}</span>
                  <span className="metric-chip d-none d-sm-inline-block">สถานะ: {camStatus}</span>
                  {baselineEar !== null && (
                    <span className="metric-chip">EAR พื้นฐาน: {baselineEar.toFixed(3)}</span>
                  )}
                </div>

                <button className="btn btn-danger btn-lg w-100 mb-4" onClick={handleEndTrip}>
                  จบทริป
                </button>

                <section>
                  <h2 className="h6 text-body-secondary">เหตุการณ์ที่ส่งเข้าระบบ (ทริปนี้)</h2>
                  {eventLog.length === 0 ? (
                    <div className="text-body-secondary small">
                      ยังไม่มีเหตุการณ์ — ลองหลับตานาน ~3 วิ เพื่อทดสอบ
                    </div>
                  ) : (
                    <ul className="list-group list-group-flush">
                      {eventLog.map((e, i) => (
                        <li
                          key={i}
                          className="list-group-item bg-transparent d-flex justify-content-between"
                        >
                          <span>{e.time}</span>
                          <span className={`badge ${SEVERITY_LABEL[e.severity].cls}`}>
                            {SEVERITY_LABEL[e.severity].text}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
