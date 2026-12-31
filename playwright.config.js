const { defineConfig, devices } = require('@playwright/test');

const PORT = 4173;
// 名前に @pc と付いたテストはPCだけ、@phone と付いたテストはスマートフォンだけで動かす
const pc = { grepInvert: /@phone/ };
const phone = { grepInvert: /@pc/ };

module.exports = defineConfig({
	testDir: './tests',
	testIgnore: /(mac|android)-ime\.spec\.js/,
	timeout: 30_000,
	expect: { timeout: 5_000 },
	// クリップボードとフォーカスは同じPCの中で取り合いになるため、1件ずつ順番に動かす
	workers: 1,
	forbidOnly: !!process.env.CI,
	reporter: [['list'], ['html', { open: 'never' }]],
	use: {
		baseURL: `http://localhost:${PORT}`,
		screenshot: 'only-on-failure',
		trace: 'retain-on-failure',
	},
	webServer: {
		command: `node tests/support/server.js ${PORT}`,
		url: `http://localhost:${PORT}/tests/support/fixture.html`,
		reuseExistingServer: false,
	},
	projects: [
		// 入っているGoogle ChromeとMicrosoft Edgeをそのまま使い、FirefoxはPlaywright付属のものを使う
		{ name: 'chrome', ...pc, use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
		{ name: 'edge', ...pc, use: { ...devices['Desktop Edge'], channel: 'msedge' } },
		{ name: 'firefox', ...pc, use: { ...devices['Desktop Firefox'] } },
		// 中身はPCのChrome。画面の大きさとタッチ操作だけをPixel 7に合わせたもので、Androidではない
		{ name: 'chrome-phone', ...phone, use: { ...devices['Pixel 7'], channel: 'chrome' } },
		// Safariは playwright.safari.config.js、Androidは playwright.android.config.js で動かす
	],
});
