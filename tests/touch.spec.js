// スマートフォンのタッチ操作
const { test, expect, createSheet, longPress } = require('./support/helpers');
const { typeWithPseudoIme } = require('./support/ime');

const data = [['東京', ''], ['', ''], ['', '']];

test.describe('タッチ操作 @phone', () => {
	test('タップするとセルが選ばれるだけで、編集は始まらない', async ({ page }) => {
		const sheet = await createSheet(page, { data });
		await sheet.click('B2');
		await sheet.expectSelected('B2');
		await sheet.expectEditorOn('B2');
		await page.waitForTimeout(700);
		expect(await sheet.isEditing()).toBe(false);
	});

	test('タップして日本語を入力し、改行キーで保存する', async ({ page }) => {
		const sheet = await createSheet(page, { data });
		await sheet.click('B1');
		await typeWithPseudoIme(page, '大阪');
		await page.keyboard.press('Enter');
		await sheet.expectValue('B1', '大阪');
		await sheet.expectSelected('B2');
	});

	test('長押しすると、今の値が入ったまま編集が始まる', async ({ page }) => {
		const sheet = await createSheet(page, { data });
		await longPress(page, sheet.cell('A1'));
		expect(await sheet.isEditing()).toBe(true);
		await expect(sheet.editor).toHaveText('東京');
		await expect(sheet.editor).toBeFocused();
	});

	test('選択済みのセルを長押ししても編集が始まる', async ({ page }) => {
		const sheet = await createSheet(page, { data });
		await sheet.click('A1');
		await sheet.expectEditorOn('A1');
		await longPress(page, sheet.editor);
		expect(await sheet.isEditing()).toBe(true);
		await expect(sheet.editor).toHaveText('東京');
	});

	test('長押しで開いた空のセルに日本語を入力し、別のセルをタップすると保存される', async ({ page }) => {
		test.skip(process.env.JCE_SAFARI === 'ios', 'iPhoneシミュレータでは、長押しのあとに文字の入る場所が決まらず、自動では入力できない');
		const sheet = await createSheet(page, { data });
		await longPress(page, sheet.cell('B1'));
		expect(await sheet.isEditing()).toBe(true);
		await typeWithPseudoIme(page, '大阪');
		await sheet.click('B3');
		await sheet.expectValue('B1', '大阪');
		await sheet.expectValue('B3', '');
	});

	test('画面を横向きにしてもエディタが重なる', async ({ page }) => {
		test.skip(process.env.JCE_SAFARI === 'ios', 'iPhoneシミュレータのSafariは、テストから回転できない');
		const sheet = await createSheet(page, { data });
		await sheet.click('B2');
		if (page.rotate) {
			await page.rotate();
		} else {
			const { width, height } = page.viewportSize();
			await page.setViewportSize({ width: height, height: width });
		}
		await sheet.expectEditorOn('B2');
	});
});
