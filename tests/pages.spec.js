// リポジトリに入っているページがそのまま動くか
const { test, expect, pressElement } = require('./support/helpers');

test('sample.html が開き、入力できる @pc', async ({ page }) => {
	// CDNを読む部分だけを手元のnode_modulesに置き換えたもの（support/server.js）
	await page.goto('/sample.local.html');

	const value = (name) => page.evaluate((n) => jspreadsheet.spreadsheet[0].worksheets[0].getValue(n), name);
	const type = async (x, y, text) => {
		const cell = page.locator('.jss_container').first().locator(`tbody td[data-x="${x}"][data-y="${y}"]`);
		const box = await cell.boundingBox();
		await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
		await expect(page.locator('#editor')).toBeFocused();
		await page.keyboard.type(text);
		await page.keyboard.press('Enter');
	};

	await type(1, 2, 'sample');
	expect(await value('B3')).toBe('sample');
});

test('手で確かめるためのページ（manual.html）が開き、入力できる', async ({ page }) => {
	await page.goto('/tests/manual.html');
	const cell = page.locator('tbody td[data-x="1"][data-y="1"]');
	await pressElement(page, cell);
	await expect(page.locator('#editor')).toBeFocused();
	await page.keyboard.type('abc');
	await page.keyboard.press('Enter');
	await expect(cell).toHaveText('abc');
	await expect(page.locator('#log')).toContainText('keydown');
});
