---
name: angular-feature-scaffold
description: >-
  Scaffolds or extends an Angular 21 standalone feature, component, or singleton service with Signals, OnPush, Reactive Forms, Angular Material, lazy routing, and Vitest unit tests. Use when adding or refactoring UI features in src/app/features/ or src/app/core/.
---

# Angular Feature Scaffold

Use this workflow to add a new Angular 21 feature that matches `sonsukwon_crm_ui` conventions.

## Step 1: Inspect Existing Conventions
1. Read `src/app/app.routes.ts`, `src/app/core/models/crm.models.ts`, `src/app/core/models/belt.model.ts`, and `src/app/core/models/rbac.model.ts`.
2. Inspect `src/app/core/services/rbac-store.service.ts` and one neighboring feature under `src/app/features/` to match layout, Material component usage, and store integration.
3. Reuse existing shared components under `src/app/shared/components/` (`belt-badge`, `confirm-dialog`, `page-header`).

## Step 2: Update Models, RBAC & Service State
1. Define strict, `readonly` domain types/unions in `src/app/core/models/` (or a feature-local model file if domain-isolated).
2. Register gated routes or actions in `src/app/core/models/rbac.model.ts` and `src/app/core/services/rbac-store.service.ts` rather than scattering role checks in templates.
3. Add or extend singleton services with `providedIn: 'root'` and `inject()` DI. Keep state updates pure and immutable (`.set()` / `.update()` on signals; never mutate in place).
4. Put pure calculations (attendance, scoring, ranking) into `src/app/core/utils/` with unit tests.

## Step 3: Scaffold Components
1. Create standalone components without adding the `standalone` option to `@Component` (default in Angular v20+).
2. Configure `changeDetection: ChangeDetectionStrategy.OnPush`.
3. Use `input()` / `input.required()`, `output()`, `signal()`, `computed()`, and `host` object (no `@Input`, `@Output`, `@HostBinding`, `@HostListener`).
4. Prefer inline template/styles for small components; use relative `templateUrl` / `styleUrl` for larger feature views.
5. Build UI with `@angular/material` components, native control flow (`@if`, `@for` with `track`, `@switch`), `class`/`style` bindings (no `ngClass`/`ngStyle`), and typed Reactive Forms.
6. Handle loading, empty, error, inline validation, destructive confirmations (`confirm-dialog`), and success feedback explicitly.
7. Include accessible names (`aria-label` on icon buttons, `<mat-label>` on form fields) and keyboard-safe focus management for dialogs.

## Step 4: Wire Lazy Routing & Shell Navigation
1. Register the route in `src/app/app.routes.ts` using `loadComponent` (or `loadChildren`) and apply `src/app/core/guards/auth.guard.ts` / role guards as needed.
2. Add navigation entries in `src/app/layout/shell.component.{ts,html}` if user-facing, gated by RBAC.

## Step 5: Test & Verify
1. Add co-located Vitest unit tests (`*.spec.ts`) covering state transitions, utils, guards, and component edge cases.
2. Run verification commands (PowerShell-safe):
   - `npm test` (confirm new and existing unit tests pass)
   - `npm run build` (confirm strict template/TS compilation and bundle budgets pass)
3. For new routes or dialogs, follow up with the `playwright-e2e-suite` skill to verify flows and `assertNoAxeViolations`.
