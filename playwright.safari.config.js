// Macの本物のSafariで動かす設定。Macでだけ使える。
//   JCE_SAFARI=mac  MacのSafari
//   JCE_SAFARI=ios  iPhoneシミュレータのSafari
//   JCE_SAFARI=ime  MacのSafariに、Mac標準の日本語入力で打つ
const { defineConfig } = require('@playwright/test');
const config = require('./playwright.config');

const MAC_IME = /mac-ime\.spec\.js/;
const OTHERS = /(mac|android)-ime\.spec\.js/;
const projects = {
	mac: { name: 'safari', testIgnore: OTHERS, grepInvert: /@phone/ },
	// シミュレータが遅れて操作を取りこぼすことがあるので、失敗したら2回までやり直す
	ios: { name: 'iphone-safari', retries: 2, testIgnore: OTHERS, grepInvert: /@pc/, use: { hasTouch: true } },
	ime: { name: 'safari-ime', testMatch: MAC_IME },
};

module.exports = defineConfig({
	...config,
	testIgnore: undefined,
	timeout: 90_000,
	reporter: [['list'], ['html', { open: 'never', outputFolder: `playwright-report-${process.env.JCE_SAFARI}` }]],
	use: {},
	projects: [projects[process.env.JCE_SAFARI]],
});
