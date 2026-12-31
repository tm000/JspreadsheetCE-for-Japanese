// READMEの「オプション設定」
const { test, expect, createSheet, pressOutside } = require('./support/helpers');

const data = [['東京', ''], ['', '']];

test('既定の見た目: 背景色・文字色・文字の位置', async ({ page }) => {
	const sheet = await createSheet(page, { data });
	await sheet.startEdit('A1');
	await expect(sheet.editor).toHaveCSS('background-color', 'rgba(204, 204, 204, 0.4)');
	await expect(sheet.editor).toHaveCSS('color', 'rgb(68, 68, 68)');
	await expect(sheet.editor).toHaveCSS('text-align', 'center');
	await expect(sheet.editor).toHaveCSS('align-content', 'center');
});

test('activeCellBackColor と editFontColor で色を変えられる', async ({ page }) => {
	const sheet = await createSheet(page, { data, options: { activeCellBackColor: '#FF0000', editFontColor: '#0000FF' } });
	await sheet.startEdit('A1');
	await expect(sheet.editor).toHaveCSS('background-color', 'rgb(255, 0, 0)');
	await expect(sheet.editor).toHaveCSS('color', 'rgb(0, 0, 255)');
});

for (const align of ['start', 'center', 'end']) {
	test(`editorTextAlign と editorVerticalAlign: ${align}`, async ({ page }) => {
		const rows = [...data, ...Array(6).fill(['', ''])];
		const sheet = await createSheet(page, { data: rows, options: { editorTextAlign: align, editorVerticalAlign: align } });
		await sheet.startEdit('A1');
		await expect(sheet.editor).toHaveCSS('text-align', align);
		await expect(sheet.editor).toHaveCSS('align-content', align);

		// 空のセルでは文字カーソルを置くための箱の位置で決まる
		// 離れたセルを押す。すぐ隣だと、iPhoneでは長押しのあとに出るメニューが邪魔をする
		await sheet.click('B8');
		await sheet.startEdit('B1');
		const ratio = await sheet.editor.evaluate((editor) => {
			const outer = editor.getBoundingClientRect();
			const inner = editor.firstElementChild.getBoundingClientRect();
			return (inner.left + inner.width / 2 - outer.left) / outer.width;
		});
		expect(ratio).toBeGreaterThanOrEqual({ start: 0, center: 0.4, end: 0.8 }[align]);
		expect(ratio).toBeLessThanOrEqual({ start: 0.2, center: 0.6, end: 1 }[align]);
	});
}

test.describe('pressSpaceToEdit', () => {
	test('false（既定）: Spaceを押すと空白が入力される', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		await page.keyboard.press('Space');
		expect(await sheet.isEditing()).toBe(true);
		await page.keyboard.type('a');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', ' a');
	});

	test('true: Spaceを押すと空白を入れずに編集が始まる', async ({ page }) => {
		const sheet = await createSheet(page, { options: { pressSpaceToEdit: true } });
		await sheet.click('A1');
		await page.keyboard.press('Space');
		expect(await sheet.isEditing()).toBe(true);
		await page.keyboard.type('a');
		await page.keyboard.press('Space');
		await page.keyboard.type('b');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', 'a b');
	});
});

test.describe('hideSelection', () => {
	test('true（既定）: 表の外をクリックすると選択が消える', async ({ page }) => {
		const sheet = await createSheet(page, { data });
		await sheet.click('A1');
		await expect(sheet.cell('A1')).toHaveClass(/highlight/);
		await pressOutside(page);
		await expect(sheet.cell('A1')).not.toHaveClass(/highlight/);
		await expect(sheet.editor).toBeHidden();
	});

	test('false: 表の外をクリックしても選択が残り、戻って入力できる @pc', async ({ page }) => {
		const sheet = await createSheet(page, { data, options: { hideSelection: false } });
		await sheet.click('A1');
		await pressOutside(page);
		await expect(sheet.cell('A1')).toHaveClass(/highlight/);
		await expect(sheet.editor).toBeVisible();
		await sheet.click('B2');
		await expect(sheet.cell('A1')).not.toHaveClass(/highlight/);
		await page.keyboard.type('back');
		await page.keyboard.press('Enter');
		await sheet.expectValue('B2', 'back');
	});
});
