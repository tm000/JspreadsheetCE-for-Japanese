// Androidの中のChromeを動かすための橋渡し。adbでChromeを起動し、Playwrightをつなぐ。
const { execFileSync } = require('child_process');
const { chromium } = require('@playwright/test');

const PORT = 4173;
const DEBUG_PORT = 9333;
const adb = (...args) => execFileSync('adb', args, {
	encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 30_000, killSignal: 'SIGKILL',
}).trim();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function openChrome() {
	const chrome = 'com.android.chrome';
	adb('shell', 'am', 'force-stop', chrome);
	// 初回の案内と、通知の許可を求める画面を出さない
	adb('shell', 'echo "_ --disable-fre --no-first-run --no-default-browser-check" > /data/local/tmp/chrome-command-line');
	adb('shell', 'pm', 'grant', chrome, 'android.permission.POST_NOTIFICATIONS');
	// Androidの中の localhost を、このPCのテスト用サーバーにつなぐ
	adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`);
	adb('forward', `tcp:${DEBUG_PORT}`, 'localabstract:chrome_devtools_remote');
	adb('shell', 'am', 'start', '-n', `${chrome}/com.google.android.apps.chrome.Main`, '-a', 'android.intent.action.VIEW', '-d', 'about:blank');
	for (let i = 0; ; i++) {
		try {
			return await chromium.connectOverCDP(`http://localhost:${DEBUG_PORT}`);
		} catch (e) {
			if (i === 30) throw e;
			await sleep(1000);
		}
	}
}

/** ブラウザをAndroidの中のChromeに置き換える */
const fixtures = {
	androidPage: [async ({}, use) => {
		const browser = await openChrome();
		const page = browser.contexts()[0].pages()[0];
		const goto = page.goto.bind(page);
		page.goto = (path) => goto(new URL(path, `http://localhost:${PORT}`).href);
		page.rotate = async () => {
			adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0');
			adb('shell', 'settings', 'put', 'system', 'user_rotation', '1');
			await page.waitForFunction(() => innerWidth > innerHeight);
		};
		console.log(`Chrome ${browser.version()} / Android ${adb('shell', 'getprop', 'ro.build.version.release')}`);
		await use(page);
		await browser.close();
	}, { scope: 'worker', timeout: 180_000 }],
	page: async ({ androidPage }, use) => {
		androidPage.removeAllListeners('pageerror');
		await androidPage.goto('about:blank');
		await use(androidPage);
		adb('shell', 'settings', 'put', 'system', 'user_rotation', '0');
	},
};

module.exports = { fixtures, openChrome, adb };
