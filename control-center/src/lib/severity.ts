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
