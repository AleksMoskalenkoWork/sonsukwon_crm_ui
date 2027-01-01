---
name: turnkey-feature-delivery
description: >-
  Guides end-to-end delivery of a fullstack JavaScript/TypeScript feature from business requirements through PostgreSQL schema, NestJS/Supabase backend, Angular Material UI, and Playwright verification. Use when implementing a complete feature spanning multiple layers or building a turnkey module.
---

# Turnkey Feature Delivery

Follow these steps in order to ship a cohesive, verified fullstack feature without cross-layer drift.

## Step 1: Scope & Business Analysis
1. Inspect existing modules under `src/app/features/`, core models/services under `src/app/core/`, RBAC rules, and database migrations under `supabase/migrations/`.
2. Define before coding:
   - Acceptance criteria and user roles allowed to perform each action.
   - Data model invariants (uniqueness, valid belt ranks/scores, valid state transitions, active/inactive or deletion policy).
   - Edge cases (empty/error/loading states, duplicate submission, cancellation/rollback, concurrent edits).
3. If critical business rules are ambiguous, ask the user concise clarifying questions before editing code.

## Step 2: Data Layer (PostgreSQL)
Use the `postgres-prisma-migration` skill when schema changes are needed:
1. Design tables/columns using `timestamptz`, `numeric`/minor units for fees/money, explicit FKs, `NOT NULL`, `UNIQUE`, and `CHECK` constraints.
2. Add indexes for every foreign key and primary query filter/sort path.
3. Generate and inspect the SQL migration (`supabase/migrations/` for this repo, or `prisma/migrations/` in Prisma projects), including RLS policies for exposed Supabase tables.
4. Apply the migration locally and sync TypeScript models (`src/app/core/models/crm.models.ts`) and E2E mocks (`e2e/supabase-mock.ts`).

## Step 3: Backend / API Layer
- **For Supabase-backed projects (like `sonsukwon_crm_ui`)**: enforce authorization in RLS policies, keep multi-step invariant writes in transactional PostgreSQL RPC functions (or Edge Functions if privileged), and validate inputs explicitly.
- **For NestJS + Prisma projects**: use the `nestjs-module-scaffold` skill (thin controller, validated DTOs, RBAC guards, response DTO mapping, `$transaction` for multi-write invariants, Swagger decorators, unit + Supertest tests).

## Step 4: Frontend Layer (Angular 21)
Use the `angular-feature-scaffold` skill:
1. Update shared TypeScript models, utils, and RBAC rules (`src/app/core/models/`, `src/app/core/utils/`, `src/app/core/services/rbac-store.service.ts`).
2. Build/update standalone components (`OnPush`, Signals, `inject()`, `input()`/`output()`, native `@if`/`@for`/`@switch`, Reactive Forms, Angular Material).
3. Implement all UI states: loading, empty, error with retry, inline validation, confirmation for destructive actions, and success feedback.
4. Ensure keyboard navigation, visible focus states, semantic labels, and WCAG AA contrast.

## Step 5: Verification
1. Run unit tests (`npm test`) and add specs for new business logic, utils, guards, and services.
2. Use the `playwright-e2e-suite` skill to add/update E2E and `@axe-core/playwright` (`assertNoAxeViolations`) coverage for critical paths, negative/boundary cases, and permissions.
3. Run the production build (`npm run build`) and E2E suite (`npm run test:e2e`, or targeted spec first then full suite).
4. Summarize delivered changes, verification command results, and any remaining follow-ups or manual checks (e.g., applying migrations to staging/prod).
