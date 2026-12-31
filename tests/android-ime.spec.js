// Androidエミュレータの画面に出る本物のキーボード（Gboard）をたたいて、日本語を入力する。
// キーの位置は、画面が1080×2400のエミュレータ（pixel_7）に合わせてある。
const { test, expect, createSheet } = require('./support/helpers');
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
	await expect(async () => {
		await sheet.click(cell);
		await wait(2000);
		expect(adb('shell', 'dumpsys', 'input_method')).toContain('mInputShown=true');
	}).toPass({ timeout: 40_000 });
	if (ready) return;
	// 初めて使うときは案内が出るので、かなのキーが見えるまで進める
	await expect(async () => {
		const next = find('次へ') || find('完了');
		if (next) {
			await tap(...next);
			await wait(2000);
		}
		expect(find('か')).toBeTruthy();
	}).toPass({ timeout: 60_000 });
	ready = true;
}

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
