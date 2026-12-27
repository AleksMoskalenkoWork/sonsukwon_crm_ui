import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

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

async function loginAsHeadAdmin(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: /Сергій Герасименко/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: /Огляд клубу/ })).toBeVisible();
}

test.describe('WCAG AA Accessibility (AXE)', () => {
  test('login page has no AXE violations', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Сонсуквон CRM' })).toBeVisible();
    await assertNoAxeViolations(page, '/login');
  });

  test('dashboard page has no AXE violations', async ({ page }) => {
    await loginAsHeadAdmin(page);
    await assertNoAxeViolations(page, '/dashboard');
  });

  test('athletes page has no AXE violations', async ({ page }) => {
    await loginAsHeadAdmin(page);
    await page.getByRole('navigation', { name: 'Головна навігація' }).getByRole('link', { name: 'Спортсмени' }).click();
    await expect(page.getByRole('heading', { name: 'База спортсменів' })).toBeVisible();
    await assertNoAxeViolations(page, '/athletes');
  });

  test('groups page (all 3 tabs) has no AXE violations', async ({ page }) => {
    await loginAsHeadAdmin(page);
    await page.getByRole('navigation', { name: 'Головна навігація' }).getByRole('link', { name: 'Групи' }).click();
    await expect(page.getByRole('heading', { name: 'Навчальні групи' })).toBeVisible();
    await assertNoAxeViolations(page, '/groups (tab: Групи та склад)');

    await page.getByRole('tab', { name: 'Журнал присутності' }).click();
    await expect(page.getByRole('button', { name: 'Зберегти присутність' })).toBeVisible();
    await assertNoAxeViolations(page, '/groups (tab: Журнал присутності)');

    await page.getByRole('tab', { name: 'Загальний звіт' }).click();
    await expect(page.getByRole('heading', { name: 'Зведення по групах' })).toBeVisible();
    await assertNoAxeViolations(page, '/groups (tab: Загальний звіт)');
  });

  test('coaches, competitions, applications, attestations, ratings, season-best have no AXE violations', async ({
    page,
  }) => {
    await loginAsHeadAdmin(page);
    const nav = page.getByRole('navigation', { name: 'Головна навігація' });

    const routes: readonly { readonly link: string | RegExp; readonly heading: string | RegExp }[] = [
      { link: 'Тренери', heading: 'Тренери клубу' },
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
});
