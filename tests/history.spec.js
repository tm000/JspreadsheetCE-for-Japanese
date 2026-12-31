// 元に戻す（Ctrl+Z）とやり直し（Ctrl+Y）
const { test, expect, createSheet } = require('./support/helpers');

const undo = (page) => page.keyboard.press('ControlOrMeta+z');
const redo = (page) => page.keyboard.press('ControlOrMeta+y');

test('入力を元に戻し、やり直せる @pc', async ({ page }) => {
	const sheet = await createSheet(page, { data: [['元', ''], ['', '']] });
	await sheet.click('A1');
	await page.keyboard.type('new');
	await page.keyboard.press('Enter');
	await sheet.expectValue('A1', 'new');
	await undo(page);
	await sheet.expectValue('A1', '元');
	await redo(page);
	await sheet.expectValue('A1', 'new');
	await sheet.expectSelected('A1');
});

test('元に戻したあと、セルをクリックし直せば入力できる @pc', async ({ page }) => {
	const sheet = await createSheet(page);
	await sheet.click('B2');
	await page.keyboard.type('one');
	await page.keyboard.press('Enter');
	await undo(page);
	await sheet.expectValue('B2', '');
	await sheet.expectSelected('B2');
	await sheet.click('B2');
	await page.keyboard.type('two');
	await page.keyboard.press('Enter');
	await sheet.expectValue('B2', 'two');
});

test('増えた行を選んだまま元に戻すと、残っている行が選ばれる @pc', async ({ page }) => {
	const sheet = await createSheet(page, { data: [['a', ''], ['b', '']] });
	await sheet.click('A2');
	await page.keyboard.press('Enter');
	await sheet.expectSelected('A3');
	await undo(page);
	await expect(sheet.root.locator('tbody tr')).toHaveCount(2);
	await sheet.expectSelected('A2');
	await sheet.expectEditorOn('A2');
});

test('増えた列を選んだまま元に戻すと、残っている列が選ばれる @pc', async ({ page }) => {
	const sheet = await createSheet(page, { data: [['a', 'b'], ['', '']] });
	await sheet.call('insertColumn', 1, 1, false, [{ width: 100 }]);
	await sheet.click('B1');
	await page.keyboard.press('ArrowRight');
	await sheet.expectSelected('C1');
	await undo(page);
	await expect(sheet.root.locator('tbody tr').first().locator('td')).toHaveCount(3);
	await sheet.expectSelected('B1');
});
