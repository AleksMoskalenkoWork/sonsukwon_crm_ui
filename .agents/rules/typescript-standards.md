---
trigger: model_decision
description: Strict TypeScript coding standards, type safety, formatting, and compiler rules for all .ts code, configs, and tests.
---

# TypeScript Standards

Apply these standards whenever writing, editing, or reviewing TypeScript files.

- **TypeScript only**: Write all application code, tooling configs, scripts, and tests in `.ts`. Do not introduce plain `.js` files where TypeScript is supported.
- **Strict compiler discipline**: Keep and satisfy `strict`, `noImplicitOverride`, `noImplicitReturns`, `noPropertyAccessFromIndexSignature`, and `noFallthroughCasesInSwitch`. Never disable strict flags to make code compile.
- **No `any`**: Avoid `any` entirely. Use `unknown` for external or dynamic values and narrow with explicit type guards or schema validators (e.g., Zod / class-validator / custom predicates).
- **Avoid unsafe assertions**: Do not silence the type checker with `as Foo` or non-null assertions (`!`) unless proven by an invariant immediately above; prefer proper typing, discriminated unions, or runtime checks.
- **Explicit public contracts**: Let TypeScript infer obvious local variables, but add explicit parameter and return types on exported functions, public service/controller methods, and shared interfaces.
- **Immutability by default**: Prefer `readonly` properties, `readonly T[]` / `ReadonlyArray<T>`, and `ReadonlyMap`/`ReadonlySet` for data that should not be mutated.
- **Expressive domain types**: Prefer string union / literal types and discriminated unions (for async states, results, status transitions) over numeric enums unless interop requires an enum.
- **Formatting**: Follow repository Prettier config (`printWidth: 100`, `singleQuote: true`, Angular parser for `*.html`). Keep imports tidy and avoid unused symbols.
- **Error typing**: Type caught errors as `unknown`, extract messages safely via helper/type guards, and preserve original error causes where relevant.
