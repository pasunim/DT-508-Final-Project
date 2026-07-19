import { expect, test } from "@playwright/test";

// หมายเหตุ: E2E ชุดนี้ไม่แตะกล้อง/face-api.js โดยเจตนา (ตกลงกับผู้ใช้แล้ว) —
// ครอบคลุมแค่ login + phase "ready" (ก่อนกดปุ่ม "เริ่มทริป + เปิดกล้อง")
const DRIVER_EMAIL = "e2e-driver@driveguard.app";
const DRIVER_PASSWORD = "e2edriver123";
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "admin@driveguard.app";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "admin123";

async function loginAsDriver(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
}

test("driver can log in and reaches the ready screen", async ({ page }) => {
  await loginAsDriver(page, DRIVER_EMAIL, DRIVER_PASSWORD);
  await expect(page.getByText("พร้อมเริ่มทริป")).toBeVisible();
  await expect(page.getByRole("button", { name: /เริ่มทริป/ })).toBeVisible();
});

test("admin account is rejected on the driver client (role check)", async ({ page }) => {
  await loginAsDriver(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await expect(page.locator(".alert-danger")).toContainText("ไม่ใช่บัญชีคนขับ");
  await expect(page.getByText("พร้อมเริ่มทริป")).not.toBeVisible();
});

test("wrong password shows an error and stays on the login form", async ({ page }) => {
  await loginAsDriver(page, DRIVER_EMAIL, "wrong-password");
  await expect(page.locator(".alert-danger")).toBeVisible();
  await expect(page.getByRole("button", { name: "เข้าสู่ระบบ" })).toBeVisible();
});

test("session persists across reload without re-entering the camera flow", async ({ page }) => {
  await loginAsDriver(page, DRIVER_EMAIL, DRIVER_PASSWORD);
  await expect(page.getByText("พร้อมเริ่มทริป")).toBeVisible();

  await page.reload();
  await expect(page.getByText("พร้อมเริ่มทริป")).toBeVisible();
});

test("logout returns to the login form", async ({ page }) => {
  await loginAsDriver(page, DRIVER_EMAIL, DRIVER_PASSWORD);
  await expect(page.getByText("พร้อมเริ่มทริป")).toBeVisible();

  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await expect(page.getByRole("button", { name: "เข้าสู่ระบบ" })).toBeVisible();
});
