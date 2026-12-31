// 日本語入力（IME）
const { test, expect, createSheet } = require('./support/helpers');
const { ChromiumIme, typeWithPseudoIme } = require('./support/ime');

test.describe('簡易版の日本語入力（全ブラウザ）', () => {
	test('編集していない空のセルに日本語を入力できる', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		await typeWithPseudoIme(page, 'あいう');
		expect(await sheet.isEditing()).toBe(true);
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', 'あいう');
		await sheet.expectSelected('A2');
	});

	test('値のあるセルは日本語で置き換わる', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['old', ''], ['', '']] });
		await sheet.click('A1');
		await typeWithPseudoIme(page, '漢字');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', '漢字');
	});

	test('F2で開いた値の末尾に日本語を足せる @pc', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['東京', ''], ['', '']] });
		await sheet.click('A1');
		await page.keyboard.press('F2');
		await typeWithPseudoIme(page, '都');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', '東京都');
	});

	test('IMEパッドのようにキーを押さずに入った文字もEnterで保存される', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		await page.keyboard.insertText('鬱');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', '鬱');
		await sheet.expectSelected('A2');
	});
});

test.describe('変換処理を通す日本語入力（Chrome・Edge・Android）', () => {
	test.skip(({ browserName }) => browserName !== 'chromium' || !!process.env.JCE_SAFARI, '変換処理を外から動かせるのはChrome系のブラウザだけ');

	test('最初の1文字目から変換が始まり、ローマ字が残らない', async ({ page }) => {
		const sheet = await createSheet(page);
		const ime = await ChromiumIme.attach(page);
		await sheet.click('A1');
		await ime.compose(['ｋ', 'か', 'かｎ', 'かん', 'かんｊ', 'かんじ', '漢字']);
		expect(await sheet.isEditing()).toBe(true);
		await expect(sheet.editor).toHaveText('漢字');
		await ime.commit('漢字');
		await sheet.expectValue('A1', '');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', '漢字');
		await sheet.expectSelected('A2');
	});

	test('変換を確定するEnterではセルが移動せず、次のEnterで保存される', async ({ page }) => {
		const sheet = await createSheet(page);
		const ime = await ChromiumIme.attach(page);
		await sheet.click('A1');
		await ime.compose(['あ']);
		await ime.commit('亜');
		await sheet.expectSelected('A1');
		expect(await sheet.isEditing()).toBe(true);
		await page.keyboard.press('Enter');
		await sheet.expectSelected('A2');
		await sheet.expectValue('A1', '亜');
	});

	test('確定したあと、続けて次の変換を始められる', async ({ page }) => {
		const sheet = await createSheet(page);
		const ime = await ChromiumIme.attach(page);
		await sheet.click('A1');
		await ime.compose(['と', 'とう', 'とうきょう', '東京']);
		await ime.commit('東京');
		await ime.compose(['と', '都']);
		await ime.commit('都');
		await page.keyboard.type('123');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', '東京都123');
	});

	test('変換を取り消してEscapeを押すと元の値に戻る @pc', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['元の値', ''], ['', '']] });
		const ime = await ChromiumIme.attach(page);
		await sheet.click('A1');
		await ime.compose(['あ', 'あい']);
		await ime.cancel();
		await page.keyboard.press('Escape');
		await sheet.expectValue('A1', '元の値');
	});

	test('変換中に別のセルをクリックしても入力した文字が残る', async ({ page }) => {
		const sheet = await createSheet(page);
		const ime = await ChromiumIme.attach(page);
		await sheet.click('A1');
		await ime.compose(['あ', 'あい']);
		await sheet.click('B2');
		await sheet.expectValue('A1', 'あい');
		await sheet.expectValue('B2', '');
	});

	test('何行も続けて日本語を入力できる', async ({ page }) => {
		const sheet = await createSheet(page);
		const ime = await ChromiumIme.attach(page);
		await sheet.click('A1');
		for (const [kana, kanji] of [['はる', '春'], ['なつ', '夏'], ['あき', '秋']]) {
			await ime.compose([kana, kanji]);
			await ime.commit(kanji);
			await page.keyboard.press('Enter');
			await sheet.waitForFocus();
		}
		await sheet.expectValue('A1', '春');
		await sheet.expectValue('A2', '夏');
		await sheet.expectValue('A3', '秋');
	});
});
