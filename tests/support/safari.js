// 本物のSafariを、Mac付属の safaridriver で動かすための橋渡し。
// テストが使うPlaywrightの page と expect(locator) のうち、必要なものだけを同じ名前で用意する。
const { spawn } = require('child_process');
const { expect: baseExpect } = require('@playwright/test');

const DRIVER = 'http://localhost:4445';
const ORIGIN = 'http://localhost:4173';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// WebDriverの規格で決まっているキーの番号
const KEYS = {
	Backspace: '\uE003', Tab: '\uE004', Enter: '\uE007', Shift: '\uE008', Control: '\uE009', Escape: '\uE00C',
	Space: '\uE00D', PageUp: '\uE00E', PageDown: '\uE00F', End: '\uE010', Home: '\uE011',
	ArrowLeft: '\uE012', ArrowUp: '\uE013', ArrowRight: '\uE014', ArrowDown: '\uE015',
	Delete: '\uE017', F2: '\uE032', Meta: '\uE03D', ControlOrMeta: '\uE03D',
};

// Shiftを押しながら打つ記号と、そのキー（英語配列）
const SHIFTED = Object.fromEntries([...'!@#$%^&*()_+{}|:"<>?~'].map((c, i) => [c, "1234567890-=[]\\;',./`"[i]]));

/** 1文字を打つ操作。空白と記号は、本物のキーボードと同じキーが届くように打つ */
function typeCharacter(c) {
	if (c === ' ') return [['keyDown', KEYS.Space], ['keyUp', KEYS.Space]];
	const key = SHIFTED[c];
	return key
		? [['keyDown', KEYS.Shift], ['keyDown', key], ['keyUp', key], ['keyUp', KEYS.Shift]]
		: [['keyDown', c], ['keyUp', c]];
}

/** safaridriver を起動し、Safariとの接続を1つ開く。同時に開けるのは1つだけ */
class SafariSession {
	static async start(ios) {
		const session = new SafariSession();
		session.ios = ios;
		session.driver = spawn('safaridriver', ['-p', '4445'], { stdio: 'inherit' });
		for (let i = 1; ; i++) {
			try {
				await fetch(`${DRIVER}/status`);
				break;
			} catch (e) {
				if (i > 150) throw e;
				// 前のテストの片付けが終わっていないと、すぐに終わってしまうことがある
				if (session.driver.exitCode !== null) {
					session.driver = spawn('safaridriver', ['-p', '4445'], { stdio: 'inherit' });
				}
				await sleep(400);
			}
		}
		const capabilities = ios
			? { platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceType': 'iPhone' }
			: { browserName: 'safari' };
		// iPhoneシミュレータは起動した直後だとつながらないことがあるので、つながるまでやり直す
		let created;
		for (let i = 1; !created; i++) {
			created = await session.request('POST', '/session', { capabilities: { alwaysMatch: capabilities } })
				.catch((e) => { if (i === 4) throw e; });
		}
		session.id = created.sessionId;
		const c = created.capabilities;
		console.log(`Safari ${c.browserVersion} / ${c.platformName} ${c['safari:platformVersion'] || ''} (${c['safari:platformBuildVersion'] || ''}) ${c['safari:deviceName'] || ''}`);
		await session.command('POST', '/timeouts', { script: 20000, pageLoad: 30000 });
		if (!ios) await session.command('POST', '/window/rect', { x: 0, y: 0, width: 1280, height: 800 });
		return session;
	}

	async request(method, path, body) {
		const res = await fetch(DRIVER + path, {
			method,
			headers: { 'Content-Type': 'application/json' },
			body: method === 'GET' || method === 'DELETE' ? undefined : JSON.stringify(body || {}),
		});
		const { value } = await res.json();
		if (value && value.error) throw new Error(`${method} ${path}: ${value.error} ${value.message}`);
		return value;
	}

	command(method, path, body) {
		return this.request(method, `/session/${this.id}${path}`, body);
	}

	async stop() {
		await this.request('DELETE', `/session/${this.id}`).catch(() => {});
		const exited = new Promise((resolve) => this.driver.once('exit', resolve));
		this.driver.kill();
		await exited;
	}
}

/** Playwrightの page の代わり */
class SafariPage {
	constructor(session) {
		this.session = session;
		this.address = 'about:blank';
		this.pointer = { x: 0, y: 0 };
		this.listeners = [];
		this.keyboard = {
			press: (combo) => this.pressKeys(combo),
			type: (text) => this.type(text),
			insertText: (text) => this.evaluate((t) => { document.execCommand('insertText', false, t); }, text),
		};
		this.mouse = {
			move: (x, y, { steps = 1 } = {}) => this.move(x, y, steps),
			down: () => this.pointerActions([{ type: 'pointerDown', button: 0 }]),
			up: () => this.pointerActions([{ type: 'pointerUp', button: 0 }]),
			click: (x, y) => this.click(x, y, 1),
			dblclick: (x, y) => this.click(x, y, 2),
		};
		this.touchscreen = { tap: (x, y) => this.touch(x, y, 0) };
	}

	url() {
		return this.address;
	}

	on(event, listener) {
		if (event === 'pageerror') this.listeners.push(listener);
	}

	async goto(path) {
		this.address = path.startsWith('about:') ? path : ORIGIN + path;
		await this.session.command('POST', '/url', { url: this.address });
		await this.run(() => {
			window.pageErrors = [];
			window.addEventListener('error', (e) => window.pageErrors.push(e.message));
			window.addEventListener('unhandledrejection', (e) => window.pageErrors.push(String(e.reason)));
			window.addEventListener('keydown', (e) => { window.lastKeydown = e; }, true);
			// Macが遅いと、すぐ離したつもりのタップが0.5秒を超えて長押しになる。タップのあいだは長押しの時計を遅らせる
			const { setTimeout } = window;
			window.setTimeout = (fn, ms, ...args) => setTimeout(fn, window.tapping && ms === 500 ? 10_000 : ms, ...args);
		});
	}

	async run(fn, ...args) {
		const script = `
			const done = arguments[arguments.length - 1];
			new Promise((resolve) => resolve((${fn}).apply(null, arguments[0])))
				.then((value) => done({ value }), (e) => done({ error: String(e) }));`;
		const result = await this.session.command('POST', '/execute/async', { script, args: [args] });
		if (result.error) throw new Error(result.error);
		return result.value;
	}

	async evaluate(fn, arg) {
		const value = await this.run(fn, arg);
		await this.reportErrors();
		return value;
	}

	async reportErrors() {
		const errors = await this.run(() => (window.pageErrors || []).splice(0));
		errors.forEach((message) => this.listeners.forEach((listener) => listener({ message })));
	}

	async waitForTimeout(ms) {
		await sleep(ms);
		await this.reportErrors();
	}

	locator(css) {
		return new SafariLocator(this, [css]);
	}

	keyActions(actions) {
		return this.session.command('POST', '/actions', {
			actions: [{ type: 'key', id: 'keyboard', actions: actions.map(([type, value]) => ({ type, value })) }],
		});
	}

	async pressKeys(combo) {
		const keys = combo.split('+').map((k) => KEYS[k] || k);
		await this.keyActions([...keys.map((k) => ['keyDown', k]), ...keys.reverse().map((k) => ['keyUp', k])]);
		if (this.session.ios) await this.finishKey(...({ Backspace: ['delete'], Space: ['insertText', ' '] }[combo] || []));
	}

	async type(text) {
		if (!this.session.ios) {
			await this.keyActions([...text].flatMap(typeCharacter));
			return;
		}
		for (const c of text) {
			await this.keyActions(typeCharacter(c));
			await this.finishKey('insertText', c);
		}
	}

	/**
	 * iPhoneシミュレータでは、キーを押した合図（keydown）は届くのに、文字が入らない（ふつうの入力欄でも同じ）。
	 * そこで、ページがキーを止めていなければ、Safariがするはずの編集をここで行う。
	 */
	async finishKey(command, value) {
		if (!command) return;
		await this.evaluate(([name, text]) => {
			if (window.lastKeydown && !window.lastKeydown.defaultPrevented) document.execCommand(name, false, text);
		}, [command, value]);
	}

	pointerActions(actions, pointerType = 'mouse') {
		return this.session.command('POST', '/actions', {
			actions: [{ type: 'pointer', id: pointerType, parameters: { pointerType }, actions }],
		});
	}

	static moveTo(x, y) {
		return { type: 'pointerMove', duration: 0, origin: 'viewport', x: Math.round(x), y: Math.round(y) };
	}

	async move(x, y, steps) {
		const from = this.pointer;
		const actions = [];
		for (let i = 1; i <= steps; i++) {
			actions.push(SafariPage.moveTo(from.x + (x - from.x) * i / steps, from.y + (y - from.y) * i / steps));
		}
		this.pointer = { x, y };
		await this.pointerActions(actions);
	}

	async click(x, y, count) {
		if (this.session.ios) {
			await this.touch(x, y, 0);
			return;
		}
		this.pointer = { x, y };
		const once = [{ type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }];
		await this.pointerActions([SafariPage.moveTo(x, y), ...Array(count).fill(once).flat()]);
	}

	/** 指で押して、ms ミリ秒後に離す（iPhoneのSafariだけ） */
	async touch(x, y, ms) {
		// iPhoneシミュレータでは、画面の左上ではなくページの左上から数えた位置が押される
		const scroll = await this.run((tapping) => {
			window.tapping = tapping;
			return { x: window.scrollX, y: window.scrollY };
		}, !ms);
		await this.pointerActions([
			SafariPage.moveTo(x + scroll.x, y + scroll.y),
			{ type: 'pointerDown', button: 0 },
			...(ms ? [{ type: 'pause', duration: ms }] : []),
			{ type: 'pointerUp', button: 0 },
		], 'touch');
		// pointerUp だけでは指が離れないので、操作の終わりを伝える
		await this.session.command('DELETE', '/actions');
	}

	async screenshot() {
		return Buffer.from(await this.session.command('GET', '/screenshot'), 'base64');
	}
}

/** Playwrightの locator の代わり。steps はCSSセレクタか、何番目かを表す数字 */
class SafariLocator {
	constructor(page, steps) {
		this.page = page;
		this.steps = steps;
	}

	locator(css) {
		return new SafariLocator(this.page, [...this.steps, css]);
	}

	nth(index) {
		return new SafariLocator(this.page, [...this.steps, index]);
	}

	first() {
		return this.nth(0);
	}

	/** 見つかった要素の配列を fn(elements, arg) に渡す */
	async all(fn, arg) {
		return this.page.evaluate(`([steps, arg]) => {
			let elements = [document];
			for (const step of steps) {
				elements = typeof step === 'number'
					? elements.slice(step, step + 1)
					: [...new Set(elements.flatMap((e) => [...e.querySelectorAll(step)]))];
			}
			return (${fn})(elements, arg);
		}`, [this.steps, arg]);
	}

	evaluate(fn, arg) {
		return this.all(`([element], arg) => (${fn})(element, arg)`, arg);
	}

	boundingBox() {
		return this.all(([element]) => {
			const r = element && element.getBoundingClientRect();
			return r && (r.width || r.height) ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
		});
	}

	async click() {
		await this.evaluate((element) => element.scrollIntoView({ block: 'nearest' }));
		const box = await this.boundingBox();
		await this.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	}

	fill(text) {
		return this.evaluate((element, value) => {
			element.focus();
			element.value = value;
		}, text);
	}

	async press(key) {
		await this.evaluate((element) => element.focus());
		await this.page.keyboard.press(key);
	}

	inputValue() {
		return this.evaluate((element) => element.value);
	}
}

const clean = (text) => text.replace(/\s+/g, ' ').trim();
const visible = ([e]) => {
	const r = e && e.getBoundingClientRect();
	return !!r && r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden';
};

/** expect(locator) の代わり。それぞれ [実際の値を読む関数, 期待どおりか] */
const matchers = {
	toBeVisible: (l) => [() => l.all(visible), (v) => v],
	toBeHidden: (l) => [() => l.all(visible), (v) => !v],
	toBeFocused: (l) => [() => l.all(([e]) => !!e && document.activeElement === e), (v) => v],
	toHaveCount: (l, n) => [() => l.all((es) => es.length), (v) => v === n],
	toHaveText: (l, text, { useInnerText } = {}) => [
		() => l.all(([e], inner) => (inner ? e.innerText : e.textContent), useInnerText), (v) => clean(v) === clean(text)],
	toContainText: (l, text) => [() => l.all(([e]) => e.textContent), (v) => clean(v).includes(clean(text))],
	toHaveClass: (l, pattern) => [() => l.all(([e]) => e.className), (v) => pattern.test(v)],
	toHaveCSS: (l, name, value) => [() => l.all(([e], n) => getComputedStyle(e).getPropertyValue(n), name), (v) => v === value],
};

function expectLocator(locator, negate = false) {
	const result = {};
	for (const [name, matcher] of Object.entries(matchers)) {
		result[name] = async (...args) => {
			const [read, matches] = matcher(locator, ...args);
			const deadline = Date.now() + 5000;
			for (;;) {
				const actual = await read();
				if (!!matches(actual) !== negate) return;
				if (Date.now() > deadline) {
					throw new Error(`${locator.steps.join(' > ')} が期待と違います: ${negate ? 'not.' : ''}${name}(${args.map(String).join(', ')})\n実際の値: ${JSON.stringify(actual)}`);
				}
				await sleep(100);
			}
		};
	}
	if (!negate) result.not = expectLocator(locator, true);
	return result;
}

const expect = new Proxy(baseExpect, {
	apply: (target, self, args) => (args[0] instanceof SafariLocator ? expectLocator(args[0]) : target(...args)),
});

/** page をSafariに置き換える */
const fixtures = {
	safari: [async ({}, use) => {
		const session = await SafariSession.start(process.env.JCE_SAFARI === 'ios');
		await use(session);
		await session.stop();
	}, { scope: 'worker', timeout: 600_000 }],
	page: async ({ safari }, use, testInfo) => {
		const page = new SafariPage(safari);
		await page.goto('about:blank');
		await use(page);
		if (testInfo.status !== testInfo.expectedStatus) {
			await testInfo.attach('screenshot', { body: await page.screenshot(), contentType: 'image/png' });
		}
	},
};

module.exports = { expect, fixtures };
