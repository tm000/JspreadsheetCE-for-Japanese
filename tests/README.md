# 自動テスト

`japanese_customeditor.js` を本物のブラウザで動かし、日本語入力やコピーなどの動きを自動で確かめます。

## 準備（最初の1回だけ）

1. [Node.js](https://nodejs.org/) のLTS版をインストールする。
2. このリポジトリのフォルダでコマンドプロンプトを開き、次を実行する。

```
npm ci
npx playwright install firefox webkit
```

ChromeとEdgeは、PCに入っているものをそのまま使います。

## 動かし方

| コマンド | 内容 |
|---|---|
| `npm test` | PCとスマートフォンの設定を全部（10分前後） |
| `npm run test:pc` | PCだけ（Chrome、Edge、Firefox、Safari系） |
| `npm run test:phone` | スマートフォンの設定だけ（iPhone、Android） |
| `npm run test:chrome` | PCのChromeだけ。直しながら使うときに早い |
| `npm run report` | 前回の結果を画面で見る。失敗したテストには画面写真が付く |
| `npm run manual` | 手で確かめるページを開けるようにする |

GitHubにpushしたときも、同じテストが自動で動きます（`.github/workflows/test.yml`）。

## テストの中身

| ファイル | 確かめること |
|---|---|
| `input.spec.js` | そのまま入力、Enter・Tab・Escape・F2・Backspace、クリックでの保存、読み取り専用や標準の列 |
| `ime.spec.js` | 日本語入力 |
| `options.spec.js` | READMEのオプション6つ |
| `clipboard.spec.js` | コピー、切り取り、貼り付け（空白セルの対策を含む） |
| `history.spec.js` | 元に戻す、やり直し |
| `layout.spec.js` | スクロールや列幅の変更のあとも、エディタがセルに重なるか |
| `multiple.spec.js` | 複数のシート、1ページに複数の表 |
| `touch.spec.js` | タップと長押し |
| `pages.spec.js` | `sample.html` と `manual.html` が動くか |
| `known-issues.spec.js` | まだ直していない不具合 |

テスト名に `@pc` と付いたものはPCだけ、`@phone` と付いたものはスマートフォンの設定だけで動きます。

### known-issues.spec.js について

「正しくはこう動くはず」を書いてあり、今は失敗するのが期待どおりなので、結果は合格と数えます。
不具合を直すと `Expected to fail, but passed` と出て赤くなります。そのときは `test.fail(` を `test(` に変えてください。

## 自動テストでは確かめられないこと

- **PCの日本語入力**: Chrome・Edge・Androidの設定では、ブラウザの変換処理（未確定文字と確定）を実際に通します。FirefoxとSafari系は「変換中のキーが届いてから文字が入る」という順番の再現だけです。どちらも、Microsoft IMEやGoogle日本語入力そのものは動かしていません。
- **スマートフォン**: PCの中で画面の大きさとタッチ操作を再現したもので、実機ではありません。画面のキーボード、フリック入力、予測変換は動きません。iPhoneの設定の長押しは、ページにイベントを送るだけの再現です。
- **ブラウザの違い**: FirefoxとSafari系は、テスト用に配られているもので、市販のFirefoxやiPhoneのSafariと完全に同じではありません。

これらは `npm run manual` で確かめます。表示されたアドレスをPCや、同じWi-Fiのスマートフォンで開くと、入力できる表と確認リストが出ます。Windowsが通信の許可を聞いてきたら「プライベートネットワーク」だけを許可してください。

## Jspreadsheetの別の版で試す

ふだんはREADMEにある5.0.0で動かします。別の版で試すときは次のようにします。

```
npm install --no-save jspreadsheet-ce@5.0.4
npm test
```

元に戻すには `npm ci` を実行します。
