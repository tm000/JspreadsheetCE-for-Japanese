// リポジトリに入っているページがそのまま動くか
const { test, expect } = require('./support/helpers');

test('sample.html が開き、入力できる @pc', async ({ page }) => {
	// sample.html はCDNを読みにいくので、同じファイルを手元のnode_modulesから返す
	const local = {
		'https://bossanova.uk/jspreadsheet/v5/jspreadsheet.js': 'node_modules/jspreadsheet-ce/dist/index.js',
		'https://bossanova.uk/jspreadsheet/v5/jspreadsheet.css': 'node_modules/jspreadsheet-ce/dist/jspreadsheet.css',
		'https://jsuites.net/v5/jsuites.js': 'node_modules/jsuites/dist/jsuites.js',
		'https://jsuites.net/v5/jsuites.css': 'node_modules/jsuites/dist/jsuites.css',
	};
	await page.route(/^https:/, (route) => {
		const path = local[route.request().url()];
		return path ? route.fulfill({ path }) : route.fulfill({ contentType: 'text/css', body: '' });
	});
	await page.goto('/sample.html');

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
	await cell.click();
	await expect(page.locator('#editor')).toBeFocused();
	await page.keyboard.type('abc');
	await page.keyboard.press('Enter');
	await expect(cell).toHaveText('abc');
	await expect(page.locator('#log')).toContainText('keydown');
});
