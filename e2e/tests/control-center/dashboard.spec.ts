import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "admin@driveguard.app";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "admin123";

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
  await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
  await expect(page).toHaveURL("/");
});

test("dashboard lists the seeded E2E driver as a card", async ({ page }) => {
  await expect(page.locator(".driver-card").first()).toBeVisible();
  await expect(page.getByText("E2E ทดสอบ คนขับ")).toBeVisible();
});

test("drivers management page shows the driver in a table", async ({ page }) => {
  await page.getByRole("link", { name: "จัดการคนขับ" }).click();
  await expect(page).toHaveURL(/\/drivers/);
  await expect(page.locator("table")).toBeVisible();
  await expect(page.getByRole("cell", { name: "E2E ทดสอบ คนขับ" })).toBeVisible();
});

test("reports page loads summary data and exports CSV", async ({ page }) => {
  await page.getByRole("link", { name: "รายงาน" }).click();
  await expect(page).toHaveURL(/\/reports/);
  await expect(page.locator("table")).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /ส่งออกเหตุการณ์ทั้งหมด/ }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("driveguard-events.csv");
});

test("reports page exports the driver-summary PDF", async ({ page }) => {
  await page.getByRole("link", { name: "รายงาน" }).click();
  await expect(page).toHaveURL(/\/reports/);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /ส่งออกรายงานสรุป/ }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("driveguard-driver-summary.pdf");
});

test("clicking a driver card navigates to its detail page", async ({ page }) => {
  await page.getByText("E2E ทดสอบ คนขับ").click();
  await expect(page).toHaveURL(/\/drivers\/[0-9a-f-]+/);
});

test("non-admin cannot see the driver management link data leak via direct nav after logout", async ({ page }) => {
  // guard เดียวกันกับ authz ฝั่ง backend (require_admin) — ที่นี่แค่ยืนยันว่า
  // หน้า client ก็ redirect ทันทีถ้าไม่มี token ไม่ปล่อยให้ UI ค้างแสดงข้อมูลเก่า
  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await page.goto("/drivers");
  await expect(page).toHaveURL(/\/login/);
});
