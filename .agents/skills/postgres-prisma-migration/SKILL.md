---
name: postgres-prisma-migration
description: >-
  Designs, generates, audits, and verifies PostgreSQL schema changes and SQL migrations for both Prisma ORM (prisma/migrations/) and Supabase (supabase/migrations/). Use when adding tables, columns, constraints, indexes, RPC functions, or RLS policies.
---

# PostgreSQL & Prisma / Supabase Migration Workflow

Follow this procedure for every database schema or security policy change.

## Step 1: Detect Migration Tooling & Design Schema
1. Check whether the repository uses **Supabase CLI** (`supabase/config.jsonc`, `supabase/migrations/` — as in `sonsukwon_crm_ui`) or **Prisma** (`prisma/schema.prisma`, `prisma/migrations/`).
2. Read the latest migrations to follow exact naming, primary key, timestamp, and RLS conventions.
3. Verify column types and invariants before generating SQL:
   - `timestamptz` for all timestamps (UTC)
   - `numeric(p, s)` / `Decimal` or integer minor units for fees/currency (never float/double)
   - Explicit PKs, FKs with intentional `ON DELETE`, `NOT NULL`, `UNIQUE`, and `CHECK` constraints
   - Indexes on **every foreign key** and high-frequency filter/sort columns
   - Least-privilege RLS policies and grants for Supabase-exposed tables

## Step 2: Generate SQL Migration (Without Blindly Applying)
- **Supabase**:
  1. Run `npx supabase migration new <descriptive_snake_case_name>`.
  2. Author explicit PostgreSQL DDL in the newly created `.sql` file under `supabase/migrations/`.
- **Prisma**:
  1. Update `prisma/schema.prisma` (use `@map` / `@@map` to match snake_case DB naming).
  2. Run `npx prisma migrate dev --create-only --name <descriptive_snake_case_name>`.

Never edit an already-applied migration; always add a new forward migration.

## Step 3: Inspect & Audit Raw SQL
Review every line of the generated SQL before applying:
- Check for missing FK indexes or missing `CHECK` / `UNIQUE` constraints.
- Check for destructive operations (`DROP TABLE`, `DROP COLUMN`, narrowing types, renaming in place). Use additive / expand-contract steps for live databases and flag destructive actions to the user.
- Check lock risk on large tables (e.g., adding `NOT NULL` without a safe default/backfill, or creating non-concurrent indexes).
- For Supabase: confirm `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`, explicit policies for `SELECT`/`INSERT`/`UPDATE`/`DELETE`, and verify no overly broad `anon`/`authenticated` grants or unsafe `SECURITY DEFINER` functions without pinned `search_path`.

## Step 4: Apply, Regenerate Types & Verify
- **Supabase**:
  1. Apply against local stack (`npx supabase db reset` when safe in local dev, or `npx supabase migration up`).
  2. Update TypeScript models in `src/app/core/models/crm.models.ts` and deterministic mocks in `e2e/supabase-mock.ts` to match the updated schema.
- **Prisma**:
  1. Run `npx prisma migrate dev` (local) or `npx prisma migrate deploy` (staging/prod).
  2. Run `npx prisma generate` and update seed scripts if needed.
  3. Confirm schema drift is empty (`npx prisma migrate status`).
- Run dependent build and tests (`npm test`, `npm run build`, relevant E2E specs) to confirm contracts match.
