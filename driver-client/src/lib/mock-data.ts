export type Severity = "normal" | "watch" | "warn" | "critical";

export type SeverityConfig = {
  label: string;
  badgeClass: string;
  message: string;
};

export const SEVERITY_CONFIG: Record<Severity, SeverityConfig> = {
  normal: {
    label: "ปกติ",
    badgeClass: "bg-success-subtle text-success-emphasis",
    message: "ตรวจไม่พบสัญญาณความง่วง",
  },
  watch: {
    label: "เฝ้าระวัง",
    badgeClass: "bg-info-subtle text-info-emphasis",
    message: "พบสัญญาณเล็กน้อย กำลังเฝ้าระวัง",
  },
  warn: {
    label: "เตือน",
    badgeClass: "bg-warning-subtle text-warning-emphasis",
    message: "โปรดตรวจสอบตัวเอง — พบสัญญาณความง่วง",
  },
  critical: {
    label: "วิกฤต",
    badgeClass: "bg-danger text-white",
    message: "หยุดพักทันที! ระบบตรวจพบอาการง่วงระดับวิกฤต",
  },
};

export type MockDriver = {
  name: string;
  licenseNo: string;
};

export const MOCK_DRIVER: MockDriver = {
  name: "สมชาย ใจดี",
  licenseNo: "12-3456789012",
};

export type MockEvent = {
  id: string;
  time: string;
  type: string;
  severity: Severity;
};

export const MOCK_RECENT_EVENTS: MockEvent[] = [
  { id: "e1", time: "09:41:12", type: "หลับตานาน", severity: "warn" },
  { id: "e2", time: "09:33:05", type: "หาว", severity: "watch" },
  { id: "e3", time: "09:20:47", type: "สัปหงก", severity: "watch" },
];
