const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

// ---- session (token + ข้อมูล login เก็บใน localStorage) ----
const TOKEN_KEY = "driveguard_driver_token";
const SESSION_KEY = "driveguard_driver_session";

export type Session = {
  email: string;
  role: string;
  driver_id: string | null;
};

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getSession(): Session | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(SESSION_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(SESSION_KEY);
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

async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getToken();
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${API_URL}${path}`, { ...init, headers });
}

// ---- auth ----
export async function login(email: string, password: string): Promise<Session> {
  const res = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(await parseError(res, "เข้าสู่ระบบไม่สำเร็จ"));
  const data = await res.json();
  localStorage.setItem(TOKEN_KEY, data.access_token);
  const session: Session = {
    email: data.email,
    role: data.role,
    driver_id: data.driver_id ?? null,
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

// ---- trips ----
export type Trip = {
  id: string;
  driver_id: string;
  started_at: string;
  ended_at: string | null;
};

export async function startTrip(): Promise<Trip> {
  // ไม่ส่ง driver_id — backend ระบุคนขับจาก token ของบัญชีที่ login อยู่เสมอ
  const res = await authFetch("/api/trips/start", {
    method: "POST",
    body: JSON.stringify({}),
  });
  if (!res.ok) throw new Error(await parseError(res, "เริ่มทริปไม่สำเร็จ"));
  return res.json();
}

export async function endTrip(tripId: string): Promise<Trip> {
  const res = await authFetch(`/api/trips/${tripId}/end`, { method: "POST" });
  if (!res.ok) throw new Error(await parseError(res, "จบทริปไม่สำเร็จ"));
  return res.json();
}

// ---- events ----
export async function createEvent(input: {
  trip_id: string;
  severity: string;
  ear_value?: number;
  mar_value?: number;
  head_pose_value?: number;
}): Promise<void> {
  const res = await authFetch("/api/events", {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error(await parseError(res, "บันทึกเหตุการณ์ไม่สำเร็จ"));
}
