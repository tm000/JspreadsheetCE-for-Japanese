// Androidエミュレータの画面に出る本物のキーボード（Gboard）をたたいて、日本語を入力する。
// キーの位置は、画面が1080×2400のエミュレータ（pixel_7）に合わせてある。
const { execFileSync } = require('child_process');
const { test, expect, createSheet, pressOutside } = require('./support/helpers');
const { adb } = require('./support/android');

const COLUMNS = [108, 327, 540, 756, 969];
const KEYBOARD_TOP = 1450;
const ROWS = [1722, 1875, 2031, 2187];
const KEYS = { か: [2, 0], さ: [3, 0], 後退: [4, 0], た: [1, 1], 濁点: [1, 3], わ: [2, 3], 確定: [4, 3] };
let ready = false;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function tap(x, y) {
	adb('shell', 'input', 'tap', String(x), String(y));
	await wait(800);
}

/** キーをたたく */
const key = (name) => tap(COLUMNS[KEYS[name][0]], ROWS[KEYS[name][1]]);

/** キーを左か上にはじく（フリック入力） */
async function flick(name, direction) {
	const [x, y] = [COLUMNS[KEYS[name][0]], ROWS[KEYS[name][1]]];
	const to = direction === '左' ? [x - 220, y] : [x, y - 220];
	adb('shell', 'input', 'swipe', ...[x, y, ...to, 250].map(String));
	await wait(800);
}

/** キーボードの部分から、text と書かれたものを探して中央の座標を返す */
function find(text) {
	adb('shell', 'uiautomator', 'dump', '--windows', '/sdcard/screen.xml');
	const nodes = adb('shell', 'cat', '/sdcard/screen.xml').match(/<node [^>]*>/g) || [];
	const bounds = nodes
		.filter((node) => node.includes(`text="${text}"`) || node.includes(`content-desc="${text}"`))
		.map((node) => /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node).slice(1).map(Number))
		.find(([, top]) => top > KEYBOARD_TOP);
	return bounds && [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2];
}

/** 変換候補の中から word を選ぶ */
async function choose(sheet, word) {
	await expect(async () => {
		await tap(...find(word));
		await expect(sheet.editor).toHaveText(word, { timeout: 2000 });
	}).toPass({ timeout: 30_000 });
}

/** セルを押してキーボードを出す */
async function open(sheet, cell) {
	const shown = () => adb('shell', 'dumpsys', 'input_method').includes('mInputShown=true');
	await expect(async () => {
		await sheet.click(cell);
		await expect.poll(shown, { message: '画面のキーボードが出ている', timeout: 15_000 }).toBe(true);
	}).toPass({ timeout: 60_000 });
	await wait(2000);
}

/** 初めて使うときの案内を閉じて、キーボードが動き出すまで待つ */
test.beforeEach(async ({ page }) => {
	if (ready) return;
	const sheet = await createSheet(page);
	await open(sheet, 'A1');
	// 案内の後ろにもキーがあるので、案内のボタンが消えたことも確かめる
	await expect(async () => {
		const button = find('次へ') || find('完了');
		if (button) {
			await tap(...button);
			await wait(2000);
		}
		expect(button).toBeFalsy();
		expect(find('か')).toBeTruthy();
	}).toPass({ timeout: 90_000 });
	await expect(async () => {
		await key('か');
		await expect(sheet.editor).toContainText('か', { timeout: 2000 });
	}).toPass({ timeout: 30_000 });
	ready = true;
	await page.goto('about:blank');
});

test('画面のキーボードで1文字目からかなが入り、確定して保存できる @phone', async ({ page }) => {
	const sheet = await createSheet(page);
	await open(sheet, 'B2');
	await key('か');
	await expect(sheet.editor).toHaveText('か');
	await flick('わ', '上');
	await flick('さ', '左');
	await key('濁点');
	await expect(sheet.editor).toHaveText('かんじ');
	await key('確定'); // 文字を確定する。セルは移らない
	await sheet.expectSelected('B2');
	expect(await sheet.isEditing()).toBe(true);
	await key('確定'); // 保存する
	await sheet.expectValue('B2', 'かんじ');
	await sheet.expectSelected('B3');
});

test('画面のキーボードで確定したあと、続けて入力できる @phone', async ({ page }) => {
	const sheet = await createSheet(page);
	await open(sheet, 'B2');
	for (const name of ['か', 'さ', 'た']) {
		await key(name);
		await key('確定');
	}
	await expect(sheet.editor).toHaveText('かさた');
	await key('確定');
	await sheet.expectValue('B2', 'かさた');
	await sheet.expectSelected('B3');
});

test('画面のキーボードの変換候補を選んで入力できる @phone', async ({ page }) => {
	const sheet = await createSheet(page);
	await open(sheet, 'B2');
	await key('か');
	await flick('わ', '上');
	await flick('さ', '左');
	await key('濁点');
	await expect(sheet.editor).toHaveText('かんじ');
	await choose(sheet, '漢字');
	await sheet.expectSelected('B2');
	await key('確定');
	await sheet.expectValue('B2', '漢字');
	await sheet.expectSelected('B3');
});

test('画面のキーボードで入力の途中に別のセルを押しても、入力した文字が残る @phone', async ({ page }) => {
	const sheet = await createSheet(page);
	await open(sheet, 'B2');
	await key('か');
	await key('さ');
	await sheet.click('B4');
	await sheet.expectValue('B2', 'かさ');
	await sheet.expectSelected('B4');
	await open(sheet, 'B4'); // キーボードが出直すのを待つ
	await key('た');
	await expect(sheet.editor).toHaveText('た');
});

test('画面のキーボードで入力の途中に表の外を押しても、入力した文字が残る @phone', async ({ page }) => {
	const sheet = await createSheet(page);
	await open(sheet, 'B2');
	await key('か');
	await key('さ');
	await pressOutside(page);
	await sheet.expectValue('B2', 'かさ');
});

test('画面のキーボードの後退キーで、1文字ずつ消せる @phone', async ({ page }) => {
	const sheet = await createSheet(page);
	await open(sheet, 'B2');
	await key('か');
	await key('さ');
	await key('後退');
	await expect(sheet.editor).toHaveText('か');
	await key('確定');
	await key('確定');
	await sheet.expectValue('B2', 'か');
});

test.afterEach(async ({}, testInfo) => {
	if (testInfo.status === testInfo.expectedStatus) return;
	const body = execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 5e7, timeout: 30_000 });
	await testInfo.attach('エミュレータの画面', { body, contentType: 'image/png' });
});
