import { expect, SAMPLE_COACH, test } from './fixtures/crm.fixture';
import { E2E_ADMIN_EMAIL, loginAsHeadAdmin, setupSupabaseMock } from './supabase-mock';

test.describe('Sonsukwon ITF CRM critical flows', () => {
  test('redirects unauthenticated users, rejects wrong credentials, logs in and logs out', async ({
    page,
    shell,
    coachesPage,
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
    await expect(coachesPage.heading).toBeVisible();

    await shell.logout();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('head admin handles coaches load error retry, creates, filters, clears search, edits, and deletes a coach', async ({
    page,
    shell,
    coachesPage,
    confirmDialog,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin([], { failCoachesLoadOnce: true });
    await shell.navigateTo('Тренери');
    await expect(coachesPage.heading).toBeVisible();

    // Error banner & retry recovery
    await expect(page.getByRole('alert')).toContainText('Помилка підключення до бази даних');
    await coachesPage.retryLoad();
    await expect(page.getByRole('alert')).toBeHidden();
    await expect(page.getByText('Тренерів ще не додано.')).toBeVisible();

    // Create coach
    await coachesPage.openCreate();
    await coachesPage.fillAndSave({
      fullName: 'Олег Коваленко',
      beltLabel: /3 Дан/,
      experienceYears: '10',
      specialization: 'Спаринг',
      gymLocation: 'Зал Центр',
      phone: '+380671112233',
    });

    const coachRow = coachesPage.row(/Олег Коваленко/);
    await expect(coachRow).toBeVisible();
    await expect(coachRow).toContainText('Спаринг');

    // Filter search, clear, and reset
    await coachesPage.search('НемаєТакого');
    await expect(page.getByText('За заданими фільтрами тренерів не знайдено.')).toBeVisible();
    await coachesPage.clearSearch();
    await expect(coachRow).toBeVisible();

    await coachesPage.search('Неіснуючий');
    await expect(page.getByText('За заданими фільтрами тренерів не знайдено.')).toBeVisible();
    await coachesPage.resetFilters();
    await expect(coachRow).toBeVisible();

    // Edit coach
    await coachRow.getByRole('button', { name: 'Редагувати тренера' }).click();
    const editDialog = page.getByRole('dialog');
    await editDialog.getByLabel('Спеціалізація').fill('Туль і спаринг');
    await editDialog.getByRole('button', { name: 'Зберегти' }).click();
    await expect(coachRow).toContainText('Туль і спаринг');

    // Check profile tab
    await page.getByRole('tab', { name: 'Профілі' }).click();
    await expect(
      page.getByRole('tabpanel', { name: 'Профілі' }).getByText('Олег Коваленко'),
    ).toBeVisible();

    // Delete coach (cancel first, then confirm)
    await page.getByRole('tab', { name: 'Загальний перелік тренерів' }).click();
    await coachRow.getByRole('button', { name: 'Видалити тренера' }).click();
    await confirmDialog.expectTitle('Видалити тренера?');
    await confirmDialog.cancel();
    await expect(coachRow).toBeVisible();

    await coachRow.getByRole('button', { name: 'Видалити тренера' }).click();
    await confirmDialog.expectTitle('Видалити тренера?');
    await confirmDialog.confirm('Видалити');
    await expect(page.getByText('Тренерів ще не додано.')).toBeVisible();
  });

  test('head admin validates athlete boundary weight, creates, filters, cancels and confirms delete', async ({
    page,
    shell,
    athletesPage,
    confirmDialog,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin([SAMPLE_COACH]);
    await shell.navigateTo('Спортсмени');
    await expect(athletesPage.heading).toBeVisible();

    await athletesPage.openCreate();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('ПІБ спортсмена').fill('Тест Плейрайт');

    // Boundary validation: invalid weight (< 10 kg) blocks submission
    const weightInput = dialog.getByLabel('Вага (кг)');
    await weightInput.fill('5');
    await weightInput.blur();
    await expect(dialog.getByText('Вкажіть вагу від 10 до 180 кг')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Додати спортсмена' })).toBeDisabled();

    // Valid input
    await weightInput.fill('44');
    await dialog.getByLabel('Пояс (куп / дан)').click();
    await page.getByRole('option', { name: /6 куп/ }).click();
    await expect(dialog.getByRole('img', { name: /Пояс 6 куп/ })).toBeVisible();
    await dialog.getByRole('button', { name: 'Додати спортсмена' }).click();

    const athleteRow = athletesPage.row(/Тест Плейрайт/);
    await expect(athleteRow).toBeVisible();

    // Filter + reset
    await athletesPage.searchInput.fill('Немає');
    await expect(page.getByText('За вибраними фільтрами спортсменів не знайдено.')).toBeVisible();
    await athletesPage.resetFilters();
    await expect(athleteRow).toBeVisible();

    // Delete cancel keeps row, confirm removes row
    await page.getByRole('button', { name: 'Видалити Тест Плейрайт' }).click();
    await confirmDialog.expectTitle('Видалити спортсмена?');
    await confirmDialog.cancel();
    await expect(athleteRow).toBeVisible();

    await page.getByRole('button', { name: 'Видалити Тест Плейрайт' }).click();
    await confirmDialog.expectTitle('Видалити спортсмена?');
    await confirmDialog.confirm('Видалити');
    await expect(athleteRow).toBeHidden();
  });

  test('competitions and applications enforce date validation, status transitions, and withdraw confirmation', async ({
    page,
    shell,
    athletesPage,
    confirmDialog,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin([SAMPLE_COACH]);

    // Seed athlete via UI
    await shell.navigateTo('Спортсмени');
    await athletesPage.openCreate();
    const athDialog = page.getByRole('dialog');
    await athDialog.getByLabel('ПІБ спортсмена').fill('Боєць Заявки');
    await athDialog.getByLabel('Вага (кг)').fill('48');
    await athDialog.getByRole('button', { name: 'Додати спортсмена' }).click();
    await expect(athletesPage.row(/Боєць Заявки/)).toBeVisible();

    // Competitions: validate invalid date ordering
    await shell.navigateTo('Календар змагань');
    await expect(page.getByRole('heading', { name: 'Календар змагань' })).toBeVisible();
    await page.getByRole('button', { name: 'Додати змагання' }).first().click();

    const compDialog = page.getByRole('dialog');
    await compDialog.getByLabel('Назва турніру').fill('Кубок Сонсуквон');
    await compDialog.getByLabel('Місце проведення').fill('Київ');
    await compDialog.getByLabel('Дата початку').fill('2027-03-10');
    await compDialog.getByLabel('Дата завершення').fill('2027-03-08');
    await expect(
      compDialog.getByText('Дата завершення не може бути раніше дати початку.'),
    ).toBeVisible();
    await expect(compDialog.getByRole('button', { name: 'Зберегти' })).toBeDisabled();

    await compDialog.getByLabel('Дата завершення').fill('2027-03-11');
    await compDialog.getByRole('button', { name: 'Зберегти' }).click();
    await expect(page.getByText('Кубок Сонсуквон')).toBeVisible();

    // Applications: submit, reject, approve, cancel withdraw, confirm withdraw
    await shell.navigateTo(/Заявки на турнір/);
    await expect(page.getByRole('heading', { name: 'Заявки на турнір' })).toBeVisible();
    await page.getByRole('button', { name: 'Подати заявку' }).first().click();

    const appDialog = page.getByRole('dialog');
    await appDialog.getByRole('button', { name: 'Подати заявку' }).click();

    const appRow = page.getByRole('row', { name: /Боєць Заявки/ });
    await expect(appRow).toBeVisible();
    await expect(appRow).toContainText('Підтверджено');

    await appRow.getByRole('button', { name: 'Відхилити заявку: Боєць Заявки' }).click();
    await expect(appRow).toContainText('Відхилено');

    await appRow.getByRole('button', { name: 'Підтвердити заявку: Боєць Заявки' }).click();
    await expect(appRow).toContainText('Підтверджено');

    // Withdraw confirmation dialog
    await appRow.getByRole('button', { name: 'Відкликати заявку: Боєць Заявки' }).click();
    await confirmDialog.expectTitle('Відкликати заявку?');
    await confirmDialog.cancel();
    await expect(appRow).toBeVisible();

    await appRow.getByRole('button', { name: 'Відкликати заявку: Боєць Заявки' }).click();
    await confirmDialog.expectTitle('Відкликати заявку?');
    await confirmDialog.confirm('Відкликати');
    await expect(appRow).toBeHidden();
  });

  test('attestations promote athlete belt cross-module and confirm candidate removal', async ({
    page,
    shell,
    athletesPage,
    confirmDialog,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin([SAMPLE_COACH]);

    // Create athlete with default 10 gup
    await shell.navigateTo('Спортсмени');
    await athletesPage.openCreate();
    const athDialog = page.getByRole('dialog');
    await athDialog.getByLabel('ПІБ спортсмена').fill('Кандидат Пояс');
    await athDialog.getByLabel('Вага (кг)').fill('38');
    await athDialog.getByRole('button', { name: 'Додати спортсмена' }).click();
    await expect(athletesPage.row(/Кандидат Пояс/)).toContainText('10 куп');

    // Create attestation session
    await shell.navigateTo('Атестація');
    await expect(page.getByRole('heading', { name: 'Атестація на пояси' })).toBeVisible();
    await expect(page.getByText('Сесій атестації ще не створено.')).toBeVisible();
    await page.getByRole('button', { name: 'Нова атестація' }).first().click();

    const sessDialog = page.getByRole('dialog');
    await sessDialog.getByLabel('Назва атестації').fill('Зимова сесія');
    await sessDialog.getByLabel('Місце проведення').fill('Зал Центр');
    await sessDialog.getByLabel('Екзаменатор').fill('Сергій Герасименко');
    await sessDialog.getByRole('button', { name: /Створити|Зберегти/ }).click();
    await expect(page.getByText('Зимова сесія')).toBeVisible();

    // Add candidate
    await page.getByRole('button', { name: 'Додати кандидата' }).click();
    const candDialog = page.getByRole('dialog');
    await candDialog.getByRole('button', { name: 'Додати', exact: true }).click();

    const candRow = page.getByRole('row', { name: /Кандидат Пояс/ });
    await expect(candRow).toBeVisible();

    // Cancel removal preserves candidate
    await candRow.getByRole('button', { name: 'Видалити кандидата: Кандидат Пояс' }).click();
    await confirmDialog.expectTitle('Видалити кандидата?');
    await confirmDialog.cancel();
    await expect(candRow).toBeVisible();

    // Mark passed -> auto promote belt
    await candRow.getByRole('button', { name: 'Позначити склав: Кандидат Пояс' }).click();
    await expect(candRow).toContainText('Склав(ла)');

    // Verify belt updated in Athletes module
    await shell.navigateTo('Спортсмени');
    await expect(athletesPage.row(/Кандидат Пояс/)).toContainText('9 куп');
  });

  test('management page shows head admin, creates and deletes a user via Supabase Edge Function', async ({
    page,
    shell,
    confirmDialog,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin([SAMPLE_COACH]);
    await shell.navigateTo('Керування');
    await expect(page.getByRole('heading', { name: 'Керування доступом' })).toBeVisible();

    await page.getByRole('tab', { name: /Користувачі та ролі/ }).click();
    const usersTable = page.getByRole('table', {
      name: 'Користувачі та призначені моделі керування',
    });
    const adminRow = usersTable.getByRole('row', { name: /Сергій Герасименко/ });
    await expect(adminRow).toBeVisible();
    await expect(adminRow).toContainText('Захищено');
    await expect(usersTable.getByText('Ірина Савченко')).toBeHidden();
    await expect(usersTable.getByText('Дмитро Коваленко')).toBeHidden();

    // Create user via Edge Function mock
    await page.getByRole('button', { name: 'Новий користувач' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('ПІБ користувача').fill('Тестовий Користувач');
    await dialog.getByLabel('Email').fill('test.user@sonsukwon.ua');
    await dialog.getByLabel('Пароль', { exact: true }).fill('secret123');
    await dialog.getByRole('button', { name: 'Створити користувача' }).click();

    const userRow = page.getByRole('row', { name: /Тестовий Користувач/ });
    await expect(userRow).toBeVisible();

    // Delete user
    await userRow.getByRole('button', { name: 'Видалити користувача Тестовий Користувач' }).click();
    await confirmDialog.expectTitle('Видалити користувача?');
    await confirmDialog.confirm('Видалити');
    await expect(userRow).toBeHidden();
  });

  test('head admin creates a training group linked to a Supabase coach', async ({
    page,
    shell,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin([SAMPLE_COACH]);
    await shell.navigateTo('Групи');
    await expect(page.getByRole('heading', { name: 'Навчальні групи' })).toBeVisible();

    await page.getByRole('button', { name: 'Нова група' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Назва групи').fill('Старша група E2E');
    await dialog.getByLabel('Закріплені тренери').click();
    await page.getByRole('option', { name: /Дмитро Коваленко/ }).click();
    await page.keyboard.press('Escape');
    await dialog.getByLabel('Розклад занять').fill('Пн, Ср, Пт · 18:00');
    await dialog.getByLabel('Зал / локація').fill('Зал Центр');
    await dialog.getByRole('button', { name: 'Створити групу' }).click();

    await expect(page.getByText('Старша група E2E')).toBeVisible();
  });

  test('head admin edits own profile and changes password', async ({
    page,
    shell,
    loginHeadAdmin,
  }) => {
    await loginHeadAdmin();
    await shell.openProfileFromMenu();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Редагування профілю' })).toBeVisible();

    await dialog.getByLabel('ПІБ').fill('Сергій Герасименко (Оновлено)');
    await dialog.getByLabel('Посада / титул').fill('Головний адмін · VI Дан');
    await dialog.getByRole('button', { name: 'Зберегти дані' }).click();

    await expect(page.getByText('Профіль оновлено.')).toBeVisible();

    await dialog.getByLabel('Новий пароль').fill('newpass123');
    await dialog.getByLabel('Підтвердження пароля').fill('other123');
    await dialog.getByLabel('Підтвердження пароля').blur();
    await expect(dialog.getByText('Паролі не співпадають.')).toBeVisible();

    await dialog.getByLabel('Підтвердження пароля').fill('newpass123');
    await dialog.getByRole('button', { name: 'Змінити пароль' }).click();
    await expect(page.getByText('Пароль успішно змінено.')).toBeVisible();

    await dialog.getByRole('button', { name: 'Закрити' }).click();
    await expect(dialog).toBeHidden();

    // Verify updated user data in the sidenav region once modal aria-hidden is released
    await expect(shell.profileRegion).toContainText('Сергій Герасименко (Оновлено)');
    await expect(shell.profileRegion).toContainText('Головний адмін · VI Дан');
  });

  test('mobile viewport supports drawer navigation and closes drawer after selecting route', async ({
    page,
    shell,
    coachesPage,
    loginHeadAdmin,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await loginHeadAdmin([SAMPLE_COACH]);

    await expect(page.getByText('Сонсуквон ITF')).toBeVisible();
    await shell.toggleSidenav();
    await expect(shell.navigation).toBeVisible();

    await shell.navigateTo('Тренери');
    await expect(coachesPage.heading).toBeVisible();
    await expect(shell.navigation).toBeHidden();
  });
});
