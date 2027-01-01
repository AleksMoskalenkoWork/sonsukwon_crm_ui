---
trigger: model_decision
description: Angular v20+/v21 architecture, standalone components, Signals, Reactive Forms, Angular Material theming, performance, and WCAG AA accessibility rules.
---

# Angular Frontend Standards (v20+/v21)

Apply these rules when creating, modifying, or reviewing Angular components, directives, pipes, routes, services, templates, or styles.

## Architecture & Component Authoring
- **Standalone by default**: Always use standalone components, directives, and pipes—do not create NgModules. In Angular v20+, standalone is the default, so omit the `standalone` option from decorators.
- **Change detection**: Set `changeDetection: ChangeDetectionStrategy.OnPush` on every `@Component`.
- **Single responsibility**: Keep components small, focused, and easy to read. Extract business logic and shared state into services or pure helper functions.
- **Signal APIs**: Use `input()`, `input.required()`, `output()`, and `model()` instead of `@Input()` / `@Output()` decorators.
- **Host metadata**: Put host bindings and event listeners inside the `host` object of `@Component` or `@Directive`. Do not use `@HostBinding` or `@HostListener`.
- **Dependency injection**: Use `inject()` instead of constructor parameter injection. Use `providedIn: 'root'` for singleton services.
- **Lazy loading**: Lazy-load feature routes via `loadComponent` / `loadChildren`.
- **Templates & styles**: Prefer inline templates for small components; when using external `templateUrl`/`styleUrl`, use paths relative to the component `.ts` file.

## State Management & Reactivity
- Use `signal()` for local component state and `computed()` for derived state.
- Never mutate signal values in place (do not use `.mutate`); always use `.set()` or `.update()` returning new immutable references.
- Use `async` pipe for Observables in templates (or `toSignal()` with proper injection context) and avoid manual subscriptions without cleanup (`takeUntilDestroyed()`).
- Keep state transformations pure and predictable.

## Templates & Control Flow
- Use native control flow (`@if`, `@for` with stable `track`, `@switch`) instead of `*ngIf`, `*ngFor`, `*ngSwitch`.
- Keep template expressions simple; move derived logic into `computed()` signals.
- Use `class` and `style` bindings instead of `ngClass` and `ngStyle`.
- Do not assume globals like `new Date()` are directly available in templates.
- Prefer **Reactive Forms** (typed `FormGroup` / `FormControl`) over Template-driven forms.
- Use `NgOptimizedImage` (`ngSrc`) for static images (never for inline base64 data URIs).

## Styling & Angular Material
- Prefer `@angular/material` components (buttons, form fields, tables, dialogs, tabs, chips, menus, snackbars) over custom-styled native HTML controls.
- Customize Material appearance using theming APIs, CSS custom properties (`--mat-*`), and component tokens. Avoid `::ng-deep` and fragile internal `.mat-mdc-*` selector overrides.
- Keep custom SCSS minimal and focused on layout (grid/flex, spacing), tokens, and domain-specific views.

## Accessibility (WCAG AA)
- Every screen and dialog MUST pass `@axe-core/playwright` checks.
- Provide semantic HTML, accessible names (`aria-label` on icon buttons, labels on form fields), visible focus states, logical keyboard navigation, focus trapping/restoration in dialogs, and WCAG AA contrast ratios.
