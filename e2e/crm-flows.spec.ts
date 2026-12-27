import { expect, Page, test } from '@playwright/test';

async function loginAs(page: Page, userName: string): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: new RegExp(userName) }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test.describe('Sonsukwon ITF CRM critical flows', () => {
  test('redirects unauthenticated users, rejects wrong credentials, logs in and logs out', async ({
    page,
  }) => {
    await page.goto('/athletes');
    await expect(page).toHaveURL(/\/login/);

    await page.getByLabel('Email').fill('admin@sonsukwon.ua');
    await page.getByLabel('Пароль', { exact: true }).fill('wrongpass');
    await page.getByRole('button', { name: 'Увійти' }).click();
    await expect(page.getByRole('alert')).toContainText('Невірний email або пароль.');

    await page.getByRole('button', { name: /Сергій Герасименко/ }).click();
    await expect(page).toHaveURL(/\/athletes$/);
    await expect(page.getByRole('heading', { name: 'База спортсменів' })).toBeVisible();

    await page.getByRole('button', { name: /меню користувача та ролей/ }).click();
    await page.getByRole('menuitem', { name: 'Вийти' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('head admin creates and deletes athlete with confirmation; coach sees locked belt and coach fields', async ({
    page,
  }) => {
    await loginAs(page, 'Сергій Герасименко');
    await page.getByRole('navigation', { name: 'Головна навігація' }).getByRole('link', { name: 'Спортсмени' }).click();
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
    await expect(confirmDialog.getByRole('heading', { name: 'Видалити спортсмена?' })).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Видалити' }).click();
    await expect(page.getByRole('row', { name: /Тест Плейрайт/ })).toBeHidden();

    // Switch to coach and verify restricted editing
    await page.getByRole('button', { name: /меню користувача та ролей/ }).click();
    await page.getByRole('menuitem', { name: /Ірина Савченко/ }).click();
    await expect(page.getByRole('status')).toContainText('Режим тренера (Ірина Савченко)');

    await page.getByRole('button', { name: 'Редагувати Олександр Лисенко' }).click();
    const editDialog = page.getByRole('dialog');
    await expect(editDialog.getByLabel('Пояс (куп / дан)')).toHaveAttribute('aria-disabled', 'true');
    await expect(editDialog.getByLabel('Тренер')).toHaveAttribute('aria-disabled', 'true');
    await editDialog.getByRole('button', { name: 'Скасувати' }).click();
  });

  test('coach marks attendance in assigned group and sees read-only notice on unassigned group', async ({
    page,
  }) => {
    await loginAs(page, 'Ірина Савченко');
    await page.getByRole('navigation', { name: 'Головна навігація' }).getByRole('link', { name: 'Групи' }).click();
    await expect(page.getByRole('heading', { name: 'Навчальні групи' })).toBeVisible();

    // Coach should NOT see admin-only general report tab
    await expect(page.getByRole('tab', { name: 'Загальний звіт' })).toBeHidden();

    // Open journal tab
    await page.getByRole('tab', { name: 'Журнал присутності' }).click();

    // Select an unassigned group first if available
    await page.getByRole('combobox', { name: 'Оберіть навчальну групу' }).click();
    const unassignedOption = page.getByRole('option', { name: /^(?!.*— моя)(?!.*\(архів\)).+$/ }).first();
    await unassignedOption.click();
    await expect(page.getByText('Ви не закріплені за цією групою.')).toBeVisible();

    // Switch to coach's assigned group and save attendance
    await page.getByRole('combobox', { name: 'Оберіть навчальну групу' }).click();
    await page.getByRole('option', { name: /— моя/ }).first().click();
    await page.getByLabel('Тема тренування').fill('Тестове заняття E2E');
    await page.getByRole('button', { name: 'Зберегти присутність' }).click();
    await expect(page.getByText('Присутність успішно збережено.')).toBeVisible();
  });

  test('head admin marks scheduled attestation candidate passed and promotes belt', async ({
    page,
  }) => {
    await loginAs(page, 'Сергій Герасименко');
    await page.getByRole('link', { name: 'Атестація' }).click();
    await expect(page.getByRole('heading', { name: 'Атестація на пояси' })).toBeVisible();

    await page.getByRole('button', { name: 'Позначити склав: Софія Кравченко' }).click();
    await expect(page.getByText('Атестацію складено! Пояс спортсмена автоматично підвищено.')).toBeVisible();

    await page.getByRole('link', { name: 'Спортсмени' }).click();
    const sofiaRow = page.getByRole('row', { name: /Софія Кравченко/ });
    await expect(sofiaRow).toContainText('1 Дан');
  });
});
