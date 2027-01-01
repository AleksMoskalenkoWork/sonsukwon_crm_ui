---
trigger: model_decision
description: Playwright E2E automation, Axe accessibility checks, Page Object Model architecture, and manual QA test design standards.
---

# Playwright Automation & QA Standards

Apply these rules when designing test cases, writing or debugging Playwright E2E tests (`e2e/`), configuring fixtures, or performing QA reviews.

## Playwright Architecture & Test Hygiene
- Write all E2E tests, fixtures, helpers, and Page Object Models in **TypeScript (`.ts`)**.
- Structure suites cleanly using:
  - **Page Object Models** (`e2e/pages/*.page.ts`) encapsulating locators and user actions (keep assertions primarily in specs unless verifying page-load invariants).
  - **Fixtures** (`e2e/fixtures/crm.fixture.ts`) wiring POMs, auth helpers, accessibility helper (`assertNoAxeViolations`), and deterministic Supabase mocks.
  - **Mocking utilities** (`e2e/supabase-mock.ts`) for isolated, deterministic data setup and error simulation.
- Every test must be **isolated, independent, and deterministic**—never depend on execution order or leftover state from another test.

## Resilient Locators & Assertions
- Prefer user-facing locators in priority order:
  1. `getByRole()` (with explicit `name`)
  2. `getByLabel()`
  3. `getByPlaceholder()` / `getByText()`
  4. `getByTestId()` only when semantic locators are genuinely unavailable
- Avoid brittle CSS class chains, Angular Material internal DOM selectors (`.mat-mdc-*`), or positional XPath.
- Always use web-first auto-retrying assertions (`await expect(locator).toBeVisible()`, `toHaveText()`, `toHaveURL()`, etc.).
- **Never use fixed sleeps** (`page.waitForTimeout()`). Wait on observable UI state, network responses, or URL changes.

## Accessibility & Visual Checks
- Run `assertNoAxeViolations(page, contextLabel)` (from `e2e/fixtures/crm.fixture.ts`, powered by `@axe-core/playwright`) on every primary screen, state, and key dialog to enforce WCAG AA compliance.
- Capture/inspect traces on failure (`trace: 'on-first-retry'`). Do not silence flaky assertions with retries—fix root causes.

## Manual QA & Test Design Techniques
- Apply systematic test design to every feature (and keep `e2e/QA_MANUAL_CHECKLIST.md` aligned where relevant):
  - **Equivalence partitioning** & **boundary value analysis** (0, 1, min, max, max+1, empty strings, whitespace, dates, experience years, scoring thresholds).
  - **State transitions** (valid and forbidden transitions, e.g., application statuses, coach active/inactive toggling, attestation outcomes, competition lifecycle).
  - **Negative & error paths** (invalid inputs, network/Supabase failure, `401`/`403` RBAC restrictions, duplicate submits).
  - **Cross-module integrity** (e.g., athletes/coaches/groups assignments; attestations updating belt ranks; competitions updating ratings & season-best; applications and RBAC consistency).
  - **Responsive layouts** across desktop and smaller viewports.
- Write reproducible bug reports and QA docs with: preconditions, exact steps, test data, expected result, actual result, and severity.
