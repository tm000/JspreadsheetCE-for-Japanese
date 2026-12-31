// コピー・切り取り・貼り付け。本物のクリップボードを使う
const { test, expect, createSheet } = require('./support/helpers');

const copy = (page) => page.keyboard.press('ControlOrMeta+c');
const paste = (page) => page.keyboard.press('ControlOrMeta+v');
const cut = (page) => page.keyboard.press('ControlOrMeta+x');

/** 表の外の欄に入れた文字をクリップボードに入れる（Excelなど別のアプリからのコピーの代わり） */
async function copyFromOutside(page, text) {
	await page.locator('#outside').click();
	await page.locator('#outside').fill(text);
	await page.locator('#outside').press('ControlOrMeta+a');
	await copy(page);
}

/** クリップボードの中身を表の外の欄に貼り付けて読む */
async function readClipboard(page) {
	await page.locator('#outside').click();
	await page.locator('#outside').fill('');
	await paste(page);
	return page.locator('#outside').inputValue();
}

test('日本語のセルをコピーして別のセルに貼り付ける @pc', async ({ page }) => {
	const sheet = await createSheet(page, { data: [['東京', ''], ['', '']] });
	await sheet.click('A1');
	await copy(page);
	await sheet.click('B2');
	await paste(page);
	await sheet.expectValue('B2', '東京');
	await sheet.expectValue('A1', '東京');
});

test('範囲をコピーして貼り付ける @pc', async ({ page }) => {
	const sheet = await createSheet(page, { data: [['1', '2', '', ''], ['3', '4', '', ''], ['', '', '', '']] });
	await sheet.drag('A1', 'B2');
	await copy(page);
	await sheet.click('C2');
	await paste(page);
	await sheet.expectValue('C2', '1');
	await sheet.expectValue('D2', '2');
	await sheet.expectValue('C3', '3');
	await sheet.expectValue('D3', '4');
});

test('切り取って貼り付けると元のセルは空になる @pc', async ({ page }) => {
	const sheet = await createSheet(page, { data: [['東京', ''], ['', '']] });
	await sheet.click('A1');
	await cut(page);
	await sheet.expectValue('A1', '');
	await sheet.click('B2');
	await paste(page);
	await sheet.expectValue('B2', '東京');
});

test.describe('空白セルを含むコピー（READMEの既存バグ1〜3の対策） @pc', () => {
	test('1. 空白セルを1つだけコピーして貼り付けると、貼り付け先が空になる', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['', '残る?'], ['', '']] });
		await copyFromOutside(page, '前にコピーした文字');
		await sheet.click('A1');
		await copy(page);
		await sheet.click('B1');
		await paste(page);
		await sheet.expectValue('B1', '');
	});

	test('2. 列の最後が空白セルの範囲を貼り付けると、最後の空白も貼り付く', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['1', 'a'], ['2', 'b'], ['', 'c'], ['', 'd'], ['', 'e']] });
		await sheet.drag('A1', 'A4');
		await copy(page);
		await sheet.click('B1');
		await paste(page);
		await sheet.expectValue('B1', '1');
		await sheet.expectValue('B2', '2');
		await sheet.expectValue('B3', '');
		await sheet.expectValue('B4', '');
		await sheet.expectValue('B5', 'e');
	});

	test('3. 右端が空白セルの範囲を貼り付けても、余計な文字が入らない', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['1', '', 'a', 'b'], ['2', '', 'c', 'd']] });
		await sheet.drag('A1', 'B2');
		await copy(page);
		await sheet.click('C1');
		await paste(page);
		await sheet.expectValue('C1', '1');
		await sheet.expectValue('D1', '');
		await sheet.expectValue('C2', '2');
		await sheet.expectValue('D2', '');
	});
});

test('HTMLの記号を含む値が、そのままの文字でコピーされる @pc', async ({ page }) => {
	const value = '<b>太字</b> & ©';
	const sheet = await createSheet(page, { data: [['', ''], ['', '']] });
	await sheet.call('setValue', 'A1', value);
	await sheet.click('A1');
	await copy(page);
	await sheet.click('B1');
	await paste(page);
	await sheet.expectValue('B1', value);
	expect((await readClipboard(page)).replaceAll('\u00a0', ' ').trim()).toBe(value);
});

test('別のアプリからコピーした表（タブ区切り）を貼り付ける @pc', async ({ page }) => {
	const sheet = await createSheet(page);
	await copyFromOutside(page, '商品\t価格\n靴\t5000');
	await sheet.click('A2');
	await paste(page);
	await sheet.expectValue('A2', '商品');
	await sheet.expectValue('B2', '価格');
	await sheet.expectValue('A3', '靴');
	await sheet.expectValue('B3', '5000');
});

test('編集中の貼り付けは、文字の途中に入る @pc', async ({ page }) => {
	const sheet = await createSheet(page, { data: [['東京', ''], ['', '']] });
	await copyFromOutside(page, '都');
	await sheet.click('A1');
	await page.keyboard.press('F2');
	await paste(page);
	await page.keyboard.press('Enter');
	await sheet.expectValue('A1', '東京都');
});
