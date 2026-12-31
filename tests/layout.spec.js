// エディタがいつも選択中のセルに重なっているか
const { test, expect, createSheet } = require('./support/helpers');

const big = Array.from({ length: 40 }, (_, y) => Array.from({ length: 10 }, (_, x) => `${x}-${y}`));
const scrollable = { tableOverflow: true, tableHeight: '300px', tableWidth: '340px' };

const scrollTo = (sheet, left, top) => sheet.root.locator('.jss_content').evaluate((el, [l, t]) => {
	el.scrollLeft = l;
	el.scrollTop = t;
}, [left, top]);

test('選んだセルにエディタが重なる', async ({ page }) => {
	const sheet = await createSheet(page);
	for (const name of ['A1', 'C5', 'B3']) {
		await sheet.click(name);
		await sheet.expectEditorOn(name);
	}
});

test('縦と横にスクロールしても重なったまま', async ({ page }) => {
	const sheet = await createSheet(page, { data: big, worksheet: scrollable });
	await sheet.click('C5');
	await sheet.expectEditorOn('C5');
	await scrollTo(sheet, 0, 60);
	await sheet.expectEditorOn('C5');
	await scrollTo(sheet, 120, 60);
	await sheet.expectEditorOn('C5');
});

test('スクロールした先のセルに入力できる', async ({ page }) => {
	const sheet = await createSheet(page, { data: big, worksheet: scrollable });
	await scrollTo(sheet, 300, 400);
	await sheet.click('F20');
	await sheet.expectEditorOn('F20');
	await page.keyboard.type('abc');
	await page.keyboard.press('Enter');
	await sheet.expectValue('F20', 'abc');
	await sheet.expectSelected('F21');
});

test('列を固定（freezeColumns）していても重なる', async ({ page }) => {
	const sheet = await createSheet(page, { data: big, worksheet: { ...scrollable, freezeColumns: 2 } });
	await sheet.click('C3');
	await sheet.expectEditorOn('C3');
	await scrollTo(sheet, 60, 0);
	await sheet.expectEditorOn('C3');
});

test('ページ自体をスクロールしていても重なる', async ({ page }) => {
	const sheet = await createSheet(page, { data: big });
	await page.evaluate(() => window.scrollTo(0, 400));
	await sheet.click('B20');
	await sheet.expectEditorOn('B20');
});

test('列の幅と行の高さをマウスで変えると、エディタの大きさも変わる @pc', async ({ page }) => {
	const sheet = await createSheet(page);
	await sheet.click('A1');

	// 見出しの右端と、行番号の下端をつかんで、dx・dy だけ動かす。
	// Safariではまれにドラッグが途切れるので、狙った大きさになるまでやり直す
	const drag = async (handle, dx, dy, enough) => {
		await expect(async () => {
			const box = await handle.boundingBox();
			const x = dx ? box.x + box.width - 2 : box.x + box.width / 2;
			const y = dy ? box.y + box.height - 2 : box.y + box.height / 2;
			await page.mouse.move(x, y);
			await page.mouse.down();
			await page.mouse.move(x + dx, y + dy, { steps: 5 });
			await page.mouse.move(x + dx + Math.sign(dx), y + dy + Math.sign(dy));
			await sheet.expectEditorOn('A1'); // ドラッグの途中でも付いてくる
			await page.mouse.up();
			expect(enough(await sheet.cell('A1').boundingBox())).toBe(true);
		}).toPass({ timeout: 20_000 });
		await sheet.expectEditorOn('A1');
	};
	await drag(sheet.root.locator('thead td[data-x="0"]'), 60, 0, (cell) => cell.width > 150);
	await drag(sheet.root.locator('tbody td.jss_row').first(), 0, 30, (cell) => cell.height > 45);
});

test('プログラムから列の幅と行の高さを変えても重なる', async ({ page }) => {
	const sheet = await createSheet(page);
	await sheet.click('B2');
	await sheet.call('setWidth', 1, 200);
	await sheet.expectEditorOn('B2');
	await sheet.call('setHeight', 1, 60);
	await sheet.expectEditorOn('B2');
});
