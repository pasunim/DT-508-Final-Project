"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import ThemeToggle from "@/components/ThemeToggle";
import {
  clearToken,
  endTrip,
  fetchHasFaceEmbedding,
  getSession,
  login,
  startTrip,
  type Session,
} from "@/lib/api";
import { enqueueEvent, flush as flushEventQueue } from "@/lib/eventQueue";
import FaceVerifyScreen from "@/components/FaceVerifyScreen";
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
import { useRuleModel } from "@/lib/useRuleModel";

const SEVERITY_LABEL: Record<Severity, { text: string; cls: string }> = {
  normal: { text: "ปกติ", cls: "status-normal" },
  watch: { text: "เฝ้าระวัง", cls: "status-watch" },
  warn: { text: "เตือน", cls: "status-warn" },
  critical: { text: "วิกฤต", cls: "status-critical" },
};

// เริ่มเป็น "checking" เท่ากันทั้ง server/client กัน hydration mismatch
// แล้วเช็ค token จริงใน effect หลัง mount ค่อยตัดสินว่าไป login หรือ ready
// "calibrating" = เปิดกล้องแล้ว กำลังวัด baseline EAR ก่อนเริ่มตรวจจับจริง
// "face-verify" = ยืนยันตัวตนด้วยใบหน้าคู่กับ login (REQ-1.3) — ทำเฉพาะคนขับที่มี
// face embedding ลงทะเบียนไว้แล้วเท่านั้น (คนขับเก่าที่ยังไม่มี ข้ามขั้นนี้ไปเลย)
type Phase = "checking" | "login" | "ready" | "face-verify" | "calibrating" | "active";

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
  const [metrics, setMetrics] = useState<FaceMetrics>({ ear: 0, mar: 0, pitch: 0, faceDetected: false });
  const [severity, setSeverity] = useState<Severity>("normal");
  const [eventLog, setEventLog] = useState<{ severity: Severity; time: string }[]>([]);
  const [operatorMessage, setOperatorMessage] = useState<OperatorMessage | null>(null);
  const [livenessError, setLivenessError] = useState("");

  const drowsyState = useRef(initState());
  const tripIdRef = useRef<string | null>(null);
  const lastSentSeverity = useRef<Severity>("normal");
  const lastSpokenAt = useRef(0);
  const warnStartedAt = useRef<number | null>(null);
  const baselineEarRef = useRef<number | undefined>(undefined);
  const baselinePitchRef = useRef<number | undefined>(undefined);
  const phaseRef = useRef<Phase>("checking");

  const { calibrating, baselineEar, start: startCalibration, addSample } =
    useCalibration();
  // rule model เสริมจาก Teachable Machine (REQ-2.5) — ถ้า admin ไม่ได้เปิดใช้งานโมเดล
  // ไว้เลย status จะเป็น "none"/"error" และไม่มีผลต่อการตรวจจับ (fallback เหลือ EAR/MAR)
  const { status: ruleModelStatus, predict: predictRuleModel } = useRuleModel(!!session);
  const ruleModelFlagRef = useRef(false);
  const ruleModelBusyRef = useRef(false);
  const lastRuleModelCheckRef = useRef(0);
  // handleMetrics เป็น useCallback([addSample]) ที่ถูกสร้างครั้งเดียว จึง capture ค่า
  // ruleModelStatus/predict จาก render แรก (ตอน session=null → status="none") ค้างไว้ตลอด
  // ต้องอ่านผ่าน ref ที่อัปเดตทุก render ไม่งั้น rule-model escalation จะไม่ทำงานเลย
  const ruleModelStatusRef = useRef(ruleModelStatus);
  const predictRuleModelRef = useRef(predictRuleModel);
  useEffect(() => {
    ruleModelStatusRef.current = ruleModelStatus;
    predictRuleModelRef.current = predictRuleModel;
  }, [ruleModelStatus, predictRuleModel]);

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

    // ระหว่าง calibrating ให้เก็บค่า EAR/pitch เป็น baseline แทนการตรวจจับความง่วงจริง
    if (phaseRef.current === "calibrating") {
      addSample(m.ear, m.faceDetected, m.pitch);
      return;
    }

    if (!m.faceDetected) return;

    let sev = classify(
      drowsyState.current,
      m.ear,
      m.mar,
      baselineEarRef.current,
      m.pitch,
      baselinePitchRef.current,
    );

    // REQ-2.5/2.6: รัน rule model เสริม (ถ้า admin เปิดใช้งานอยู่) แบบ throttle ~2 ครั้ง/วิ
    // เพราะ inference เป็น async ไม่บล็อก loop หลักทุกเฟรมได้ — ผลลัพธ์ใช้ "ยกระดับ" severity
    // ขึ้นหนึ่งขั้นเมื่อมีสัญญาณพร้อมกันเท่านั้น ไม่ใช้แทนที่ EAR/MAR (สอดคล้อง negative case
    // ของ REQ-2.6 ที่ต้องการให้สัญญาณรวมกันแล้ว severity สูงขึ้น ไม่ใช่เปลี่ยนไปคนละทาง)
    const now = performance.now();
    if (
      ruleModelStatusRef.current === "ready" &&
      !ruleModelBusyRef.current &&
      now - lastRuleModelCheckRef.current > 500
    ) {
      lastRuleModelCheckRef.current = now;
      ruleModelBusyRef.current = true;
      predictRuleModelRef.current(m.ear, m.mar)
        .then((score) => {
          ruleModelFlagRef.current = score !== null && score > 0.5;
        })
        .finally(() => {
          ruleModelBusyRef.current = false;
        });
    }
    if (ruleModelFlagRef.current) {
      const ESCALATE: Record<Severity, Severity> = {
        normal: "watch",
        watch: "warn",
        warn: "critical",
        critical: "critical",
      };
      sev = ESCALATE[sev];
    }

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
      // ส่งผ่านคิว (REQ-3.2): ถ้าเน็ตหลุด event จะถูกเก็บไว้ retry ไม่หายเงียบ
      void enqueueEvent({
        trip_id: trip,
        severity: sev,
        ear_value: Number(m.ear.toFixed(3)),
        mar_value: Number(m.mar.toFixed(3)),
        head_pose_value: Number(m.pitch.toFixed(3)),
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
      // ถ้ารอบก่อนมี event ค้างในคิว (ปิดแท็บตอนเน็ตหลุด) ส่งซ้ำทันทีที่กลับมา (REQ-3.2)
      void flushEventQueue();
    } else {
      setPhase("login");
    }
  }, []);

  // เมื่อ browser กลับมา online ให้ flush คิว event ที่ค้างทันที (REQ-3.2)
  useEffect(() => {
    const onOnline = () => void flushEventQueue();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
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

  async function handleRequestStartTrip() {
    setStartError("");
    // เช็คว่าคนขับคนนี้มี face embedding ลงทะเบียนไว้หรือยัง — ถ้ามีต้องยืนยันใบหน้า
    // ก่อนเริ่มทริปเสมอ (REQ-1.3, 2FA คู่กับ login) คนขับเก่าที่ยังไม่มี ข้ามขั้นนี้ไปเลย
    if (session?.driver_id) {
      setStarting(true);
      let hasFace: boolean;
      try {
        hasFace = await fetchHasFaceEmbedding(session.driver_id);
      } catch {
        // สำคัญด้านความปลอดภัย: ถ้าเช็คสถานะใบหน้าไม่สำเร็จ (เน็ตหลุด/เซิร์ฟเวอร์ล่ม)
        // ห้าม fallback เป็น "ไม่มีใบหน้า" แล้วข้าม 2FA — ให้บล็อกและแจ้งให้ลองใหม่แทน
        setStarting(false);
        setStartError("ตรวจสอบสถานะการยืนยันใบหน้าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
        return;
      }
      setStarting(false);
      if (hasFace) {
        setPhase("face-verify");
        return;
      }
    }
    await handleStartTrip();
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
      baselinePitchRef.current = undefined;
      setLivenessError("");
      setEventLog([]);
      setPhase("calibrating");
      await startCam();
      // วัด baseline EAR/pitch ~3 วิ (ลืมตาปกติ มองตรง) ก่อนเริ่มตรวจจับความง่วงจริง — กัน
      // false-positive ในคนตาเล็ก/ตาตี่ที่ EAR ปกติต่ำกว่าค่าเฉลี่ยอยู่แล้ว
      // พร้อมตรวจ liveness (REQ-2.7): ต้องกระพริบตาจริงในช่วงนี้ กันเอารูปถ่ายมาหลอกกล้อง
      startCalibration((result) => {
        if (!result.livenessPassed) {
          // ไม่พบการกระพริบตาเลย = อาจเป็นรูปนิ่ง/วิดีโอค้าง → ปฏิเสธ ไม่เริ่มทริปจริง
          stopCam();
          endTrip(trip.id).catch(() => {});
          setTripId(null);
          setLivenessError(
            "ตรวจไม่พบการกระพริบตา — เพื่อความปลอดภัยต้องเป็นคนจริงหน้ากล้อง (ห้ามใช้รูปถ่าย) กรุณาเริ่มทริปใหม่และกระพริบตาตามปกติ",
          );
          setPhase("ready");
          return;
        }
        baselineEarRef.current = result.baselineEar;
        baselinePitchRef.current = result.baselinePitch;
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
    setMetrics({ ear: 0, mar: 0, pitch: 0, faceDetected: false });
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
  const canLogout = phase === "ready" || phase === "login" || phase === "face-verify";
  // แสดงชื่อจริงถ้ามี (คนขับใหม่จะมีชื่อ) ถ้าไม่มีค่อย fallback เป็นอีเมล
  const displayName = session?.driver_name || session?.email || "";

  // หน้า login / กำลังตรวจสอบสิทธิ์ — แสดงเป็นหน้า standalone จัดกลางจอ (ดีไซน์เดียวกับ
  // control-center) ไม่มี app header เพื่อให้โฟกัสที่การเข้าสู่ระบบ
  if (phase === "checking" || phase === "login") {
    return (
      <div className="min-vh-100 d-flex flex-column align-items-center justify-content-center px-3 position-relative">
        <div className="position-absolute top-0 end-0 p-3">
          <ThemeToggle />
        </div>
        {phase === "checking" ? (
          <div className="text-body-secondary">กำลังตรวจสอบสิทธิ์...</div>
        ) : (
          <form onSubmit={handleLogin} className="card w-100" style={{ maxWidth: 380 }}>
            <div className="card-body p-4">
              <div className="d-flex align-items-center gap-2 mb-1">
                <Image src="/assets/images/icon.png" alt="DriveGuard" width={40} height={40} priority />
                <h1 className="h4 mb-0">DriveGuard</h1>
              </div>
              <p className="text-body-secondary small mb-4">Driver — เข้าสู่ระบบ</p>

              <div className="mb-3">
                <label className="form-label small">อีเมล</label>
                <input
                  className="form-control"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div className="mb-3">
                <label className="form-label small">รหัสผ่าน</label>
                <input
                  className="form-control"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              {loginError && <div className="alert alert-danger py-2 small">{loginError}</div>}

              <button className="btn btn-primary w-100" type="submit">
                เข้าสู่ระบบ
              </button>

              <div className="mt-3 small text-body-secondary">
                เข้าสู่ระบบด้วยบัญชีคนขับของคุณเอง (อีเมล/รหัสผ่านที่ admin ตั้งให้ตอนลงทะเบียน)
              </div>
            </div>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="min-vh-100 d-flex flex-column">
      <header className="d-flex justify-content-between align-items-center px-3 py-2 border-bottom">
        <div className="d-flex align-items-center gap-2">
          <Image src="/assets/images/icon.png" alt="DriveGuard" width={32} height={32} priority />
          <div>
            <div className="fw-bold">DriveGuard</div>
            <div className="small text-body-secondary">
              {session ? displayName : "Driver Client"}
            </div>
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

        {phase === "ready" && (
          <div className="card mx-auto" style={{ maxWidth: 480 }}>
            <div className="card-body">
              <div className="alert alert-info py-2 small mb-3">
                สวัสดีคุณ <strong>{displayName}</strong> 🙏 ขอให้เป็นวันที่ดีและเดินทางปลอดภัยนะครับ
                <br />
                หากรู้สึกเหนื่อยล้าหรือง่วงมาก ควรแจ้งศูนย์ควบคุมและพักก่อนเริ่มทริป
                อย่าฝืนขับต่อ
              </div>
              <h2 className="h6 mb-1">พร้อมเริ่มทริป</h2>
              <p className="text-body-secondary small mb-3">
                ยืนยันตัวตนแล้วในฐานะ <strong>{displayName}</strong> — กดเริ่มทริปเพื่อเปิดกล้องตรวจจับความง่วง
              </p>
              <button
                className="btn btn-primary w-100"
                onClick={handleRequestStartTrip}
                disabled={starting}
              >
                {starting ? "กำลังเริ่มทริป..." : "เริ่มทริป + เปิดกล้อง"}
              </button>
              {startError && (
                <div className="alert alert-danger py-2 small mt-2">{startError}</div>
              )}
              {livenessError && (
                <div className="alert alert-warning py-2 small mt-2">{livenessError}</div>
              )}
            </div>
          </div>
        )}

        {phase === "face-verify" && session?.driver_id && (
          <FaceVerifyScreen
            driverId={session.driver_id}
            onVerified={() => void handleStartTrip()}
            onCancel={() => setPhase("ready")}
          />
        )}

        {(phase === "calibrating" || phase === "active") && (
          <>
            {phase === "calibrating" ? (
              <div className="status-badge status-watch d-flex align-items-center justify-content-between mb-3 flex-wrap gap-1">
                <span className="fw-bold">กำลังปรับเทียบ</span>
                <span className="small">โปรดลืมตาปกติ มองกล้องตรงๆ และกระพริบตา ~3 วินาที</span>
              </div>
            ) : (
              <div className={`status-badge ${sevCfg.cls} ${severity === "critical" ? "pulse-critical" : ""} d-flex align-items-center justify-content-between mb-3 flex-wrap gap-1`}>
                <span className="fw-bold">{sevCfg.text}</span>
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

            {/* กล้องพัง/ถูกปฏิเสธสิทธิ์ระหว่าง calibrating จะทำให้ค้างหน้านี้ถาวร (ปุ่มจบทริป
                โผล่เฉพาะ phase active) — ให้ปุ่มยกเลิกเพื่อจบทริปที่สร้างไว้แล้วและกลับหน้าพร้อม */}
            {camStatus === "error" && (
              <button className="btn btn-outline-secondary w-100 mb-3" onClick={handleEndTrip}>
                ยกเลิกและกลับหน้าเริ่มทริป
              </button>
            )}

            {phase === "active" && (
              <>
                <div className="d-flex gap-2 mb-3 flex-wrap">
                  <span className="metric-chip">EAR: {metrics.ear.toFixed(3)}</span>
                  <span className="metric-chip">MAR: {metrics.mar.toFixed(3)}</span>
                  <span className="metric-chip">ก้มหน้า: {metrics.pitch.toFixed(3)}</span>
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
