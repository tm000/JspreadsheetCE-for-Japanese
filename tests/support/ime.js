// 日本語入力（IME）の再現。どこまで本物に近いかはブラウザによって違う。

/**
 * Chrome・Edge用。ブラウザ内部の変換処理（未確定文字の表示と確定）を実際に通す。
 * steps: 未確定文字の移り変わり。例 ['ｋ', 'か', '蚊']
 */
class ChromiumIme {
	static async attach(page) {
		const ime = new ChromiumIme();
		ime.cdp = await page.context().newCDPSession(page);
		return ime;
	}

	// 変換中のキーは、どのキーも keyCode 229 としてページに届く
	async key(type) {
		await this.cdp.send('Input.dispatchKeyEvent', {
			type, key: 'Process', code: '', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229,
		});
	}

	async compose(steps) {
		for (const text of steps) {
			await this.key('rawKeyDown');
			await this.cdp.send('Input.imeSetComposition', {
				text, selectionStart: text.length, selectionEnd: text.length,
			});
			await this.key('keyUp');
		}
	}

	/** 変換を確定する（確定のEnterも229で届く） */
	async commit(text) {
		await this.key('rawKeyDown');
		await this.cdp.send('Input.insertText', { text });
		await this.key('keyUp');
		// Androidでは、画面のキーボードも確定に反応する。それが終わる前に次を打つと文字が重なる
		if (process.env.JCE_ANDROID) await new Promise((resolve) => setTimeout(resolve, 1000));
	}

	/** 未確定文字を全部取り消す */
	async cancel() {
		await this.key('rawKeyDown');
		await this.cdp.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
		await this.key('keyUp');
	}
}

/**
 * どのブラウザでも動く簡易版。「変換中のキー（229）が届いてから文字が入る」という順番だけを再現する。
 * 未確定文字の表示や変換候補は再現しない。
 */
async function typeWithPseudoIme(page, text) {
	await page.evaluate(() => {
		document.activeElement.dispatchEvent(new KeyboardEvent('keydown', {
			key: 'Process', keyCode: 229, which: 229, bubbles: true, cancelable: true, isComposing: true,
		}));
	});
	await page.keyboard.insertText(text);
}

module.exports = { ChromiumIme, typeWithPseudoIme };
