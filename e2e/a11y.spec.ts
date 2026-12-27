import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

import { loginAsHeadAdmin, MockCoachRow, setupSupabaseMock } from './supabase-mock';

const SAMPLE_COACH: MockCoachRow = {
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

async function assertNoAxeViolations(page: Page, contextLabel: string): Promise<void> {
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

test.describe('WCAG AA Accessibility (AXE)', () => {
  test('login page has no AXE violations', async ({ page }) => {
    await setupSupabaseMock(page);
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Сонсуквон CRM' })).toBeVisible();
    await assertNoAxeViolations(page, '/login');
  });

  test('dashboard page has no AXE violations', async ({ page }) => {
    await setupSupabaseMock(page, [SAMPLE_COACH]);
    await loginAsHeadAdmin(page);
    await expect(page.getByRole('heading', { name: /Огляд клубу/ })).toBeVisible();
    await assertNoAxeViolations(page, '/dashboard');
  });

  test('coaches page (all 3 tabs) has no AXE violations', async ({ page }) => {
    await setupSupabaseMock(page, [SAMPLE_COACH]);
    await loginAsHeadAdmin(page);
    await page
      .getByRole('navigation', { name: 'Головна навігація' })
      .getByRole('link', { name: 'Тренери' })
      .click();
    await expect(page.getByRole('heading', { name: 'Тренери клубу' })).toBeVisible();
    await expect(page.getByRole('row', { name: /Дмитро Коваленко/ })).toBeVisible();
    await assertNoAxeViolations(page, '/coaches (tab: Загальний перелік тренерів)');

    await page.getByRole('tab', { name: 'Профілі' }).click();
    await expect(
      page.getByRole('tabpanel', { name: 'Профілі' }).getByText('Дмитро Коваленко'),
    ).toBeVisible();
    await assertNoAxeViolations(page, '/coaches (tab: Профілі)');

    await page.getByRole('tab', { name: 'Рейтинг тренерів' }).click();
    await expect(page.getByRole('table', { name: 'Рейтинг тренерів' })).toBeVisible();
    await assertNoAxeViolations(page, '/coaches (tab: Рейтинг тренерів)');
  });

  test('athletes page has no AXE violations', async ({ page }) => {
    await setupSupabaseMock(page, [SAMPLE_COACH]);
    await loginAsHeadAdmin(page);
    await page
      .getByRole('navigation', { name: 'Головна навігація' })
      .getByRole('link', { name: 'Спортсмени' })
      .click();
    await expect(page.getByRole('heading', { name: 'База спортсменів' })).toBeVisible();
    await assertNoAxeViolations(page, '/athletes');
  });

  test('groups page (all 3 tabs) has no AXE violations', async ({ page }) => {
    await setupSupabaseMock(page, [SAMPLE_COACH]);
    await loginAsHeadAdmin(page);
    await page
      .getByRole('navigation', { name: 'Головна навігація' })
      .getByRole('link', { name: 'Групи' })
      .click();
    await expect(page.getByRole('heading', { name: 'Навчальні групи' })).toBeVisible();
    await assertNoAxeViolations(page, '/groups (tab: Групи та склад)');

    await page.getByRole('tab', { name: 'Журнал присутності' }).click();
    await assertNoAxeViolations(page, '/groups (tab: Журнал присутності)');

    await page.getByRole('tab', { name: 'Загальний звіт' }).click();
    await expect(page.getByRole('heading', { name: 'Зведення по групах' })).toBeVisible();
    await assertNoAxeViolations(page, '/groups (tab: Загальний звіт)');
  });

  test('management page (both tabs) has no AXE violations', async ({ page }) => {
    await setupSupabaseMock(page);
    await loginAsHeadAdmin(page);
    await page
      .getByRole('navigation', { name: 'Головна навігація' })
      .getByRole('link', { name: 'Керування' })
      .click();
    await expect(page.getByRole('heading', { name: 'Керування доступом' })).toBeVisible();
    await assertNoAxeViolations(page, '/management (tab: Моделі керування)');

    await page.getByRole('tab', { name: /Користувачі та ролі/ }).click();
    await assertNoAxeViolations(page, '/management (tab: Користувачі та ролі)');
  });

  test('competitions, applications, attestations, ratings, season-best have no AXE violations', async ({
    page,
  }) => {
    await setupSupabaseMock(page, [SAMPLE_COACH]);
    await loginAsHeadAdmin(page);
    const nav = page.getByRole('navigation', { name: 'Головна навігація' });

    const routes: readonly { readonly link: string | RegExp; readonly heading: string | RegExp }[] = [
      { link: 'Календар змагань', heading: 'Календар змагань' },
      { link: /Заявки на турнір/, heading: 'Заявки на турнір' },
      { link: 'Атестація', heading: 'Атестація на пояси' },
      { link: 'Рейтинг змагань', heading: 'Рейтинг змагань' },
      { link: 'Кращий спортсмен сезону', heading: 'Кращий спортсмен сезону' },
    ];

    for (const item of routes) {
      await nav.getByRole('link', { name: item.link }).click();
      await expect(page.getByRole('heading', { name: item.heading })).toBeVisible();
      await assertNoAxeViolations(page, String(item.heading));
    }
  });

  test('profile dialog has no AXE violations', async ({ page }) => {
    await setupSupabaseMock(page);
    await loginAsHeadAdmin(page);
    await page.getByRole('button', { name: 'Редагувати профіль' }).click();
    await expect(page.getByRole('heading', { name: 'Редагування профілю' })).toBeVisible();
    await assertNoAxeViolations(page, 'Profile dialog');
  });
});
