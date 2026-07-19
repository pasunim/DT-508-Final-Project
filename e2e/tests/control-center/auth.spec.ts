import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "admin@driveguard.app";
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "admin123";
const OPERATOR_EMAIL = process.env.E2E_OPERATOR_EMAIL ?? "operator@driveguard.app";
const OPERATOR_PASSWORD = process.env.E2E_OPERATOR_PASSWORD ?? "operator123";

async function login(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
}

test("admin can log in and reaches the dashboard", async ({ page }) => {
  await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await expect(page).toHaveURL("/");
  await expect(page.getByText("DriveGuard — Control Center")).toBeVisible();
});

test("operator can log in and reaches the dashboard", async ({ page }) => {
  await login(page, OPERATOR_EMAIL, OPERATOR_PASSWORD);
  await expect(page).toHaveURL("/");
  await expect(page.getByText("DriveGuard — Control Center")).toBeVisible();
});

test("wrong password shows an error and stays on login", async ({ page }) => {
  await login(page, ADMIN_EMAIL, "definitely-wrong-password");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator(".alert-danger")).toBeVisible();
});

test("visiting the dashboard while logged out redirects to /login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
});

test("logout clears the session and redirects to /login", async ({ page }) => {
  await login(page, ADMIN_EMAIL, ADMIN_PASSWORD);
  await expect(page).toHaveURL("/");
  await page.getByRole("button", { name: "ออกจากระบบ" }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/");
  await expect(page).toHaveURL(/\/login/); // session ต้องหายจริง ไม่ใช่แค่ redirect ครั้งเดียว
});
