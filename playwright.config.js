const { defineConfig, devices } = require('@playwright/test');

const PORT = 4173;
// 名前に @pc と付いたテストはPCだけ、@phone と付いたテストはスマートフォンだけで動かす
const pc = { grepInvert: /@phone/ };
const phone = { grepInvert: /@pc/ };

module.exports = defineConfig({
	testDir: './tests',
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
		// PC: 入っているGoogle ChromeとMicrosoft Edgeをそのまま使い、FirefoxとSafari系はPlaywright付属のものを使う
		{ name: 'chrome', ...pc, use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
		{ name: 'edge', ...pc, use: { ...devices['Desktop Edge'], channel: 'msedge' } },
		{ name: 'firefox', ...pc, use: { ...devices['Desktop Firefox'] } },
		{ name: 'webkit', ...pc, use: { ...devices['Desktop Safari'] } },
		// スマートフォン: 画面の大きさとタッチ操作をPCの中で再現する（実機ではない）
		{ name: 'iphone', ...phone, use: { ...devices['iPhone 15'] } },
		{ name: 'android', ...phone, use: { ...devices['Pixel 7'], channel: 'chrome' } },
	],
});
