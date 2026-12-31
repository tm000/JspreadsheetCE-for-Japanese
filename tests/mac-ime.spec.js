// Macの本物のSafariに、Mac標準の日本語入力で文字を打つ。
// WebDriverは使わず、キーボードを打つ操作をMacそのものに送る（playwright.safari.config.js の mac-ime）。
const { test, expect } = require('@playwright/test');
const { execFileSync } = require('child_process');
const http = require('http');
const path = require('path');

const KEY = { Space: 49, Enter: 36, Escape: 53 };
let reporter;
let state = {};
let command = {};
let count = 0;

const run = (file, ...args) => execFileSync(file, args, { encoding: 'utf8' });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function press(key) {
	run('osascript', '-e', `tell application "System Events" to key code ${KEY[key]}`);
	await wait(600);
}

async function type(romaji) {
	for (const c of romaji) {
		run('osascript', '-e', `tell application "System Events" to keystroke "${c}"`);
	}
	await wait(600);
}

/** 新しいページを開いてセルを選ぶ */
async function open(x, y) {
	const id = String(++count);
	command = { select: [x, y] };
	run('open', '-a', 'Safari', `http://localhost:4173/tests/support/mac-ime.html?id=${id}`);
	await expect.poll(() => state.id === id && state.focused, { timeout: 20_000, message: 'セルにフォーカスが当たる' }).toBe(true);
	useJapanese();
}

const now = (read) => expect.poll(() => read(state), { timeout: 5000 });

const useJapanese = () => run('swift', path.join(__dirname, 'support/input-source.swift'));

test.beforeAll(async () => {
	useJapanese();
	reporter = http.createServer((req, res) => {
		let body = '';
		req.on('data', (chunk) => { body += chunk; });
		req.on('end', () => {
			const next = JSON.parse(body);
			if (next.id === String(count)) state = next;
			res.setHeader('Access-Control-Allow-Origin', '*');
			res.end(JSON.stringify(next.id === String(count) ? command : {}));
			if (next.id === String(count)) command = {};
		});
	}).listen(4176, 'localhost');
});

test.afterEach(async ({}, testInfo) => {
	const file = testInfo.outputPath('screen.png');
	run('screencapture', '-x', file);
	await testInfo.attach('screen', { path: file, contentType: 'image/png' });
	expect(state.errors).toEqual([]);
});

test.afterAll(() => {
	reporter.close();
});

test('空のセルに1文字目からかなで入り、変換して保存できる', async () => {
	await open(1, 0);
	await type('ka');
	await now((s) => s.editor).toBe('か');
	expect(state.editing).toBe(true);
	await type('nji');
	await press('Space');
	await now((s) => s.editor).toBe('漢字');
	await press('Enter'); // 候補の一覧を閉じる
	await press('Enter'); // 変換を確定する
	await now((s) => s.selected).toEqual([1, 0]);
	expect(state.editing).toBe(true);
	await press('Enter'); // 保存する
	await now((s) => s.data[0][1]).toBe('漢字');
	await now((s) => s.selected).toEqual([1, 1]);
});

test('値のあるセルは、打った文字で置き換わる', async () => {
	await open(0, 0);
	await type('oosaka');
	await press('Enter');
	await now((s) => s.selected).toEqual([0, 0]);
	await press('Enter');
	await now((s) => s.selected).toEqual([0, 1]);
	expect(state.data[0][0]).not.toContain('東京');
	expect(state.data[0][0]).toMatch(/^(大阪|おおさか)$/);
});

test('保存して下へ移ったあと、続けて日本語を入力できる', async () => {
	await open(2, 0);
	for (const romaji of ['aa', 'ii']) {
		await type(romaji);
		await press('Enter');
		await press('Enter');
	}
	await now((s) => s.selected).toEqual([2, 2]);
	expect(state.data[0][2]).not.toBe('');
	expect(state.data[1][2]).not.toBe('');
	expect(state.data[0][2] + state.data[1][2]).not.toMatch(/[a-z]/);
});
