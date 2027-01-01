---
trigger: model_decision
description: Node.js and NestJS backend engineering rules for modular architecture, DTO validation, auth/RBAC, error handling, config, logging, and testing.
---

# Node.js & NestJS Backend Standards

Apply these rules when building, modifying, or reviewing Node.js / NestJS APIs, modules, controllers, services, guards, or middleware.

## Architecture & Module Design
- Organize by **domain feature module** (`users/`, `orders/`, `athletes/`, etc.) containing `*.module.ts`, `*.controller.ts`, `*.service.ts`, `dto/`, and `*.spec.ts`.
- Keep **controllers thin**: handle HTTP routing, parameter extraction, status codes, and response mapping only. Place business rules and orchestration in services.
- Keep services focused on a single domain responsibility; share cross-cutting concerns via dedicated core/common modules (PrismaService, Logger, Config, Filters).
- Export only the services a module intentionally shares; keep internals encapsulated.

## Validation & API Contracts
- Define explicit request DTOs (`class-validator` + `class-transformer`, or Zod pipes) for every route body, query, and param.
- Enable a global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
- Never return raw ORM/Prisma entities directly—map database records to explicit response DTOs to prevent accidental leakage (e.g., password hashes, internal flags, audit fields).
- Keep OpenAPI / Swagger decorators (`@ApiTags`, `@ApiOperation`, `@ApiOkResponse`, etc.) synchronized with actual DTOs and status codes.
- Version breaking API changes cleanly and use consistent pagination shapes (`limit`/`offset` or cursor) on collection endpoints.

## Security, Auth & RBAC
- Enforce authentication and authorization/RBAC explicitly via Guards and role/permission decorators (deny-by-default where practical; explicitly mark public routes).
- Validate resource ownership/tenant boundaries in the service layer (not just route-level role checks).
- Configure CORS, security headers (`helmet`), and rate limiting appropriately for production.
- Validate all environment variables at startup using `@nestjs/config` with a strict schema so misconfigured deployments fail fast. Never log secrets, tokens, or PII.

## Errors, Logging & Lifecycle
- Throw semantic NestJS `HttpException` subclasses or domain errors mapped cleanly by a global exception filter to a consistent JSON error structure (without leaking stack traces in production).
- Translate known database errors (e.g., Prisma `P2002` unique violation -> `409 Conflict`, `P2025` not found -> `404 Not Found`) explicitly.
- Use structured logging with correlation/request IDs and avoid bare `console.log`.
- Call `app.enableShutdownHooks()` so database connections close cleanly on `SIGTERM`/`SIGINT`.

## Testing
- Write unit tests (Vitest or Jest matching project setup) for services, guards, and pure business rules with isolated mocks.
- Write HTTP integration/E2E tests (Supertest against Nest testing module) covering happy paths, DTO validation (`400`), auth/RBAC (`401`/`403`), conflicts (`409`), and not-found (`404`).
