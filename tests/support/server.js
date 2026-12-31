// テスト用の小さなWebサーバー。リポジトリの中のファイルをそのまま返す。
// --lan を付けると、同じWi-Fiにつないだスマートフォンからも開ける。
const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '../..');
const port = Number(process.argv[2]);
const lan = process.argv.includes('--lan');
const types = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
};

// sample.html のCDNを、手元のnode_modulesの同じファイルに置き換える
const toLocal = (html) => html
	.replaceAll('https://bossanova.uk/jspreadsheet/v5/jspreadsheet.js', '/node_modules/jspreadsheet-ce/dist/index.js')
	.replaceAll('https://bossanova.uk/jspreadsheet/v5/jspreadsheet.css', '/node_modules/jspreadsheet-ce/dist/jspreadsheet.css')
	.replaceAll('https://jsuites.net/v5/', '/node_modules/jsuites/dist/')
	.replace(/<link [^>]*fonts\.googleapis\.com[^>]*>/, '');

http.createServer((req, res) => {
	const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
	if (pathname === '/sample.local.html') {
		res.writeHead(200, { 'Content-Type': types['.html'] });
		res.end(toLocal(fs.readFileSync(path.join(root, 'sample.html'), 'utf8')));
		return;
	}
	const file = path.join(root, pathname);
	// .git など、名前が「.」で始まるものは見せない
	if (!file.startsWith(root + path.sep) || path.relative(root, file).split(path.sep).some((p) => p.startsWith('.'))) {
		res.writeHead(403).end();
		return;
	}
	fs.readFile(file, (err, body) => {
		if (err) {
			res.writeHead(404).end();
			return;
		}
		res.writeHead(200, {
			'Content-Type': types[path.extname(file)] || 'application/octet-stream',
			'Cache-Control': 'no-store',
		});
		res.end(body);
	});
}).listen(port, lan ? '0.0.0.0' : 'localhost', () => {
	if (!lan) return;
	const addresses = Object.values(os.networkInterfaces()).flat()
		.filter((a) => a.family === 'IPv4' && !a.internal)
		.map((a) => a.address);
	console.log('このPCで開く:');
	console.log(`  http://localhost:${port}/tests/manual.html`);
	console.log('同じWi-Fiのスマートフォンで開く（複数あるときは、開けるものを使う）:');
	addresses.forEach((a) => console.log(`  http://${a}:${port}/tests/manual.html`));
	console.log('終わるときは Ctrl+C');
});
