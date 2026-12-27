import { expect, test } from '@playwright/test';

import {
  E2E_ADMIN_EMAIL,
  loginAsHeadAdmin,
  MockCoachRow,
  setupSupabaseMock,
} from './supabase-mock';

const INITIAL_COACH: MockCoachRow = {
  id: 'coach-e2e-1',
  full_name: 'Дмитро Коваленко',
  belt_rank: '4_dan',
  experience_years: 12,
  specialization: 'Спаринг',
  bio: 'Старший інструктор клубу.',
  phone: '+380671110001',
  gym_location: 'Зал Центр',
  active: true,
};

test.describe('Sonsukwon ITF CRM critical flows', () => {
  test('redirects unauthenticated users, rejects wrong credentials, logs in and logs out', async ({
    page,
  }) => {
    await setupSupabaseMock(page);
    await page.goto('/coaches');
    await expect(page).toHaveURL(/\/login/);

    await expect(page.getByText('Демо-акаунти для швидкого входу')).toBeHidden();

    await page.getByLabel('Email').fill(E2E_ADMIN_EMAIL);
    await page.getByLabel('Пароль', { exact: true }).fill('wrongpass');
    await page.getByRole('button', { name: 'Увійти' }).click();
    await expect(page.getByRole('alert')).toContainText('Невірний email або пароль.');

    await loginAsHeadAdmin(page, /\/coaches$/);
    await expect(page.getByRole('heading', { name: 'Тренери клубу' })).toBeVisible();

    await page.getByRole('button', { name: /меню користувача/ }).click();
    await page.getByRole('menuitem', { name: 'Вийти' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('head admin views empty coaches list, creates, filters, edits, and deletes a coach', async ({
    page,
  }) => {
    await setupSupabaseMock(page);
    await loginAsHeadAdmin(page);
    await page
      .getByRole('navigation', { name: 'Головна навігація' })
      .getByRole('link', { name: 'Тренери' })
      .click();
    await expect(page.getByRole('heading', { name: 'Тренери клубу' })).toBeVisible();
    await expect(page.getByText('Тренерів ще не додано.')).toBeVisible();

    // Create coach
    await page.getByRole('button', { name: 'Додати тренера' }).first().click();
    const createDialog = page.getByRole('dialog');
    await createDialog.getByLabel('ПІБ тренера').fill('Олег Коваленко');
    await createDialog.getByLabel('Пояс (Дан / Куп)').click();
    await page.getByRole('option', { name: /3 Дан/ }).click();
    await createDialog.getByLabel('Стаж (років)').fill('10');
    await createDialog.getByLabel('Спеціалізація').fill('Спаринг');
    await createDialog.getByLabel('Зал / філія').fill('Зал Центр');
    await createDialog.getByLabel('Телефон').fill('+380671112233');
    await createDialog.getByRole('button', { name: 'Зберегти' }).click();

    const coachRow = page.getByRole('row', { name: /Олег Коваленко/ });
    await expect(coachRow).toBeVisible();
    await expect(coachRow).toContainText('Спаринг');

    // Filter search
    const search = page.getByLabel('Пошук тренера');
    await search.fill('НемаєТакого');
    await expect(page.getByText('За заданими фільтрами тренерів не знайдено.')).toBeVisible();
    await search.fill('Олег');
    await expect(coachRow).toBeVisible();
    await search.fill('');

    // Edit coach
    await coachRow.getByRole('button', { name: 'Редагувати тренера' }).click();
    const editDialog = page.getByRole('dialog');
    await editDialog.getByLabel('Спеціалізація').fill('Туль і спаринг');
    await editDialog.getByRole('button', { name: 'Зберегти' }).click();
    await expect(coachRow).toContainText('Туль і спаринг');

    // Check profile tab
    await page.getByRole('tab', { name: 'Профілі' }).click();
    await expect(page.getByText('Олег Коваленко')).toBeVisible();

    // Delete coach
    await page.getByRole('tab', { name: 'Загальний перелік тренерів' }).click();
    await coachRow.getByRole('button', { name: 'Видалити тренера' }).click();
    const confirmDialog = page.getByRole('dialog');
    await expect(confirmDialog.getByRole('heading', { name: 'Видалити тренера?' })).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Видалити' }).click();
    await expect(page.getByText('Тренерів ще не додано.')).toBeVisible();
  });

  test('head admin creates and deletes an athlete linked to a Supabase coach', async ({ page }) => {
    await setupSupabaseMock(page, [INITIAL_COACH]);
    await loginAsHeadAdmin(page);
    await page
      .getByRole('navigation', { name: 'Головна навігація' })
      .getByRole('link', { name: 'Спортсмени' })
      .click();
    await expect(page.getByRole('heading', { name: 'База спортсменів' })).toBeVisible();

    await page.getByRole('button', { name: 'Додати спортсмена' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('ПІБ спортсмена').fill('Тест Плейрайт');
    await dialog.getByLabel('Вага (кг)').fill('44');
    await dialog.getByLabel('Пояс (куп / дан)').click();
    await page.getByRole('option', { name: /6 куп/ }).click();
    await expect(dialog.getByRole('img', { name: /Пояс 6 куп/ })).toBeVisible();
    await dialog.getByRole('button', { name: 'Додати спортсмена' }).click();

    await expect(page.getByRole('row', { name: /Тест Плейрайт/ })).toBeVisible();

    await page.getByRole('button', { name: 'Видалити Тест Плейрайт' }).click();
    const confirmDialog = page.getByRole('dialog');
    await expect(
      confirmDialog.getByRole('heading', { name: 'Видалити спортсмена?' }),
    ).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Видалити' }).click();
    await expect(page.getByRole('row', { name: /Тест Плейрайт/ })).toBeHidden();
  });

  test('management page shows head admin and clean empty users table', async ({ page }) => {
    await setupSupabaseMock(page);
    await loginAsHeadAdmin(page);
    await page
      .getByRole('navigation', { name: 'Головна навігація' })
      .getByRole('link', { name: 'Керування' })
      .click();
    await expect(page.getByRole('heading', { name: 'Керування доступом' })).toBeVisible();

    await page.getByRole('tab', { name: /Користувачі та ролі/ }).click();
    await expect(page.getByText('Ірина Савченко')).toBeHidden();
    await expect(page.getByText('Дмитро Коваленко')).toBeHidden();
  });

  test('head admin edits own profile and changes password', async ({ page }) => {
    await setupSupabaseMock(page);
    await loginAsHeadAdmin(page);

    await page.getByRole('button', { name: /меню користувача/ }).click();
    await page.getByRole('menuitem', { name: 'Редагувати профіль' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Редагування профілю' })).toBeVisible();

    await dialog.getByLabel('ПІБ').fill('Сергій Герасименко (Оновлено)');
    await dialog.getByLabel('Посада / титул').fill('Головний адмін · VI Дан');
    await dialog.getByRole('button', { name: 'Зберегти дані' }).click();

    await expect(page.getByText('Профіль оновлено.')).toBeVisible();
    await expect(page.locator('.role-summary-name')).toContainText('Сергій Герасименко (Оновлено)');
    await expect(page.locator('.role-summary-title')).toContainText('Головний адмін · VI Дан');

    await dialog.getByLabel('Новий пароль').fill('newpass123');
    await dialog.getByLabel('Підтвердження пароля').fill('other123');
    await dialog.getByLabel('Підтвердження пароля').blur();
    await expect(dialog.getByText('Паролі не співпадають.')).toBeVisible();

    await dialog.getByLabel('Підтвердження пароля').fill('newpass123');
    await dialog.getByRole('button', { name: 'Змінити пароль' }).click();
    await expect(page.getByText('Пароль успішно змінено.')).toBeVisible();

    await dialog.getByRole('button', { name: 'Закрити' }).click();
    await expect(dialog).toBeHidden();
  });
});
