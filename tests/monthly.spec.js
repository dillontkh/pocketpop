const { test, expect } = require('@playwright/test');
const { createTestState, seedStorage } = require('./helpers');

async function addMonthlyCategoryViaUI(page, name, percentage) {
  await page.click('#btn-monthly-add-cat');
  await expect(page.locator('#modal-monthly-category')).not.toHaveClass(/opacity-0/);
  await page.fill('#monthly-cat-name', name);
  await page.fill('#monthly-cat-pct', String(percentage));
  await page.click('#btn-save-monthly-cat');
  await expect(page.locator('#modal-monthly-category')).toHaveClass(/opacity-0/);
}

test.describe('Monthly Budget Planner', () => {
  test.beforeEach(async ({ page }) => {
    const dailyState = createTestState({
      categories: [
        {
          id: 'cat_daily',
          name: 'Daily',
          budget: 30,
          balance: 18,
          transactions: [
            { id: 1001, amount: 12, type: 'spend', desc: 'Lunch', date: new Date().toISOString() }
          ]
        },
        { id: 'cat_food', name: 'Food', budget: 45, balance: 45, transactions: [] }
      ],
      activeCategoryId: 'cat_daily'
    });
    await seedStorage(page, dailyState);
    await page.goto('/');
  });

  test('launches in Daily mode and toggles cleanly between Daily and Monthly', async ({ page }) => {
    await expect(page.locator('#btn-mode-daily')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#btn-mode-monthly')).toHaveAttribute('aria-selected', 'false');
    await expect(page.locator('#daily-view-content')).toBeVisible();
    await expect(page.locator('#history-drawer')).toBeVisible();
    await expect(page.locator('#btn-overview')).toBeVisible();
    await expect(page.locator('#view-monthly')).toBeHidden();

    await page.click('#btn-mode-monthly');
    await expect(page.locator('#btn-mode-daily')).toHaveAttribute('aria-selected', 'false');
    await expect(page.locator('#btn-mode-monthly')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#view-monthly')).toBeVisible();
    await expect(page.locator('#daily-view-content')).toBeHidden();
    await expect(page.locator('#history-drawer')).toBeHidden();
    await expect(page.locator('#btn-overview')).toBeHidden();
    await expect(page.locator('#reset-date-display')).toBeHidden();

    await page.click('#btn-mode-daily');
    await expect(page.locator('#daily-view-content')).toBeVisible();
    await expect(page.locator('#history-drawer')).toBeVisible();
    await expect(page.locator('#btn-overview')).toBeVisible();
    await expect(page.locator('#view-monthly')).toBeHidden();
    await expect(page.locator('#balance-display')).toHaveText('$18.00');
  });

  test('renders combined top card without duplicate overview category rows', async ({ page }) => {
    await page.click('#btn-mode-monthly');

    await expect(page.locator('#monthly-summary-card')).toBeVisible();
    await expect(page.locator('#monthly-summary-card #monthly-income-input')).toBeVisible();
    await expect(page.locator('#monthly-summary-card #monthly-allocation-banner')).toBeVisible();
    await expect(page.locator('#monthly-summary-card #monthly-overview-hero')).toBeVisible();
    await expect(page.locator('#monthly-overview-categories')).toHaveCount(0);

    await expect(page.locator('#monthly-income-input')).toHaveValue('');
    await expect(page.locator('#monthly-empty-state')).toBeVisible();
    await expect(page.locator('#monthly-total-left')).toHaveText('$0.00');
    await expect(page.locator('#monthly-allocation-banner')).toContainText('Unallocated: 100% ($0.00)');

    await page.fill('#monthly-income-input', '4000');
    await expect(page.locator('#monthly-allocation-banner')).toContainText('Unallocated: 100% ($4000.00)');

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pocketpop_monthly')));
    expect(stored.income).toBe(4000);
    expect(stored.categories).toEqual([]);
  });

  test('auto-expands newly added categories, collapses on reload, and allows multiple open simultaneously', async ({ page }) => {
    await page.click('#btn-mode-monthly');
    await page.fill('#monthly-income-input', '4000');

    // Newly added categories auto-expand
    await addMonthlyCategoryViaUI(page, 'Savings', '12.5');
    await addMonthlyCategoryViaUI(page, 'Housing', '50');

    const savingsCard = page.locator('.monthly-category-card').nth(0);
    const housingCard = page.locator('.monthly-category-card').nth(1);

    await expect(savingsCard.locator('.monthly-category-header')).toHaveAttribute('aria-expanded', 'true');
    await expect(savingsCard.locator('.monthly-category-body')).toBeVisible();
    await expect(housingCard.locator('.monthly-category-header')).toHaveAttribute('aria-expanded', 'true');
    await expect(housingCard.locator('.monthly-category-body')).toBeVisible();

    // Reload -> collapsed by default (expansion state is in-memory only)
    await page.reload();
    await page.click('#btn-mode-monthly');

    await expect(savingsCard.locator('.monthly-category-header')).toHaveAttribute('aria-expanded', 'false');
    await expect(savingsCard.locator('.monthly-category-body')).toBeHidden();
    await expect(housingCard.locator('.monthly-category-header')).toHaveAttribute('aria-expanded', 'false');
    await expect(housingCard.locator('.monthly-category-body')).toBeHidden();

    // Expand first card, then second card -> both stay open (no auto-collapse)
    await savingsCard.locator('.monthly-category-header').click();
    await expect(savingsCard.locator('.monthly-category-header')).toHaveAttribute('aria-expanded', 'true');
    await expect(savingsCard.locator('.monthly-category-body')).toBeVisible();

    await housingCard.locator('.monthly-category-header').click();
    await expect(housingCard.locator('.monthly-category-header')).toHaveAttribute('aria-expanded', 'true');
    await expect(housingCard.locator('.monthly-category-body')).toBeVisible();
    await expect(savingsCard.locator('.monthly-category-body')).toBeVisible();

    // Keyboard toggle with Enter/Space
    await savingsCard.locator('.monthly-category-header').focus();
    await page.keyboard.press('Enter');
    await expect(savingsCard.locator('.monthly-category-header')).toHaveAttribute('aria-expanded', 'false');
    await expect(savingsCard.locator('.monthly-category-body')).toBeHidden();
    await page.keyboard.press('Space');
    await expect(savingsCard.locator('.monthly-category-header')).toHaveAttribute('aria-expanded', 'true');
  });

  test('edits category name and percentage inline live without losing focus and deletes via confirmation', async ({ page }) => {
    await page.click('#btn-mode-monthly');
    await page.fill('#monthly-income-input', '4000');

    await addMonthlyCategoryViaUI(page, 'Savings', '12.5');
    const card = page.locator('.monthly-category-card').first();

    await expect(card.locator('.monthly-cat-name')).toHaveText('Savings');
    await expect(card.locator('.monthly-cat-pct-badge')).toHaveText('12.5%');
    await expect(card.locator('.monthly-cat-allocated')).toHaveText('$500.00');
    await expect(card.locator('.monthly-cat-left')).toHaveText('$500.00');

    // Inline edit name without losing focus
    const nameInput = card.locator('.monthly-cat-edit-name');
    await nameInput.click();
    await nameInput.fill('Investments');
    await expect(nameInput).toBeFocused();
    await expect(card.locator('.monthly-cat-name')).toHaveText('Investments');

    // Empty name blur guard restores previous valid name
    await nameInput.fill('   ');
    await nameInput.blur();
    await expect(nameInput).toHaveValue('Investments');
    await expect(card.locator('.monthly-cat-name')).toHaveText('Investments');

    // Inline edit percentage without losing focus
    const pctInput = card.locator('.monthly-cat-edit-pct');
    await pctInput.click();
    await pctInput.fill('15');
    await expect(pctInput).toBeFocused();
    await expect(card.locator('.monthly-cat-pct-badge')).toHaveText('15%');
    await expect(card.locator('.monthly-cat-allocated')).toHaveText('$600.00');
    await expect(page.locator('#monthly-total-allocated')).toHaveText('$600.00');
    await expect(page.locator('#monthly-total-left')).toHaveText('$600.00');

    // Delete category via confirmation modal
    await card.locator('.btn-delete-monthly-cat').click();
    await expect(page.locator('#modal-confirm')).not.toHaveClass(/opacity-0/);
    await page.click('#btn-confirm-yes');
    await expect(page.locator('#monthly-categories-list .monthly-category-card')).toHaveCount(0);
    await expect(page.locator('#monthly-empty-state')).toBeVisible();
  });

  test('displays non-blocking allocation warnings for <100%, =100%, and >100%', async ({ page }) => {
    await page.click('#btn-mode-monthly');
    await page.fill('#monthly-income-input', '5000');

    await addMonthlyCategoryViaUI(page, 'Needs', '60');
    await expect(page.locator('#monthly-allocation-banner')).toContainText('Unallocated: 40% ($2000.00)');
    await expect(page.locator('#monthly-total-left')).toHaveText('$3000.00');
    await expect(page.locator('#monthly-overview-unallocated-label')).toHaveText('Unallocated');
    await expect(page.locator('#monthly-overview-unallocated-value')).toHaveText('$2000.00');

    await addMonthlyCategoryViaUI(page, 'Wants', '40');
    await expect(page.locator('#monthly-allocation-banner')).toContainText('100% Allocated');
    await expect(page.locator('#monthly-overview-unallocated-value')).toHaveText('$0.00');

    await addMonthlyCategoryViaUI(page, 'Buffer', '15');
    await expect(page.locator('#monthly-allocation-banner')).toContainText('Over-allocated by 15% ($750.00)');
    await expect(page.locator('#monthly-overview-unallocated-label')).toHaveText('Over-allocated');
    await expect(page.locator('#monthly-overview-unallocated-value')).toHaveText('$750.00');
  });

  test('adds, edits, deletes recurring costs and highlights over-budget categories', async ({ page }) => {
    await page.click('#btn-mode-monthly');
    await page.fill('#monthly-income-input', '4000');

    await addMonthlyCategoryViaUI(page, 'Needs', '50');
    await addMonthlyCategoryViaUI(page, 'Wants', '30');

    const needsCard = page.locator('.monthly-category-card').nth(0);
    const wantsCard = page.locator('.monthly-category-card').nth(1);

    await needsCard.locator('.monthly-cost-name-input').fill('Rent');
    await needsCard.locator('.monthly-cost-amount-input').fill('1500');
    await needsCard.locator('.btn-add-monthly-cost').click();
    await expect(needsCard.locator('.monthly-cat-recurring')).toHaveText('$1500.00');

    await needsCard.locator('.monthly-cost-name-input').fill('Internet');
    await needsCard.locator('.monthly-cost-amount-input').fill('100');
    await needsCard.locator('.btn-add-monthly-cost').click();

    await expect(needsCard.locator('.monthly-cat-recurring')).toHaveText('$1600.00');
    await expect(needsCard.locator('.monthly-cat-left')).toHaveText('$400.00');
    await expect(needsCard).toHaveAttribute('data-over-budget', 'false');

    // Edit Internet from $100 to $120
    const internetRow = needsCard.locator('.monthly-cost-row').nth(1);
    await expect(internetRow).toContainText('Internet');
    await internetRow.locator('.btn-edit-cost').click();
    await internetRow.locator('.edit-cost-amount').fill('120');
    await internetRow.locator('.btn-save-cost').click();

    await expect(needsCard.locator('.monthly-cat-recurring')).toHaveText('$1620.00');
    await expect(needsCard.locator('.monthly-cat-left')).toHaveText('$380.00');

    // Add over-budget cost to Wants ($1350 > $1200)
    await wantsCard.locator('.monthly-cost-name-input').fill('Travel');
    await wantsCard.locator('.monthly-cost-amount-input').fill('1350');
    await wantsCard.locator('.btn-add-monthly-cost').click();

    await expect(wantsCard).toHaveAttribute('data-over-budget', 'true');
    await expect(wantsCard.locator('.monthly-cat-left')).toHaveText('-$150.00');
    await expect(wantsCard).toContainText('Over budget by $150.00');

    // Overview totals: Total Left = $380 + (-$150) = $230.00 (Unallocated $800 kept separate)
    await expect(page.locator('#monthly-total-left')).toHaveText('$230.00');
    await expect(page.locator('#monthly-total-allocated')).toHaveText('$3200.00');
    await expect(page.locator('#monthly-total-recurring')).toHaveText('$2970.00');
    await expect(page.locator('#monthly-overview-unallocated-value')).toHaveText('$800.00');

    // Delete Travel cost and verify Wants returns to under-budget
    await wantsCard.locator('.monthly-cost-row .btn-delete-cost').click();
    await expect(wantsCard).toHaveAttribute('data-over-budget', 'false');
    await expect(wantsCard.locator('.monthly-cat-left')).toHaveText('$1200.00');
    await expect(page.locator('#monthly-total-left')).toHaveText('$1580.00');
  });

  test('reorders slim collapsed monthly categories via drag handle without expanding and persists across reload', async ({ page }) => {
    await page.click('#btn-mode-monthly');
    await page.fill('#monthly-income-input', '3000');

    await addMonthlyCategoryViaUI(page, 'Housing', '50');
    await addMonthlyCategoryViaUI(page, 'Savings', '20');
    await addMonthlyCategoryViaUI(page, 'Fun', '30');

    // Reload so all cards are slim & collapsed
    await page.reload();
    await page.click('#btn-mode-monthly');

    const firstCard = page.locator('.monthly-category-card').nth(0);
    const lastCard = page.locator('.monthly-category-card').nth(2);

    await firstCard.scrollIntoViewIfNeeded();
    const handle = firstCard.locator('.drag-handle');
    const handleBox = await handle.boundingBox();
    const lastBox = await lastCard.boundingBox();

    await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2 + 12, { steps: 3 });
    await expect(firstCard).toHaveClass(/is-dragging/);

    await page.mouse.move(
      handleBox.x + handleBox.width / 2,
      lastBox.y + lastBox.height - 5,
      { steps: 10 }
    );
    await page.mouse.up();
    await expect(firstCard).not.toHaveClass(/is-dragging/);

    // Dragging must not expand the card
    await expect(firstCard.locator('.monthly-category-header')).toHaveAttribute('aria-expanded', 'false');

    const namesAfterDrag = await page.locator('.monthly-category-card .monthly-cat-name').allTextContents();
    expect(namesAfterDrag).toEqual(['Savings', 'Fun', 'Housing']);

    await page.reload();
    await page.click('#btn-mode-monthly');
    const namesAfterReload = await page.locator('.monthly-category-card .monthly-cat-name').allTextContents();
    expect(namesAfterReload).toEqual(['Savings', 'Fun', 'Housing']);
  });

  test('persists pocketpop_monthly schema cleanly without expansion state or derived metrics', async ({ page }) => {
    await page.click('#btn-mode-monthly');
    await page.fill('#monthly-income-input', '2500');
    await addMonthlyCategoryViaUI(page, 'Bills', '40');
    const card = page.locator('.monthly-category-card').first();
    await card.locator('.monthly-cost-name-input').fill('Phone');
    await card.locator('.monthly-cost-amount-input').fill('65');
    await card.locator('.btn-add-monthly-cost').click();

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pocketpop_monthly')));
    expect(Object.keys(stored).sort()).toEqual(['categories', 'income']);
    expect(stored.income).toBe(2500);
    expect(stored.categories).toHaveLength(1);
    expect(Object.keys(stored.categories[0]).sort()).toEqual(['costs', 'id', 'name', 'percentage']);
    expect(Object.keys(stored.categories[0].costs[0]).sort()).toEqual(['amount', 'id', 'name']);
  });

  test('isolates Reset Monthly Plan and Daily Reset Budget', async ({ page }) => {
    await page.click('#btn-mode-monthly');
    await page.fill('#monthly-income-input', '6000');
    await addMonthlyCategoryViaUI(page, 'Housing', '50');
    await page.locator('.monthly-cost-name-input').fill('Rent');
    await page.locator('.monthly-cost-amount-input').fill('2000');
    await page.locator('.btn-add-monthly-cost').click();

    // Daily Reset Budget leaves pocketpop_monthly untouched
    await page.click('#btn-mode-daily');
    await expect(page.locator('#balance-display')).toHaveText('$18.00');
    await page.click('#btn-menu');
    await page.click('#btn-reset');
    await page.click('#btn-confirm-yes');
    await page.click('#btn-done-overview');
    await expect(page.locator('#balance-display')).toHaveText('$30.00');

    const monthlyAfterDailyReset = await page.evaluate(() => JSON.parse(localStorage.getItem('pocketpop_monthly')));
    expect(monthlyAfterDailyReset.income).toBe(6000);
    expect(monthlyAfterDailyReset.categories).toHaveLength(1);

    await page.fill('#tx-amount', '10');
    await page.fill('#tx-desc', 'Coffee');
    await page.click('#btn-spend');
    await expect(page.locator('#balance-display')).toHaveText('$20.00');

    // Reset Monthly Plan clears only pocketpop_monthly
    await page.click('#btn-mode-monthly');
    await page.click('#btn-monthly-reset');
    await expect(page.locator('#modal-confirm')).not.toHaveClass(/opacity-0/);
    await page.click('#btn-confirm-yes');

    await expect(page.locator('#monthly-income-input')).toHaveValue('');
    await expect(page.locator('#monthly-empty-state')).toBeVisible();
    await expect(page.locator('#monthly-total-left')).toHaveText('$0.00');

    const monthlyAfterReset = await page.evaluate(() => JSON.parse(localStorage.getItem('pocketpop_monthly')));
    expect(monthlyAfterReset).toEqual({ income: 0, categories: [] });

    await page.click('#btn-mode-daily');
    await expect(page.locator('#balance-display')).toHaveText('$20.00');
    const dailyAfterMonthlyReset = await page.evaluate(() => JSON.parse(localStorage.getItem('pocketpop_data')));
    expect(dailyAfterMonthlyReset.categories[0].balance).toBe(20);
    expect(dailyAfterMonthlyReset.categories[0].transactions).toHaveLength(1);
  });
});
