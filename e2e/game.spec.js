const { test, expect } = require('@playwright/test');
const L = require('../logic.js');

test.beforeEach(async ({ page }) => {
    // The shipped config.js may point at the real leaderboard; tests must never read or write it.
    await page.route('**/config.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: "window.MINEHUNT_CONFIG = { leaderboardApiUrl: '' };"
    }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => msg.type() === 'error' && errors.push(msg.text()));
    test.info().errors = errors;
});

test.afterEach(() => {
    expect(test.info().errors).toEqual([]);
});

async function clickCell(page, index, cols, rows, options = {}) {
    const box = await page.locator('#board').boundingBox();
    const x = box.x + (index % cols + 0.5) / cols * box.width;
    const y = box.y + (Math.floor(index / cols) + 0.5) / rows * box.height;
    await page.mouse.click(x, y, options);
}

test('deals a normal board: 81 covered tiles, 10 mines, v1 shell cache', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.tile')).toHaveCount(81);
    await expect(page.locator('.tile.revealed')).toHaveCount(0);
    await expect(page.locator('#mineCounter')).toHaveText('10');
    await expect(page.locator('#flagCount')).toHaveText('0');
    await expect(page.locator('#time')).toHaveText('0:00');
    const sw = await page.evaluate(async () => (await fetch('sw.js')).text());
    expect(sw).toContain("'minehunt-v3'");
    expect(sw).toContain('apple-touch-icon.png');
});

test('first tap is safe and opens an area; flag mode places flags', async ({ page }) => {
    await page.goto('/');
    await clickCell(page, 40, 9, 9); // center
    await expect.poll(async () => page.locator('.tile.revealed').count()).toBeGreaterThan(1);
    await expect(page.locator('.tile.exploded')).toHaveCount(0);
    // Flag mode: tap a covered corner cell.
    await page.locator('#flagModeBtn').click();
    await expect(page.locator('#flagModeBtn')).toHaveAttribute('aria-pressed', 'true');
    const covered = await page.locator('.tile:not(.revealed)').first()
        .evaluate(el => Number(el.dataset.index));
    await clickCell(page, covered, 9, 9);
    await expect(page.locator('#flagCount')).toHaveText('1');
    await expect(page.locator('#mineCounter')).toHaveText('9');
    await clickCell(page, covered, 9, 9); // unflag
    await expect(page.locator('#flagCount')).toHaveText('0');
    await expect(page.locator('#mineCounter')).toHaveText('10');
});

test('hard mode redeals 12x14 with 32 mines', async ({ page }) => {
    await page.goto('/');
    await page.locator('.mode-btn[data-mode="hard"]').click();
    await expect(page.locator('.tile')).toHaveCount(168);
    await expect(page.locator('#mineCounter')).toHaveText('32');
    await clickCell(page, 6 * 12 + 6, 12, 14);
    await expect.poll(async () => page.locator('.tile.revealed').count()).toBeGreaterThan(1);
    await expect(page.locator('.tile.exploded')).toHaveCount(0);
});

test('seeded save restores after reload; last reveal wins and records', async ({ page }) => {
    // Build a real board and a save one safe reveal from winning.
    const mines = L.placeMines('normal', 40, L.mulberry32(2026));
    const counts = L.computeCounts(9, 9, mines);
    const allSafe = Array.from({ length: 81 }, (_, i) => i).filter(i => !mines.includes(i));
    // Leave one numbered cell covered so the final tap reveals exactly it.
    const lastCell = allSafe.find(i => counts[i] > 0);
    const revealed = allSafe.filter(i => i !== lastCell);
    const save = {
        version: 1, mode: 'normal', mines, revealed,
        flagged: mines.slice(), status: 'playing', elapsed: 37
    };
    await page.goto('/');
    await page.evaluate(s => localStorage.setItem('minehunt-save', JSON.stringify(s)), save);
    await page.reload();
    await expect(page.locator('.tile.revealed')).toHaveCount(revealed.length);
    await expect(page.locator('#flagCount')).toHaveText('10');
    await expect(page.locator('#mineCounter')).toHaveText('0');
    await expect(page.locator('#time')).toHaveText('0:37');

    await clickCell(page, lastCell, 9, 9);
    await expect(page.locator('#leaderboardScreen')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('#resultTitle')).toHaveText('Cleared!');
    await page.locator('#playerName').fill('테스터');
    await page.locator('#nameForm button[type="submit"]').click();
    await expect(page.locator('#leaderboardEntries')).toContainText('테스터');
    await expect(page.locator('#leaderboardEntries')).toContainText('0:37');
});

test('records screen, language toggle, and how-to-play dialog', async ({ page }) => {
    await page.goto('/');
    await page.locator('#recordsBtn').click();
    await expect(page.locator('#leaderboardScreen')).toBeVisible();
    await page.locator('#continueBtn').click();
    await expect(page.locator('#gameScreen')).toBeVisible();
    await page.locator('.lang-btn[data-lang="ko"]').first().click();
    await expect(page.locator('.mode-btn[data-mode="normal"]')).toHaveText('보통');
    await expect(page.locator('#newGameBtn2')).toHaveText('새 게임');
    await page.locator('[data-action="howToPlay"]').first().click();
    await expect(page.locator('#howToPlayDialog')).toBeVisible();
    await expect(page.locator('#howToPlayDialog')).toContainText('첫 탭은 항상 안전');
    await page.locator('#howToPlayClose').click();
    await expect(page.locator('#howToPlayDialog')).toBeHidden();
});
