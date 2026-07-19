const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type LoginResponse = {
  access_token: string;
  token_type: string;
  role: string;
  email: string;
};

export async function login(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    let message = "เข้าสู่ระบบไม่สำเร็จ";
    try {
      const data = await res.json();
      if (typeof data.detail === "string") message = data.detail;
    } catch {
      // ignore JSON parse error, ใช้ข้อความ default
    }
    throw new Error(message);
  }
  return res.json();
}

const TOKEN_KEY = "driveguard_token";
const USER_KEY = "driveguard_user";

export function saveSession(data: LoginResponse): void {
  localStorage.setItem(TOKEN_KEY, data.access_token);
  localStorage.setItem(USER_KEY, JSON.stringify({ email: data.email, role: data.role }));
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser(): { email: string; role: string } | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

// ---- helper: fetch พร้อมแนบ JWT token อัตโนมัติ ----
async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getToken();
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${API_URL}${path}`, { ...init, headers });
}

async function parseError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data.detail === "string") return data.detail;
  } catch {
    // ignore
  }
  return fallback;
}

// ---- Drivers ----
export type Driver = {
  id: string;
  name: string;
  license_no: string;
  consent_given_at: string | null;
  email: string | null;
  has_face_embedding: boolean;
};

export async function fetchDrivers(): Promise<Driver[]> {
  const res = await authFetch("/api/drivers");
  if (!res.ok) throw new Error(await parseError(res, "ดึงรายชื่อคนขับไม่สำเร็จ"));
  return res.json();
}

export async function createDriver(input: {
  name: string;
  license_no: string;
  consent: boolean;
  email: string;
  password: string;
}): Promise<Driver> {
  const res = await authFetch("/api/drivers", {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res, "เพิ่มคนขับไม่สำเร็จ"));
  return res.json();
}

export async function deleteDriver(id: string): Promise<void> {
  const res = await authFetch(`/api/drivers/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(await parseError(res, "ลบคนขับไม่สำเร็จ"));
}

export async function createDriverAccount(
  driverId: string,
  input: { email: string; password: string },
): Promise<Driver> {
  const res = await authFetch(`/api/drivers/${driverId}/account`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res, "ตั้งบัญชี login ไม่สำเร็จ"));
  return res.json();
}

export async function resetDriverPassword(
  driverId: string,
  newPassword: string,
): Promise<Driver> {
  const res = await authFetch(`/api/drivers/${driverId}/reset-password`, {
    method: "POST",
    body: JSON.stringify({ new_password: newPassword }),
  });
  if (!res.ok) throw new Error(await parseError(res, "รีเซ็ตรหัสผ่านไม่สำเร็จ"));
  return res.json();
}

// ---- Rule Models (REQ-6.1-6.3) ----
export type RuleModelInfo = {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
};

export async function fetchRuleModels(): Promise<RuleModelInfo[]> {
  const res = await authFetch("/api/rule-models");
  if (!res.ok) throw new Error(await parseError(res, "ดึงรายชื่อโมเดลไม่สำเร็จ"));
  return res.json();
}

export async function uploadRuleModel(
  name: string,
  modelJsonFile: File,
  weightsFile: File,
): Promise<RuleModelInfo> {
  const form = new FormData();
  form.append("name", name);
  form.append("model_json", modelJsonFile);
  form.append("weights", weightsFile);
  const token = getToken();
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${API_URL}/api/rule-models`, {
    method: "POST",
    headers,
    body: form,
  });
  if (!res.ok) throw new Error(await parseError(res, "อัปโหลดโมเดลไม่สำเร็จ"));
  return res.json();
}

export async function activateRuleModel(id: string): Promise<RuleModelInfo> {
  const res = await authFetch(`/api/rule-models/${id}/activate`, { method: "POST" });
  if (!res.ok) throw new Error(await parseError(res, "เปิดใช้งานโมเดลไม่สำเร็จ"));
  return res.json();
}

export async function deactivateRuleModel(id: string): Promise<RuleModelInfo> {
  const res = await authFetch(`/api/rule-models/${id}/deactivate`, { method: "POST" });
  if (!res.ok) throw new Error(await parseError(res, "ปิดใช้งานโมเดลไม่สำเร็จ"));
  return res.json();
}

export async function deleteRuleModel(id: string): Promise<void> {
  const res = await authFetch(`/api/rule-models/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(await parseError(res, "ลบโมเดลไม่สำเร็จ"));
}

// ---- Reports (REQ-5.2/5.4) ----
export type DriverSummary = {
  driver_id: string;
  driver_name: string;
  trip_count: number;
  event_count: number;
  watch_count: number;
  warn_count: number;
  critical_count: number;
};

export async function fetchDriverSummary(range?: {
  date_from?: string;
  date_to?: string;
}): Promise<DriverSummary[]> {
  const qs = new URLSearchParams();
  if (range?.date_from) qs.set("date_from", range.date_from);
  if (range?.date_to) qs.set("date_to", range.date_to);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  const res = await authFetch(`/api/reports/drivers/summary${query}`);
  if (!res.ok) throw new Error(await parseError(res, "ดึงรายงานสรุปไม่สำเร็จ"));
  return res.json();
}

export type DailyDriverStat = {
  date: string;
  trip_count: number;
  event_count: number;
  watch_count: number;
  warn_count: number;
  critical_count: number;
};

export type DriverHistory = {
  driver_id: string;
  driver_name: string;
  days: DailyDriverStat[];
};

export async function fetchDriverHistory(
  driverId: string,
  days = 14,
): Promise<DriverHistory> {
  const res = await authFetch(`/api/reports/drivers/${driverId}/history?days=${days}`);
  if (!res.ok) throw new Error(await parseError(res, "ดึงประวัติรายวันไม่สำเร็จ"));
  return res.json();
}

async function downloadFile(path: string, filename: string): Promise<void> {
  const res = await authFetch(path);
  if (!res.ok) throw new Error(await parseError(res, "ดาวน์โหลดไฟล์ไม่สำเร็จ"));
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadEventsCsv(): Promise<void> {
  return downloadFile("/api/reports/events.csv", "driveguard-events.csv");
}

export function downloadDriverSummaryPdf(range?: {
  date_from?: string;
  date_to?: string;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (range?.date_from) qs.set("date_from", range.date_from);
  if (range?.date_to) qs.set("date_to", range.date_to);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  return downloadFile(
    `/api/reports/drivers/summary.pdf${query}`,
    "driveguard-driver-summary.pdf",
  );
}

// ---- Face Recognition (REQ-1.1/1.3/1.5) ----
export async function enrollFace(driverId: string, embedding: number[]): Promise<void> {
  const res = await authFetch(`/api/drivers/${driverId}/face`, {
    method: "POST",
    body: JSON.stringify({ embedding }),
  });
  if (!res.ok) throw new Error(await parseError(res, "ลงทะเบียนใบหน้าไม่สำเร็จ"));
}

export async function deleteFaceEmbedding(driverId: string): Promise<void> {
  const res = await authFetch(`/api/drivers/${driverId}/face`, { method: "DELETE" });
  if (!res.ok) throw new Error(await parseError(res, "ลบข้อมูลใบหน้าไม่สำเร็จ"));
}

export async function sendMessageToDriver(
  driverId: string,
  input: { text: string; severity: "info" | "warn" | "critical" },
): Promise<{ delivered: boolean }> {
  const res = await authFetch(`/api/drivers/${driverId}/message`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res, "ส่งข้อความไม่สำเร็จ"));
  return res.json();
}

// ---- Events ----
export type DriverEvent = {
  id: string;
  trip_id: string;
  severity: string;
  ear_value: number | null;
  mar_value: number | null;
  head_pose_value: number | null;
  created_at: string;
};

export async function fetchEvents(params: {
  driver_id?: string;
  severity?: string;
} = {}): Promise<DriverEvent[]> {
  const qs = new URLSearchParams();
  if (params.driver_id) qs.set("driver_id", params.driver_id);
  if (params.severity) qs.set("severity", params.severity);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  const res = await authFetch(`/api/events${query}`);
  if (!res.ok) throw new Error(await parseError(res, "ดึงเหตุการณ์ไม่สำเร็จ"));
  return res.json();
}
