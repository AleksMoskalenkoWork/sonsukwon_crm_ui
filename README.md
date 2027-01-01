# Sonsukwon

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.34.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Environment configuration

Copy `.env.example` to `.env.local` and provide your local/project Supabase values without committing real secrets.

## Database migrations (Supabase)

Forward-only PostgreSQL migrations live in `supabase/migrations/`. Never edit already-applied migrations; add a new forward migration with:

```bash
npx supabase migration new <descriptive_snake_case_name>
```

## Type checking & formatting

```bash
npm run typecheck
npm run format:check
npm run format
```

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
npm test -- --watch=false
```

## Running end-to-end & accessibility tests

To run Playwright E2E and WCAG AA (`@axe-core/playwright`) tests:

```bash
npm run test:e2e
```

To type-check the E2E suite without emitting files:

```bash
npm run typecheck:e2e
```

Manual test design matrix, edge cases, and bug report template: [e2e/QA_MANUAL_CHECKLIST.md](e2e/QA_MANUAL_CHECKLIST.md).

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
