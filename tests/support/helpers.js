const { test: base, expect: baseExpect } = require('@playwright/test');

// playwright.safari.config.js で動かすときだけ、ブラウザを本物のSafariに差し替える
const safari = process.env.JCE_SAFARI && require('./safari');
const expect = safari ? safari.expect : baseExpect;
// playwright.android.config.js で動かすときだけ、Androidの中のChromeに差し替える
const android = process.env.JCE_ANDROID && require('./android');
const device = safari || android;

// ページの中でJavaScriptのエラーが起きたら、そのテストを失敗にする
const test = (device ? base.extend(device.fixtures) : base).extend({
	pageErrors: [async ({ page }, use) => {
		const errors = [];
		page.on('pageerror', (e) => errors.push(e.message));
		await use(errors);
		if (safari) await page.reportErrors();
		expect(errors, 'ページ内でJavaScriptのエラーが起きていないこと').toEqual([]);
	}, { auto: true }],
});

const isPhone = () => !!test.info().project.use.hasTouch;

/** 指で押して、ms ミリ秒後に離す */
async function touch(page, x, y, ms) {
	if (safari) {
		await page.touch(x, y, ms);
		return;
	}
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
	await page.waitForTimeout(ms);
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await cdp.detach();
}

/** 画面の1点を押す。PCではクリック、スマートフォンではタップ */
const press = (page, x, y) => (isPhone() ? touch(page, x, y, safari ? 0 : 50) : page.mouse.click(x, y));

/** 要素の中央を押す */
async function pressElement(page, locator) {
	const box = await locator.boundingBox();
	await press(page, box.x + box.width / 2, box.y + box.height / 2);
}

/** 表の外を押す */
const pressOutside = (page) => pressElement(page, page.locator('#outside'));

/** 指で0.7秒押し続ける */
async function longPress(page, locator) {
	const box = await locator.boundingBox();
	await touch(page, box.x + box.width / 2, box.y + box.height / 2, 700);
}

/** 'B3' → { x: 1, y: 2 } */
function coords(name) {
	const [, col, row] = /^([A-Z])(\d+)$/.exec(name);
	return { x: col.charCodeAt(0) - 65, y: Number(row) - 1 };
}

/** 画面上の1つのスプレッドシート（ワークシート1枚分）を操作する */
class Sheet {
	constructor(page, id, worksheet = 0) {
		this.page = page;
		this.id = id;
		this.index = worksheet;
		this.root = page.locator(`#${id} .jss_container`).nth(worksheet);
		this.editor = this.root.locator('#editor');
	}

	cell(name) {
		const { x, y } = coords(name);
		return this.root.locator(`tbody td[data-x="${x}"][data-y="${y}"]`);
	}

	async center(name) {
		const box = await this.cell(name).boundingBox();
		return [box.x + box.width / 2, box.y + box.height / 2];
	}

	/** セルを選ぶ。スマートフォンではタップ。選択中のセルにはエディタが重なるので座標で押す */
	async click(name) {
		await press(this.page, ...await this.center(name));
		await this.waitForFocus();
	}

	/** 今の値を残したまま編集を始める。PCではF2、スマートフォンでは長押し */
	async startEdit(name) {
		if (isPhone()) {
			await longPress(this.page, this.cell(name));
		} else {
			await this.click(name);
			await this.page.keyboard.press('F2');
		}
		expect(await this.isEditing()).toBe(true);
	}

	async dblclick(name) {
		await this.page.mouse.dblclick(...await this.center(name));
	}

	/** ドラッグして範囲を選ぶ。Safari系ではまれに途切れるので、選べるまでやり直す */
	async drag(from, to) {
		await expect(async () => {
			await this.page.mouse.move(...await this.center(from));
			await this.page.mouse.down();
			await this.page.mouse.move(...await this.center(to), { steps: 5 });
			await this.page.mouse.up();
			expect(await this.selected()).toBe(`${from}:${to}`);
		}).toPass();
		await this.waitForFocus();
	}

	/** 選択直後の setTimeout によるフォーカス移動が終わるまで待つ */
	async waitForFocus() {
		await this.page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 30)));
	}

	/** セルの値。編集時に入る改行しない空白（U+00A0）は普通の空白にそろえる */
	async value(name) {
		return String(await this.rawValue(name)).replaceAll('\u00a0', ' ');
	}

	rawValue(name) {
		return this.page.evaluate(([id, index, cell]) => window.sheets[id][index].getValue(cell), [this.id, this.index, name]);
	}

	/** 選択範囲を 'A1' や 'A1:B2' の形で返す */
	selected() {
		return this.page.evaluate(([id, index]) => {
			const s = window.sheets[id][index].selectedCell;
			if (!s) return null;
			const name = (x, y) => String.fromCharCode(65 + Number(x)) + (Number(y) + 1);
			const a = name(s[0], s[1]);
			const b = name(s[2], s[3]);
			return a === b ? a : `${a}:${b}`;
		}, [this.id, this.index]);
	}

	isEditing() {
		return this.page.evaluate(([id, index]) => !!window.sheets[id][index].edition, [this.id, this.index]);
	}

	/** ワークシートのメソッドを呼ぶ */
	call(method, ...args) {
		return this.page.evaluate(([id, index, m, a]) => { window.sheets[id][index][m](...a); }, [this.id, this.index, method, args]);
	}

	async expectValue(name, expected) {
		await expect.poll(() => this.value(name), { message: `${name}の値` }).toBe(expected);
		await expect(this.cell(name)).toHaveText(expected, { useInnerText: true });
	}

	async expectSelected(expected) {
		await expect.poll(() => this.selected(), { message: '選択中のセル' }).toBe(expected);
	}

	/** エディタが指定したセルにぴったり重なっていること */
	async expectEditorOn(name) {
		await expect(this.editor).toBeVisible();
		await expect.poll(async () => {
			const cell = await this.cell(name).boundingBox();
			const editor = await this.editor.boundingBox();
			const diff = ['x', 'y', 'width', 'height'].map((k) => Math.abs(cell[k] - editor[k]));
			return Math.max(...diff);
		}, { message: `エディタと${name}のずれ（px）` }).toBeLessThanOrEqual(2);
	}
}

const columns = (n) => Array.from({ length: n }, () => ({ type: 'jce', width: 100 }));

/**
 * テスト用のスプレッドシートを作る。
 * columns の type に 'jce' と書くと japaneseCustomEditor.editor に置き換わる。
 */
async function createSpreadsheet(page, { id = 'sheet1', worksheets, options, config = {} } = {}) {
	if (!page.url().includes('/fixture.html')) {
		await page.goto('/tests/support/fixture.html');
	}
	await page.evaluate(async ({ id, worksheets, options, config }) => {
		worksheets.forEach((w) => w.columns.forEach((c) => {
			if (c.type === 'jce') c.type = japaneseCustomEditor.editor;
		}));
		const before = jspreadsheet.spreadsheet.length;
		window.sheets = window.sheets || {};
		window.sheets[id] = jspreadsheet(document.getElementById(id), {
			...config,
			worksheets,
			plugins: { jcePlugin: japaneseCustomEditor.plugin(options) },
		});
		while (jspreadsheet.spreadsheet.length === before) {
			await new Promise((resolve) => setTimeout(resolve, 5));
		}
	}, { id, worksheets, options, config });
	return worksheets.map((_, i) => new Sheet(page, id, i));
}

/** 1枚だけのシートを作る。data を省くと空の3列×5行 */
async function createSheet(page, { data, columns: cols, worksheet = {}, ...rest } = {}) {
	const rows = data || Array.from({ length: 5 }, () => ['', '', '']);
	const [sheet] = await createSpreadsheet(page, {
		...rest,
		worksheets: [{ data: rows, columns: cols || columns(rows[0].length), ...worksheet }],
	});
	return sheet;
}

module.exports = { test, expect, createSheet, createSpreadsheet, columns, pressElement, pressOutside, longPress, isPhone };
