const { test, expect } = require('./support/helpers');
for (const plugin of [true, false]) test('zz user return ' + plugin + ' @pc', async ({ page }) => {
	await page.goto('/tests/support/fixture.html');
	console.log('ZZ', plugin, await page.evaluate(async (plugin) => {
		const t = plugin ? { type: japaneseCustomEditor.editor } : { type: 'text' };
		const [w] = jspreadsheet(document.getElementById('sheet1'), { worksheets: [{ data: [['', '']], columns: [t, t] }],
			onbeforechange: (a, b, c, d, v) => v + '!', onbeforeinsertrow: () => false, ...(plugin ? { plugins: { jcePlugin: japaneseCustomEditor.plugin() } } : {}) });
		await new Promise((r) => setTimeout(r, 200));
		w.setValue('A1', 'x'); w.insertRow();
		return JSON.stringify([w.getValue('A1'), w.rows.length]);
	}, plugin));
});
