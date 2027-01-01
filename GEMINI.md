# Sonsukwon CRM UI — Project Instructions

## Project Overview
Turnkey sports / martial arts club CRM web application built with **Angular 21.2**, **Angular Material 21.2**, **RxJS 7.8**, **TypeScript 5.9**, **Vitest 4**, **Playwright 1.66** + **`@axe-core/playwright`**, and **Supabase** (`@supabase/supabase-js` `2.121.0`, PostgreSQL migrations under `supabase/migrations/`).

- **Formatting**: Prettier (`printWidth: 100`, `singleQuote: true`, Angular HTML parser)
- **Strictness**: `strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `strictInjectionParameters`, `strictInputAccessModifiers`, `strictTemplates`
- **Package manager**: `npm@11.21.3`

## Repository Map
- `src/app/core/` — core layer with co-located `*.spec.ts` unit tests:
  - `data/` (`seed-data.ts`)
  - `guards/` (`auth.guard.ts`)
  - `models/` (`belt.model.ts`, `crm.models.ts`, `rbac.model.ts`)
  - `services/` (`auth.service.ts`, `coaches.service.ts`, `crm-store.service.ts`, `rbac-store.service.ts`, `supabase.service.ts`)
  - `utils/` (`attendance.util.ts`, `scoring.util.ts`)
- `src/app/features/` — lazy-loaded domain features: `applications`, `athletes`, `attestations`, `auth`, `coaches`, `competitions`, `dashboard`, `groups`, `management`, `ratings`, `season-best`
- `src/app/layout/` — application shell (`shell.component.ts`, `shell.component.html`, `shell.component.scss`)
- `src/app/shared/components/` — reusable UI components (`belt-badge`, `confirm-dialog`, `page-header`)
- `e2e/` — Playwright suite: `fixtures/crm.fixture.ts` (includes `assertNoAxeViolations`), `pages/` (`athletes.page.ts`, `coaches.page.ts`, `confirm-dialog.page.ts`, `shell.page.ts`), `supabase-mock.ts`, `a11y.spec.ts`, `crm-flows.spec.ts`, `QA_MANUAL_CHECKLIST.md`
- `supabase/` — `migrations/` (PostgreSQL SQL migrations), `config.jsonc`

## Standard Commands
- Dev server: `npm start` (`ng serve`)
- Production build: `npm run build` (`ng build`)
- Unit tests (Vitest): `npm test` (`ng test`)
- E2E tests (Playwright): `npm run test:e2e` (`playwright test`)
- E2E interactive UI / headed: `npx playwright test --ui` / `npx playwright test --headed`

## Domain Invariants
- Keep cross-module data consistent across **athletes**, **coaches**, **training groups**, **applications**, **belt ranks & attestations**, **competitions**, **attendance**, **scoring**, **ratings**, **season-best leaderboards**, and **dashboard KPIs**.
- Enforce centralized RBAC rules in `src/app/core/models/rbac.model.ts` and `src/app/core/services/rbac-store.service.ts`, and mirror every authorization rule in Supabase RLS policies (never rely solely on UI visibility).
- Preserve all accessibility checks (`assertNoAxeViolations` via `@axe-core/playwright`) and deterministic Supabase mocking in E2E tests (`e2e/supabase-mock.ts`).

## Portable Fullstack Customization Kit (`.agents/`)
This repository carries a reusable fullstack JS/TS kit under `.agents/` (including NestJS + Prisma modules for turnkey sibling/future projects):

### Rules (`.agents/rules/`, loaded on demand via `model_decision`)
- `typescript-standards.md` — strict TypeScript rules and formatting conventions
- `angular-frontend.md` — Angular v20+/v21 standalone/Signals/Material/WCAG rules
- `nestjs-backend.md` — Node.js + NestJS modular API, DTO, RBAC, and testing rules
- `postgres-prisma-sql.md` — PostgreSQL, Prisma ORM, SQL migrations, indexing, and RLS rules
- `playwright-qa.md` — Playwright POM/fixtures, Axe a11y, and manual QA test design rules
- `product-ba-ux.md` — solo turnkey BA, domain edge cases, and UI/UX workflow rules

### Skills (`.agents/skills/`)
- `turnkey-feature-delivery` — end-to-end delivery from BA/DB/API to Angular UI & verification
- `angular-feature-scaffold` — scaffold Angular 21 standalone features, services, routes, and specs
- `nestjs-module-scaffold` — scaffold NestJS feature module with DTOs, guards, Prisma, and tests
- `postgres-prisma-migration` — author and verify safe Prisma or Supabase PostgreSQL migrations
- `playwright-e2e-suite` — design, write, and debug Playwright + Axe E2E suites
- `pre-release-audit` — pre-release hygiene, build, tests, security, DB, and Go/No-Go checklist
