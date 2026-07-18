// Inline script รันก่อน React hydrate เพื่อ set data-bs-theme ทันที กันการเห็น
// ธีมผิด (flash) ก่อนหน้าโหลดเสร็จ — อ่านจาก localStorage/matchMedia โดยตรง
const THEME_INIT_SCRIPT = `
(function () {
  try {
    var stored = localStorage.getItem("driveguard_theme");
    var theme = stored || "system";
    var resolved = theme === "system"
      ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      : theme;
    document.documentElement.setAttribute("data-bs-theme", resolved);
  } catch (e) {}
})();
`;

export default function ThemeInitScript() {
  return <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />;
}
