// Androidエミュレータの中のChromeで動かす設定。
process.env.JCE_ANDROID = '1';
const { defineConfig } = require('@playwright/test');
const config = require('./playwright.config');

const KEYBOARD = /android-ime\.spec\.js/;

module.exports = defineConfig({
	...config,
	testIgnore: undefined,
	timeout: 180_000,
	globalTimeout: 25 * 60_000,
	// エミュレータが遅れて操作を取りこぼすことがあるので、失敗したら2回までやり直す
	retries: 2,
	use: { hasTouch: true },
	projects: [
		{ name: 'android-chrome', testIgnore: [KEYBOARD, /mac-ime\.spec\.js/], grepInvert: /@pc/ },
		// 画面のキーボードをたたくテスト
		{ name: 'android-keyboard', testMatch: KEYBOARD },
	],
});
