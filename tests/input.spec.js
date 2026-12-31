// キーボードとマウスによる入力
const { test, expect, createSheet, pressOutside } = require('./support/helpers');

test.describe('セルを選んでそのまま入力する', () => {
	test('空のセルに入力してEnterで保存し、下のセルへ移る', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('B2');
		await page.keyboard.type('abc');
		await page.keyboard.press('Enter');
		await sheet.expectValue('B2', 'abc');
		await sheet.expectSelected('B3');
		expect(await sheet.isEditing()).toBe(false);
	});

	test('値のあるセルは入力した文字で置き換わる', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['古い値', ''], ['', '']] });
		await sheet.click('A1');
		await page.keyboard.type('new');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', 'new');
	});

	for (const text of ['2026', '-5.5', '@user', '(a/b)', '[x];y', '+81', 'A&B', '<b>']) {
		test(`数字や記号から始まる値を入力できる: ${text}`, async ({ page }) => {
			const sheet = await createSheet(page);
			await sheet.click('A1');
			await page.keyboard.type(text);
			await page.keyboard.press('Enter');
			await sheet.expectValue('A1', text);
		});
	}

	test('文字の途中に空白を入れられる', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		await page.keyboard.type('a b c');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', 'a b c');
	});

	test('続けて何行も入力できる', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		for (const text of ['one', 'two', 'three']) {
			await page.keyboard.type(text);
			await page.keyboard.press('Enter');
			await sheet.waitForFocus();
		}
		await sheet.expectValue('A1', 'one');
		await sheet.expectValue('A2', 'two');
		await sheet.expectValue('A3', 'three');
		await sheet.expectSelected('A4');
	});
});

test.describe('入力の確定と取り消し', () => {
	test('Tabで保存して右のセルへ移る @pc', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		await page.keyboard.type('abc');
		await page.keyboard.press('Tab');
		await sheet.expectValue('A1', 'abc');
		await sheet.expectSelected('B1');
	});

	test('Shift+Enterで保存して上へ、Shift+Tabで保存して左へ移る @pc', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('B2');
		await page.keyboard.type('up');
		await page.keyboard.press('Shift+Enter');
		await sheet.expectValue('B2', 'up');
		await sheet.expectSelected('B1');
		await sheet.waitForFocus();
		await page.keyboard.type('left');
		await page.keyboard.press('Shift+Tab');
		await sheet.expectValue('B1', 'left');
		await sheet.expectSelected('A1');
	});

	test('Escapeで入力を取り消し、元の値に戻る @pc', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['元の値', ''], ['', '']] });
		await sheet.click('A1');
		await page.keyboard.type('abc');
		await page.keyboard.press('Escape');
		expect(await sheet.isEditing()).toBe(false);
		await sheet.expectValue('A1', '元の値');
		await sheet.expectSelected('A1');
	});

	test('入力中に別のセルをクリックすると保存される', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		await page.keyboard.type('abc');
		await sheet.click('B3');
		await sheet.expectValue('A1', 'abc');
		await sheet.expectValue('B3', '');
		await sheet.expectSelected('B3');
		await sheet.expectEditorOn('B3');
	});

	test('入力中にプログラムから選択を移しても保存される', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		await page.keyboard.type('abc');
		await sheet.call('updateSelectionFromCoords', 1, 2, 1, 2);
		await sheet.expectValue('A1', 'abc');
		await sheet.expectValue('B3', '');
		await sheet.expectEditorOn('B3');
	});

	test('入力中に表の外をクリックすると保存される @pc', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		await page.keyboard.type('abc');
		await pressOutside(page);
		await sheet.expectValue('A1', 'abc');
		expect(await sheet.isEditing()).toBe(false);
	});

	test('一番下の行でEnterを押すと行が増える', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['', ''], ['', '']] });
		await sheet.click('A2');
		await page.keyboard.type('last');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A2', 'last');
		await sheet.expectSelected('A3');
		await sheet.expectEditorOn('A3');
	});
});

test.describe('今ある値の編集 @pc', () => {
	test('F2で編集を始めると末尾に続けて入力できる', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['東京', ''], ['', '']] });
		await sheet.click('A1');
		await page.keyboard.press('F2');
		await expect(sheet.editor).toHaveText('東京');
		await page.keyboard.type('abc');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', '東京abc');
	});

	test('ダブルクリックで編集を始めると末尾に続けて入力できる', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['東京', ''], ['', '']] });
		await sheet.dblclick('A1');
		await expect(sheet.editor).toHaveText('東京');
		await sheet.waitForFocus();
		await page.keyboard.press('End');
		await page.keyboard.type('abc');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', '東京abc');
	});

	test('空のセルをF2やダブルクリックで編集できる', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		await page.keyboard.press('F2');
		await page.keyboard.type('f2');
		// 文字カーソルを中央に出すための仮の箱が、入力後に残っていないこと
		await expect(sheet.editor.locator('div')).toHaveCount(0);
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', 'f2');
		await sheet.dblclick('B1');
		await sheet.waitForFocus();
		await page.keyboard.type('dbl');
		await page.keyboard.press('Enter');
		await sheet.expectValue('B1', 'dbl');
	});

	test('空のセルを開いて、空白から入力できる', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		await page.keyboard.press('F2');
		await page.keyboard.press('Space');
		await expect(sheet.editor.locator('div')).toHaveCount(0);
		await page.keyboard.type('a');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', ' a');
	});

	test('F2で開いて何も変えずにEnterを押しても値は変わらない', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['東京', ''], ['', '']] });
		await sheet.click('A1');
		await page.keyboard.press('F2');
		await page.keyboard.press('Enter');
		expect(await sheet.rawValue('A1')).toBe('東京');
		await sheet.expectSelected('A2');
	});

	test('編集中の矢印キーは文字の中を動き、選択セルは動かない', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['ac', ''], ['', '']] });
		await sheet.click('A1');
		await page.keyboard.press('F2');
		await page.keyboard.press('ArrowLeft');
		await page.keyboard.type('b');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', 'abc');
	});
});

test.describe('BackspaceとDelete', () => {
	for (const key of ['Backspace', 'Delete']) {
		test(`編集していないセルで${key}を押すと値が消え、続けて入力できる`, async ({ page }) => {
			test.skip(key === 'Delete' && process.env.JCE_SAFARI === 'ios', 'iPhoneの画面のキーボードには、Deleteにあたるキーがない');
			const sheet = await createSheet(page, { data: [['東京', '大阪'], ['', '']] });
			await sheet.click('A1');
			await page.keyboard.press(key);
			await sheet.expectValue('A1', '');
			await sheet.expectValue('B1', '大阪');
			await page.keyboard.type('new');
			await page.keyboard.press('Enter');
			await sheet.expectValue('A1', 'new');
		});

		test(`範囲を選んで${key}を押すと全部消える @pc`, async ({ page }) => {
			const sheet = await createSheet(page, { data: [['1', '2', '3'], ['4', '5', '6']] });
			await sheet.drag('A1', 'B2');
			await page.keyboard.press(key);
			for (const name of ['A1', 'B1', 'A2', 'B2']) await sheet.expectValue(name, '');
			await sheet.expectValue('C1', '3');
		});
	}

	test('編集中のBackspaceは1文字だけ消す @pc', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['東京都', ''], ['', '']] });
		await sheet.click('A1');
		await page.keyboard.press('F2');
		await page.keyboard.press('Backspace');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', '東京');
	});

	test('編集中に全部消してさらにBackspaceを押しても、続けて入力できる @pc', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['ab', ''], ['', '']] });
		await sheet.click('A1');
		await page.keyboard.press('F2');
		for (let i = 0; i < 4; i++) await page.keyboard.press('Backspace');
		await expect(sheet.editor).toBeFocused();
		await page.keyboard.type('xy');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A1', 'xy');
	});

	test('編集中に全部消してEnterを押すと空になる @pc', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['ab', ''], ['', '']] });
		await sheet.click('A1');
		await page.keyboard.press('F2');
		for (let i = 0; i < 3; i++) await page.keyboard.press('Backspace');
		await page.keyboard.press('Enter');
		expect(await sheet.rawValue('A1')).toBe('');
	});
});

test.describe('セルの移動 @pc', () => {
	test('編集していないときの矢印キーは選択セルを動かし、エディタも付いてくる', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		for (const [key, name] of [['ArrowRight', 'B1'], ['ArrowDown', 'B2'], ['ArrowLeft', 'A2'], ['ArrowUp', 'A1']]) {
			await page.keyboard.press(key);
			await sheet.expectSelected(name);
			await sheet.expectEditorOn(name);
		}
		expect(await sheet.isEditing()).toBe(false);
	});

	test('矢印キーで移った先にそのまま入力できる', async ({ page }) => {
		const sheet = await createSheet(page);
		await sheet.click('A1');
		await page.keyboard.press('ArrowDown');
		await sheet.waitForFocus();
		await page.keyboard.type('abc');
		await page.keyboard.press('Enter');
		await sheet.expectValue('A2', 'abc');
	});
});

test.describe('拡張機能を使わない列や読み取り専用のセル', () => {
	const mixed = [{ type: 'jce', width: 100 }, { type: 'text', width: 100 }, { type: 'jce', width: 100, readOnly: true }];

	test('読み取り専用のセルにはエディタが出ず、入力もできない', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['a', 'b', 'c'], ['', '', '']], columns: mixed });
		await sheet.click('C1');
		await expect(sheet.editor).toBeHidden();
		await page.keyboard.type('x');
		await page.keyboard.press('F2');
		await sheet.expectValue('C1', 'c');
	});

	test('標準のテキスト列ではエディタが出ず、標準の入力がそのまま動く @pc', async ({ page }) => {
		const sheet = await createSheet(page, { data: [['a', 'b', 'c'], ['', '', '']], columns: mixed });
		await sheet.click('B1');
		await expect(sheet.editor).toBeHidden();
		await page.keyboard.type('std');
		await page.keyboard.press('Enter');
		await sheet.expectValue('B1', 'std');
	});

	test('標準の列と拡張機能の列をTabで行き来しながら入力できる @pc', async ({ page }) => {
		const sheet = await createSheet(page, {
			data: [['', '', ''], ['', '', '']],
			columns: [mixed[0], mixed[1], mixed[0]],
		});
		await sheet.click('A1');
		for (const text of ['one', 'two', 'three']) {
			await page.keyboard.type(text);
			await page.keyboard.press('Tab');
			await sheet.waitForFocus();
		}
		await sheet.expectValue('A1', 'one');
		await sheet.expectValue('B1', 'two');
		await sheet.expectValue('C1', 'three');
	});
});
