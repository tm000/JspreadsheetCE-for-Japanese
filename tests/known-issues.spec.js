// まだ直していない不具合。「正しくはこう動くはず」を書いてあり、今は失敗するのが期待どおり。
// 直すとこのファイルのテストが赤くなるので、test.fail を test に変えて普通のテストにする。
const { test, expect, createSheet, createSpreadsheet, columns, pressOutside } = require('./support/helpers');
const { typeWithPseudoIme } = require('./support/ime');

const rows = (n) => Array.from({ length: n }, (_, i) => [`${i + 1}`, '']);

/** 表を縦にスクロールし、スクロールの合図がページに届くまで待つ */
const scrollTo = (sheet, top) => sheet.root.locator('.jss_content').evaluate((el, value) => new Promise((resolve) => {
	el.addEventListener('scroll', () => resolve(), { once: true });
	el.scrollTop = value;
}), top);

test.fail('PageDownで1画面分下へ移る @pc', async ({ page }) => {
	const sheet = await createSheet(page, { data: rows(40), worksheet: { tableOverflow: true, tableHeight: '300px', tableWidth: '300px' } });
	await sheet.click('A1');
	await page.keyboard.press('PageDown');
	expect(await sheet.selected()).not.toBe('A1');
});

test.fail('PageUpで1画面分上へ移る @pc', async ({ page }) => {
	const sheet = await createSheet(page, { data: rows(40) });
	await sheet.click('A15');
	await page.keyboard.press('PageUp');
	expect(await sheet.selected()).not.toBe('A15');
});

test.fail('改行を含む値を編集しても、2行目以降が消えない', async ({ page }) => {
	const sheet = await createSheet(page, { data: [['1行目\n2行目', ''], ['', '']] });
	await sheet.startEdit('A1');
	await page.keyboard.press('Enter');
	expect(await sheet.rawValue('A1')).toBe('1行目\n2行目');
});

test.fail('空白を含む値を編集しても、空白が別の文字（U+00A0）に変わらない', async ({ page }) => {
	const sheet = await createSheet(page, { data: [['a b', ''], ['', '']] });
	await sheet.startEdit('A1');
	await page.keyboard.press('Enter');
	expect(await sheet.rawValue('A1')).toBe('a b');
});

test.fail('利用者が設定した onselection が呼ばれる', async ({ page }) => {
	await page.goto('/tests/support/fixture.html');
	await page.evaluate(() => {
		window.called = 0;
		jspreadsheet(document.getElementById('sheet1'), {
			worksheets: [{ data: [['', '']], columns: [{ type: japaneseCustomEditor.editor }, { type: japaneseCustomEditor.editor }] }],
			onselection: () => { window.called++; },
			plugins: { jcePlugin: japaneseCustomEditor.plugin() },
		});
	});
	await page.waitForTimeout(300);
	await page.locator('#sheet1 tbody td[data-x="0"]').click();
	expect(await page.evaluate(() => window.called)).toBeGreaterThan(0);
});

test.fail('表の外をクリックしたあとに表をスクロールしてもエラーにならない', async ({ page, pageErrors }) => {
	const sheet = await createSheet(page, { data: rows(40), worksheet: { tableOverflow: true, tableHeight: '300px', tableWidth: '300px' } });
	await sheet.click('A1');
	await pressOutside(page);
	await expect(sheet.cell('A1')).not.toHaveClass(/highlight/); // 選択が消えるまで待つ
	await scrollTo(sheet, 100);
	await page.waitForTimeout(500);
	expect(pageErrors).toEqual([]);
});

test.fail('元に戻した（Ctrl+Z）直後に、そのまま入力できる @pc', async ({ page }) => {
	const sheet = await createSheet(page);
	await sheet.click('B2');
	await page.keyboard.type('one');
	await page.keyboard.press('Enter');
	await page.keyboard.press('ControlOrMeta+z');
	await sheet.expectSelected('B2');
	await sheet.waitForFocus();
	await page.keyboard.type('two');
	await page.keyboard.press('Enter');
	expect(await sheet.value('B2')).toBe('two');
});

test.fail('hideSelectionがfalseの表が2つあるとき、選んでいない方をスクロールしても入力先が変わらない', async ({ page }) => {
	const long = () => ({ data: rows(40), columns: columns(2), tableOverflow: true, tableHeight: '200px', tableWidth: '300px' });
	const [left] = await createSpreadsheet(page, { id: 'sheet1', worksheets: [long()], options: { hideSelection: false } });
	const [right] = await createSpreadsheet(page, { id: 'sheet2', worksheets: [long()], options: { hideSelection: false } });
	await left.click('A3');
	await right.click('B2');
	await scrollTo(left, 60);
	await page.waitForTimeout(500);
	await page.keyboard.type('abc');
	await page.keyboard.press('Enter');
	expect(await right.value('B2')).toBe('abc');
});

test.fail('値を消したあと矢印キーで動いても、やり直しで正しいセルが選ばれる（READMEの既存バグ5） @pc', async ({ page }) => {
	const sheet = await createSheet(page, { data: [['a', ''], ['b', ''], ['c', '']] });
	await sheet.click('A1');
	await page.keyboard.press('Delete');
	await page.keyboard.press('ArrowDown');
	await sheet.expectSelected('A2');
	await page.keyboard.press('ControlOrMeta+z');
	await page.keyboard.press('ControlOrMeta+y');
	expect(await sheet.selected()).toBe('A1');
});

test.fail('入力中に表の外をタップしても、入力した文字が消えない @phone', async ({ page }) => {
	const sheet = await createSheet(page);
	await sheet.click('B1');
	await typeWithPseudoIme(page, '大阪');
	await pressOutside(page);
	await sheet.waitForFocus();
	expect(await sheet.value('B1')).toBe('大阪');
});

test.fail('入力中に別のスプレッドシートをタップしても、入力した文字が消えない @phone', async ({ page }) => {
	const [top] = await createSpreadsheet(page, { id: 'sheet1', worksheets: [{ data: [['', '']], columns: columns(2) }] });
	const [bottom] = await createSpreadsheet(page, { id: 'sheet2', worksheets: [{ data: [['', '']], columns: columns(2) }] });
	await top.click('A1');
	await typeWithPseudoIme(page, '大阪');
	await bottom.click('B1');
	expect(await top.value('A1')).toBe('大阪');
});

test.fail('hideSelectionがfalseのとき、表の外をタップしても選択が残る @phone', async ({ page }) => {
	const sheet = await createSheet(page, { options: { hideSelection: false } });
	await sheet.click('A1');
	await pressOutside(page);
	await sheet.waitForFocus();
	expect(await sheet.selected()).toBe('A1');
});
