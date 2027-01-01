---
name: nestjs-module-scaffold
description: >-
  Scaffolds a production-ready NestJS feature module backed by PostgreSQL and Prisma ORM with validated DTOs, RBAC guards, response mapping, Swagger docs, transactions, and unit/Supertest tests. Use when creating or extending a NestJS backend API module.
---

# NestJS Module Scaffold

Use this workflow to build a clean, secure NestJS feature module in Node.js/TypeScript backend projects using Prisma + PostgreSQL.

## Step 1: Inspect Project Setup
1. Read `package.json`, `src/app.module.ts`, `src/main.ts`, and `prisma/schema.prisma`.
2. Confirm existing conventions: test runner (Vitest or Jest), validation library (`class-validator` or Zod), auth/RBAC decorator names, response/error envelope, and Prisma service module path.

## Step 2: Create Feature Module Structure
Under `src/<feature>/`, create:
- `<feature>.module.ts` — wires controller, service, and explicitly exported providers
- `<feature>.controller.ts` — thin HTTP layer only (routes, guards, DTO binding, status codes, Swagger)
- `<feature>.service.ts` — domain logic, ownership/tenant checks, Prisma orchestration
- `dto/create-<entity>.dto.ts`, `dto/update-<entity>.dto.ts`, `dto/query-<entity>.dto.ts`, `dto/<entity>-response.dto.ts`
- `<feature>.service.spec.ts` (and `test/<feature>.e2e-spec.ts` for HTTP integration tests)

## Step 3: Implement DTOs, Security & Service Logic
1. Decorate request DTOs with strict validation rules (`class-validator`/`class-transformer` or Zod) matching global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
2. Apply auth and RBAC guards/decorators on the controller or handlers explicitly; enforce ownership/tenant scoping inside the service.
3. Map Prisma query results to explicit response DTOs—never return raw database entities directly.
4. Select only required columns (`select`) and paginate collection endpoints (`limit`/`offset` or cursor).
5. Wrap multi-step invariant writes in `prisma.$transaction(async (tx) => { ... })`.
6. Map known Prisma error codes (`P2002` -> `409 Conflict`, `P2025` -> `404 Not Found`) cleanly; throw semantic `HttpException`s.
7. Add accurate OpenAPI/Swagger decorators (`@ApiTags`, `@ApiOperation`, response types) when Swagger is enabled.
8. Register `<Feature>Module` in `src/app.module.ts`.

## Step 4: Verify
1. Write unit tests covering core business rules, edge cases, conflict/not-found errors, and authorization failures.
2. Write Supertest integration tests covering happy path, invalid payload (`400`), unauthenticated (`401`), forbidden (`403`), conflict (`409`), and not-found (`404`).
3. Run project checks from `package.json` (typecheck/build, lint, unit tests, and e2e tests) and fix all errors before finishing.
