---
name: pre-release-audit
description: >-
  Runs a comprehensive turnkey pre-release readiness audit covering git/secrets hygiene, strict builds, unit and Playwright E2E/Axe tests, database migration safety, security checks, and UX edge states. Use before merging, tagging, or deploying a release.
---

# Pre-Release Audit

Run this checklist before shipping a release or handing over a turnkey project milestone.

## Step 1: Git & Secrets Hygiene
1. Run `git status` and `git diff --stat` to verify only intended files changed.
2. Confirm no secrets, API keys, service-role keys, tokens, or `.env*` files (other than `.env.example`) are tracked or staged.
3. Check that debug artifacts (`console.log`, focused `.only` tests, temporary files, dead TODOs on critical paths) are absent.

## Step 2: Build & Automated Verification
Run checks relevant to the repository (`sonsukwon_crm_ui`):
1. Production build: `npm run build` (must succeed cleanly with zero errors; review bundle/budget warnings).
2. Unit tests: `npm test` (all specs must pass).
3. E2E + Accessibility tests: `npm run test:e2e` (all Playwright specs and `assertNoAxeViolations` scans must pass).
4. If the repository also includes a NestJS backend or Prisma schema, run its typecheck, lint, unit tests, e2e tests, and `npx prisma migrate status`.

## Step 3: Security & Database Review
- **Database**: Verify pending migrations under `supabase/migrations/` (or `prisma/migrations/`) are forward-only, FK columns are indexed, monetary/fee fields use `numeric`/minor units, timestamps use `timestamptz`, and destructive operations are explicitly approved with backup/rollback notes.
- **Supabase / API Auth**: Confirm RLS is enabled on exposed tables, least-privilege policies are present, RBAC (`rbac.model.ts` / `rbac-store.service.ts`) is mirrored server-side (not only in Angular UI), and Edge Functions/DTOs validate all inputs.
- **Error Handling**: Confirm production error responses do not expose stack traces, raw SQL errors, or internal secrets.

## Step 4: Domain & UX Spot-Check
- Confirm loading, empty, error, validation, and destructive-action confirmation states exist for changed flows.
- Verify cross-module consistency across **athletes**, **coaches**, **groups**, **applications**, **attestations & belt ranks**, **competitions**, **ratings**, **season-best**, and **dashboard KPIs**.
- Confirm responsive layout and keyboard navigation on changed screens.

## Step 5: Report Go / No-Go
Output a concise structured report with:
- **Status**: `GO` / `GO WITH NOTES` / `NO-GO`
- **Verified**: exact commands run and pass/fail counts
- **Risks / Blockers**: concrete findings with severity and file links
- **Manual Actions**: deployment steps (e.g., env vars, applying migrations, post-deploy smoke test)
