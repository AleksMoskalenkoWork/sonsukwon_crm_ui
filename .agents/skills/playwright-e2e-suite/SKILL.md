---
name: playwright-e2e-suite
description: >-
  Designs, implements, runs, and debugs Playwright E2E and @axe-core/playwright accessibility tests using Page Object Models, fixtures, deterministic mocks, and resilient locators. Use when adding or fixing automated browser tests under e2e/.
---

# Playwright E2E & Accessibility Suite

Follow this workflow to write reliable, fast, deterministic browser tests in `sonsukwon_crm_ui`.

## Step 1: Build a Focused Test Matrix
Before writing code, list scenarios covering:
- **Critical happy path** (end-to-end user journey and cross-module state updates)
- **Boundary & negative cases** (empty states, invalid inputs, zero/max values, duplicate submits, Supabase error responses)
- **Permissions / roles** (authorized vs. forbidden actions and route redirects)
- **Accessibility** (`assertNoAxeViolations(page, contextLabel)` WCAG AA scan on primary views and open dialogs)

Align manual verification and regression notes with `e2e/QA_MANUAL_CHECKLIST.md`.

## Step 2: Inspect Fixtures & Page Objects
1. Read `playwright.config.ts`, `e2e/fixtures/crm.fixture.ts`, and `e2e/supabase-mock.ts`.
2. Reuse existing Page Object Models in `e2e/pages/*.page.ts` (`athletes.page.ts`, `coaches.page.ts`, `confirm-dialog.page.ts`, `shell.page.ts`).
3. Add a new POM under `e2e/pages/` (and register it in `e2e/fixtures/crm.fixture.ts`) only when introducing a new feature page or major dialog workflow.

## Step 3: Implement Spec & POM Cleanly
1. Put navigation, locators, and reusable user actions inside the POM; keep test assertions in `*.spec.ts` (except brief load-readiness assertions if helpful).
2. Use user-facing locators (`getByRole`, `getByLabel`, `getByPlaceholder`, `getByText`)—avoid `.mat-mdc-*` CSS selectors or XPath.
3. Seed isolated, deterministic data per test via `loginHeadAdmin` / `setupSupabaseMock` from `e2e/supabase-mock.ts`—never rely on another test's mutations.
4. Use web-first auto-retrying assertions (`await expect(locator).toBeVisible()`, `toHaveText()`, `toHaveURL()`). Never use `page.waitForTimeout()`.
5. Call `await assertNoAxeViolations(page, '<screen-or-dialog>')` on key states and dialogs.

## Step 4: Run & Debug
1. Run the targeted spec first:
   `npx playwright test e2e/<spec-name>.spec.ts`
2. If a test fails:
   - Inspect console/network errors and `test-results/`.
   - Run with `--trace on` or `--headed` if timing or layout is unclear.
   - Fix the root cause (locator, mock mismatch, or real app bug)—do not add sleeps or weaken assertions.
3. Run the full suite (`npm run test:e2e`) when changes affect shared fixtures, shell layout, routing, or cross-module flows.
