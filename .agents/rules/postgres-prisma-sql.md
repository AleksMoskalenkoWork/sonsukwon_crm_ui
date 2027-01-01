---
trigger: model_decision
description: PostgreSQL, Prisma ORM, and SQL migration standards for schema design, data types, constraints, indexing, transactions, query safety, and Supabase RLS.
---

# PostgreSQL, Prisma ORM & SQL Standards

Apply these rules whenever designing database schemas, editing `schema.prisma`, writing SQL migrations, crafting queries, or configuring Supabase RLS policies.

## Schema Design & Data Types
- Use `timestamptz` (UTC) for all timestamps (`created_at`, `updated_at`, audit dates). Never store dates as plain strings or naive `timestamp`.
- Use `numeric(p, s)` / Prisma `Decimal` (or integer minor units, e.g., kopecks/cents) for money and fees. Never use `float` / `real` / `double precision` for financial values.
- Use `text` (with `CHECK` constraints or bounded validation) instead of arbitrary `varchar(N)` unless a strict DB-level limit is a domain rule.
- Always declare explicit primary keys, `FOREIGN KEY` constraints (with intentional `ON DELETE` behavior: `RESTRICT`, `CASCADE`, or `SET NULL`), `NOT NULL`, `UNIQUE`, and domain `CHECK` constraints (e.g., non-negative experience years, valid scores/ranks).
- Enforce naming consistency matching the repository convention (snake_case in PostgreSQL, mapped cleanly via `@map` / `@@map` in Prisma when TypeScript uses camelCase).

## Indexing & Performance
- **Index every foreign key column** (PostgreSQL does not index FKs automatically) to prevent slow joins and full-table locks on parent deletes/updates.
- Add composite or partial indexes aligned with actual `WHERE` / `ORDER BY` / active-record filter patterns; verify expensive queries with `EXPLAIN (ANALYZE, BUFFERS)`.
- Always paginate list queries (`LIMIT`/`OFFSET` or cursor-based) and select only required columns (`select` in Prisma; avoid `SELECT *` in raw SQL).
- Eliminate N+1 queries using batched lookups, proper joins, or Prisma `include`/`select`.

## Safe Migrations (Prisma & Supabase)
- Keep migrations version-controlled, sequential, and **never edit an already-applied migration**—add a new forward migration instead.
- With Prisma: generate migrations with `prisma migrate dev --create-only` and **inspect the generated SQL** before applying; deploy to staging/prod with `prisma migrate deploy`.
- With Supabase: create SQL migrations with `supabase migration new <name>` inside `supabase/migrations/` and keep TypeScript models/mocks updated.
- Prefer **additive / expand-contract** migrations for zero-downtime deployments (add nullable/defaulted column -> backfill -> enforce `NOT NULL` -> drop deprecated column in a later release).
- Watch for destructive operations (`DROP TABLE`, `DROP COLUMN`, type narrowing, lock-heavy index creation without `CONCURRENTLY` on large tables) and flag them explicitly before running.

## Transactions, Security & RLS
- Wrap multi-step writes affecting invariants (e.g., attestation pass + athlete belt rank update, competition result + rating recalculation) in an atomic database transaction (`prisma.$transaction(...)` or PostgreSQL RPC/function).
- **Never concatenate user input into SQL**. Never use `$queryRawUnsafe` or `$executeRawUnsafe` with untrusted values; use parameterized tagged template `$queryRaw` / `$executeRaw` or ORM methods.
- When using Supabase or direct PostgREST access: enable **Row Level Security (RLS)** on every exposed table, write explicit least-privilege policies for `SELECT`/`INSERT`/`UPDATE`/`DELETE`, avoid exposing `service_role` keys to clients, and review default trigger/role grants (e.g., default new users inactive/least-privileged).
