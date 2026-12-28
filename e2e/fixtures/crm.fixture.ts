import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, Page } from '@playwright/test';

import { AthletesPage } from '../pages/athletes.page';
import { CoachesPage } from '../pages/coaches.page';
import { ConfirmDialogPage } from '../pages/confirm-dialog.page';
import { ShellPage } from '../pages/shell.page';
import {
  loginAsHeadAdmin,
  MockCoachRow,
  setupSupabaseMock,
  SupabaseMockOptions,
} from '../supabase-mock';

export const SAMPLE_COACH: MockCoachRow = {
  id: 'coach-a11y-1',
  full_name: 'Дмитро Коваленко',
  belt_rank: '4_dan',
  experience_years: 12,
  specialization: 'Спаринг',
  bio: 'Інструктор ITF IV Дан.',
  phone: '+380671110001',
  gym_location: 'Зал Центр',
  active: true,
};

export async function assertNoAxeViolations(page: Page, contextLabel: string): Promise<void> {
  // Wait for web fonts (including Material Icons ligatures) to finish loading
  // so AXE computes accurate visible text for icon buttons.
  await page.evaluate(async () => {
    await document.fonts.ready;
  });

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();

  const summary = results.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.map((n) => n.target.join(' ')),
  }));

  expect(summary, `AXE violations on ${contextLabel}`).toEqual([]);
}

interface CrmFixtures {
  readonly shell: ShellPage;
  readonly coachesPage: CoachesPage;
  readonly athletesPage: AthletesPage;
  readonly confirmDialog: ConfirmDialogPage;
  readonly loginHeadAdmin: (
    initialCoaches?: readonly MockCoachRow[],
    options?: SupabaseMockOptions,
    expectedUrl?: RegExp,
  ) => Promise<void>;
}

export const test = base.extend<CrmFixtures>({
  shell: async ({ page }, use) => {
    await use(new ShellPage(page));
  },
  coachesPage: async ({ page }, use) => {
    await use(new CoachesPage(page));
  },
  athletesPage: async ({ page }, use) => {
    await use(new AthletesPage(page));
  },
  confirmDialog: async ({ page }, use) => {
    await use(new ConfirmDialogPage(page));
  },
  loginHeadAdmin: async ({ page }, use) => {
    await use(async (initialCoaches = [], options = {}, expectedUrl = /\/dashboard$/) => {
      await setupSupabaseMock(page, initialCoaches, options);
      await loginAsHeadAdmin(page, expectedUrl);
    });
  },
});

export { expect };
