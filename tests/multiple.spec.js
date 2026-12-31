// 1つのスプレッドシートに複数のシート、1つのページに複数のスプレッドシート
const { test, expect, createSpreadsheet, columns, pressElement } = require('./support/helpers');

const empty = () => ({ data: [['', ''], ['', ''], ['', '']], columns: columns(2) });

test.describe('複数のワークシート（タブ）', () => {
	const openTab = async (page, index) => {
		const tab = page.locator('#sheet1 .jtabs-headers > div:not(.jtabs-border)').nth(index);
		await pressElement(page, tab);
		await expect(tab).toHaveClass(/jtabs-selected/);
	};

	test('タブを切り替えながら、それぞれのシートに入力できる', async ({ page }) => {
		const [first, second] = await createSpreadsheet(page, { worksheets: [empty(), empty()], config: { tabs: true } });
		await openTab(page, 0);
		await first.click('A1');
		await first.expectEditorOn('A1');
		await page.keyboard.type('first');
		await page.keyboard.press('Enter');

		await openTab(page, 1);
		await second.click('B2');
		await second.expectEditorOn('B2');
		await page.keyboard.type('second');
		await page.keyboard.press('Enter');

		await openTab(page, 0);
		await first.click('A2');
		await page.keyboard.type('again');
		await page.keyboard.press('Enter');

		await first.expectValue('A1', 'first');
		await first.expectValue('A2', 'again');
		await first.expectValue('B2', '');
		expect(await second.value('B2')).toBe('second');
		expect(await second.value('A2')).toBe('');
	});

	test('入力中にタブを切り替えると保存される', async ({ page }) => {
		const [first, second] = await createSpreadsheet(page, { worksheets: [empty(), empty()], config: { tabs: true } });
		await openTab(page, 0);
		await first.click('A1');
		await page.keyboard.type('abc');
		await openTab(page, 1);
		expect(await first.value('A1')).toBe('abc');
		expect(await second.value('A1')).toBe('');
	});
});

test.describe('1つのページに2つのスプレッドシート', () => {
	test('それぞれに入力でき、オプションも混ざらない', async ({ page }) => {
		const [left] = await createSpreadsheet(page, { id: 'sheet1', worksheets: [empty()], options: { activeCellBackColor: '#FF0000' } });
		const [right] = await createSpreadsheet(page, { id: 'sheet2', worksheets: [empty()], options: { activeCellBackColor: '#0000FF' } });

		await left.click('A1');
		await expect(left.editor).toHaveCSS('background-color', 'rgb(255, 0, 0)');
		await page.keyboard.type('left');
		await page.keyboard.press('Enter');

		await right.click('B2');
		await expect(right.editor).toHaveCSS('background-color', 'rgb(0, 0, 255)');
		await expect(left.editor).toBeHidden();
		await page.keyboard.type('right');
		await page.keyboard.press('Enter');

		await left.expectValue('A1', 'left');
		await left.expectValue('B2', '');
		await right.expectValue('B2', 'right');
		await right.expectValue('A1', '');
	});

	test('片方に入力中、もう片方をクリックすると保存される @pc', async ({ page }) => {
		const [left] = await createSpreadsheet(page, { id: 'sheet1', worksheets: [empty()] });
		const [right] = await createSpreadsheet(page, { id: 'sheet2', worksheets: [empty()] });
		await left.click('A1');
		await page.keyboard.type('abc');
		await right.click('B2');
		await left.expectValue('A1', 'abc');
		await right.expectValue('B2', '');
		await right.expectSelected('B2');
	});

	test('選んでいない方の表をスクロールしても、選んだ方にそのまま入力できる', async ({ page }) => {
		const long = () => ({
			data: Array.from({ length: 40 }, () => ['', '']),
			columns: columns(2), tableOverflow: true, tableHeight: '200px', tableWidth: '300px',
		});
		const [left] = await createSpreadsheet(page, { id: 'sheet1', worksheets: [long()] });
		const [right] = await createSpreadsheet(page, { id: 'sheet2', worksheets: [long()] });
		await left.click('A3');
		await right.click('B2');
		await left.root.locator('.jss_content').evaluate((el) => { el.scrollTop = 100; });
		await right.expectEditorOn('B2');
		await page.keyboard.type('abc');
		await page.keyboard.press('Enter');
		await right.expectValue('B2', 'abc');
	});
});
