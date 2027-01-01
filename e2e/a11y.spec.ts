import { assertNoAxeViolations, expect, SAMPLE_COACH, test } from './fixtures/crm.fixture';
import { setupSupabaseMock } from './supabase-mock';

test.describe('WCAG AA Accessibility (AXE)', () => {
  test('login page has no AXE violations', async ({ page }) => {
    await setupSupabaseMock(page);
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Сонсуквон CRM' })).toBeVisible();
    await assertNoAxeViolations(page, '/login');
  });

  test('dashboard page has no AXE violations', async ({ page, loginHeadAdmin }) => {
    await loginHeadAdmin([SAMPLE_COACH]);
    await expect(page.getByRole('heading', { name: /Огляд клубу/ })).toBeVisible();
    await assertNoAxeViolations(page, '/dashboard');
  });

  test('coaches page (all 3 tabs) has no AXE violations', async ({
    page,
    shell,
    coachesPage,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin([SAMPLE_COACH]);
    await shell.navigateTo('Тренери');
    await expect(coachesPage.heading).toBeVisible();
    await expect(coachesPage.row(/Дмитро Коваленко/)).toBeVisible();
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

  test('athletes page has no AXE violations', async ({
    page,
    shell,
    athletesPage,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin([SAMPLE_COACH]);
    await shell.navigateTo('Спортсмени');
    await expect(athletesPage.heading).toBeVisible();
    await assertNoAxeViolations(page, '/athletes');
  });

  test('groups page (all 3 tabs) has no AXE violations', async ({
    page,
    shell,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin([SAMPLE_COACH]);
    await shell.navigateTo('Групи');
    await expect(page.getByRole('heading', { name: 'Навчальні групи' })).toBeVisible();
    await assertNoAxeViolations(page, '/groups (tab: Групи та склад)');

    await page.getByRole('tab', { name: 'Журнал присутності' }).click();
    await assertNoAxeViolations(page, '/groups (tab: Журнал присутності)');

    await page.getByRole('tab', { name: 'Загальний звіт' }).click();
    await expect(page.getByRole('heading', { name: 'Зведення по групах' })).toBeVisible();
    await assertNoAxeViolations(page, '/groups (tab: Загальний звіт)');
  });

  test('management page (both tabs) has no AXE violations', async ({
    page,
    shell,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin();
    await shell.navigateTo('Керування');
    await expect(page.getByRole('heading', { name: 'Керування доступом' })).toBeVisible();
    await assertNoAxeViolations(page, '/management (tab: Моделі керування)');

    await page.getByRole('tab', { name: /Користувачі та ролі/ }).click();
    await assertNoAxeViolations(page, '/management (tab: Користувачі та ролі)');
  });

  test('competitions, applications, attestations, ratings, season-best have no AXE violations', async ({
    page,
    shell,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin([SAMPLE_COACH]);

    const routes: readonly { readonly link: string | RegExp; readonly heading: string | RegExp }[] =
      [
        { link: 'Календар змагань', heading: 'Календар змагань' },
        { link: /Заявки на турнір/, heading: 'Заявки на турнір' },
        { link: 'Атестація', heading: 'Атестація на пояси' },
        { link: 'Рейтинг змагань', heading: 'Рейтинг змагань' },
        { link: 'Кращий спортсмен сезону', heading: 'Кращий спортсмен сезону' },
      ];

    for (const item of routes) {
      await shell.navigateTo(item.link);
      await expect(page.getByRole('heading', { name: item.heading })).toBeVisible();
      await assertNoAxeViolations(page, String(item.heading));
    }
  });

  test('profile, create coach, create athlete, and confirm delete dialogs have no AXE violations', async ({
    page,
    shell,
    coachesPage,
    athletesPage,
    confirmDialog,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin([SAMPLE_COACH]);

    // Profile dialog
    await shell.openProfileFromSidenav();
    await expect(page.getByRole('heading', { name: 'Редагування профілю' })).toBeVisible();
    await assertNoAxeViolations(page, 'Profile dialog');
    await page.getByRole('button', { name: 'Закрити' }).click();

    // Create coach dialog
    await shell.navigateTo('Тренери');
    await coachesPage.openCreate();
    await expect(page.getByRole('heading', { name: 'Новий тренер' })).toBeVisible();
    await assertNoAxeViolations(page, 'Create coach dialog');
    await page.getByRole('button', { name: 'Скасувати' }).click();

    // Confirm delete dialog
    await coachesPage
      .row(/Дмитро Коваленко/)
      .getByRole('button', { name: 'Видалити тренера' })
      .click();
    await confirmDialog.expectTitle('Видалити тренера?');
    await assertNoAxeViolations(page, 'Confirm delete dialog');
    await confirmDialog.cancel();

    // Create athlete dialog
    await shell.navigateTo('Спортсмени');
    await athletesPage.openCreate();
    await expect(page.getByRole('heading', { name: 'Новий спортсмен' })).toBeVisible();
    await assertNoAxeViolations(page, 'Create athlete dialog');
  });

  test('mobile viewport login and dashboard with open drawer have no AXE violations', async ({
    page,
    shell,
    loginHeadAdmin,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setupSupabaseMock(page, [SAMPLE_COACH]);
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Сонсуквон CRM' })).toBeVisible();
    await assertNoAxeViolations(page, '/login (mobile 390x844)');

    await loginHeadAdmin([SAMPLE_COACH]);
    await expect(page.getByRole('heading', { name: /Огляд клубу/ })).toBeVisible();
    await assertNoAxeViolations(page, '/dashboard (mobile 390x844)');

    await shell.toggleSidenav();
    await expect(shell.navigation).toBeVisible();
    await assertNoAxeViolations(page, '/dashboard open drawer (mobile 390x844)');
  });
});
