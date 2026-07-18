export type Severity = "normal" | "watch" | "warn" | "critical";

export type SeverityConfig = {
  label: string;
  cardClass: string;
  badgeClass: string;
};

export const SEVERITY_CONFIG: Record<Severity, SeverityConfig> = {
  normal: {
    label: "ปกติ",
    cardClass: "border-success-subtle",
    badgeClass: "bg-success-subtle text-success-emphasis",
  },
  watch: {
    label: "เฝ้าระวัง",
    cardClass: "border-info-subtle",
    badgeClass: "bg-info-subtle text-info-emphasis",
  },
  warn: {
    label: "เตือน",
    cardClass: "border-warning",
    badgeClass: "bg-warning-subtle text-warning-emphasis",
  },
  critical: {
    label: "วิกฤต",
    cardClass: "border-danger",
    badgeClass: "bg-danger text-white",
  },
};

export type MockDriverStatus = {
  id: string;
  name: string;
  licenseNo: string;
  tripStartedAt: string;
  severity: Severity;
  lastEvent: string;
  eventCount: number;
};

export const MOCK_ACTIVE_DRIVERS: MockDriverStatus[] = [
  {
    id: "d1",
    name: "สมชาย ใจดี",
    licenseNo: "12-3456789012",
    tripStartedAt: "08:02",
    severity: "normal",
    lastEvent: "-",
    eventCount: 0,
  },
  {
    id: "d2",
    name: "วิภา สายใจ",
    licenseNo: "22-1122334455",
    tripStartedAt: "07:45",
    severity: "watch",
    lastEvent: "หาว — 09:33:05",
    eventCount: 3,
  },
  {
    id: "d3",
    name: "ประเสริฐ มั่นคง",
    licenseNo: "33-9988776655",
    tripStartedAt: "06:58",
    severity: "warn",
    lastEvent: "หลับตานาน — 09:41:12",
    eventCount: 7,
  },
  {
    id: "d4",
    name: "อรุณี พงษ์ไพร",
    licenseNo: "44-5566778899",
    tripStartedAt: "08:15",
    severity: "critical",
    lastEvent: "หลับตานาน + สัปหงก — 09:44:50",
    eventCount: 11,
  },
  {
    id: "d5",
    name: "ธนกร ศรีสุข",
    licenseNo: "55-1231231234",
    tripStartedAt: "08:20",
    severity: "normal",
    lastEvent: "-",
    eventCount: 0,
  },
];

export type MockEventLogRow = {
  id: string;
  time: string;
  type: string;
  severity: Severity;
  ear: number;
  mar: number;
};

export const MOCK_EVENT_LOG: Record<string, MockEventLogRow[]> = {
  d2: [
    { id: "e1", time: "09:33:05", type: "หาว", severity: "watch", ear: 0.29, mar: 0.58 },
    { id: "e2", time: "09:10:22", type: "หาว", severity: "watch", ear: 0.3, mar: 0.55 },
    { id: "e3", time: "08:50:11", type: "สัปหงก", severity: "watch", ear: 0.27, mar: 0.2 },
  ],
  d3: [
    { id: "e1", time: "09:41:12", type: "หลับตานาน", severity: "warn", ear: 0.12, mar: 0.19 },
    { id: "e2", time: "09:20:40", type: "หลับตานาน", severity: "warn", ear: 0.14, mar: 0.18 },
  ],
  d4: [
    {
      id: "e1",
      time: "09:44:50",
      type: "หลับตานาน + สัปหงก",
      severity: "critical",
      ear: 0.08,
      mar: 0.21,
    },
    { id: "e2", time: "09:39:03", type: "หลับตานาน", severity: "warn", ear: 0.13, mar: 0.2 },
  ],
};
