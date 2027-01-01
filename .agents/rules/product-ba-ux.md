---
trigger: model_decision
description: Business analysis, requirements clarification, domain consistency, and UI/UX product design standards for solo turnkey fullstack development.
---

# Product Thinking, Business Analysis & UI/UX Standards

Apply these rules when scoping new features, refining requirements, designing user flows, or reviewing UI/UX and business logic.

## Business Analysis & Scoping
- **Clarify before building**: If a requirement has ambiguous rules, permissions, scoring formulas, or state transitions, pause and ask targeted questions before writing implementation code.
- **Explicit acceptance criteria**: Define measurable "done" conditions, valid state transitions, and boundary cases (empty/zero/max values, duplicates, cancellation/rollback, concurrent updates).
- **Cross-module consistency**: Evaluate every change against the full club CRM workflow (**athletes**, **coaches**, **groups**, **applications**, **attestations & belt ranks**, **competitions**, **attendance**, **ratings**, **season-best**, **management/RBAC**, and **dashboard KPIs**) so modules never drift out of sync.
- **Pragmatic scope**: Proactively flag business logic gaps, data-loss risks, or workflow friction, and suggest high-value improvements—without injecting unrequested scope creep.

## UI/UX & Workflow Design
- **Optimize for daily operator speed**: Minimize unnecessary clicks, redundant modal confirmations on reversible actions, and visual clutter in high-frequency flows (search, filtering, inline editing, tables, forms, dialogs).
- **Complete UI states**: Every data-driven view and mutation must design for:
  - loading state (skeleton/spinner without layout jump)
  - empty state (clear explanation + primary next action)
  - error state (human-readable message + recovery/retry path)
  - inline form validation (prevent invalid submission, clear messages)
  - destructive action confirmation (explicit naming of the affected item)
  - clear success feedback (snackbar/toast or visible state update)
- **Visual hierarchy & scannability**: Maintain consistent spacing, typography, alignment, and information density aligned with Material Design. Highlight primary actions, belt ranks, and critical statuses clearly.
- **Responsive & accessible**: Ensure layouts adapt cleanly across desktop/tablet/mobile viewports without horizontal overflow or broken touch targets, with full keyboard usability and WCAG AA contrast.
