# 自動テスト

`japanese_customeditor.js` を本物のブラウザで動かし、日本語入力やコピーなどの動きを自動で確かめます。

## どこで何が動くか

| 環境 | ブラウザ | 自分のWindows | GitHub |
|---|---|---|---|
| PC（Windows） | Chrome、Edge、Firefox | ○ | ○ |
| PC（Mac） | 本物のSafari | × | ○ |
| iPhone | iPhoneシミュレータの中のSafari | × | ○ |
| Android | Androidエミュレータの中のChrome | △ | ○ |
| スマートフォンの設定にしたChrome | WindowsのChromeを、Pixel 7の画面の大きさとタッチ操作にしたもの | ○ | ○ |

- **Safariは、MacがないとテストできないのでGitHubでだけ動きます。** Windowsの `npm test` が全部合格しても、Safariでの動きは確かめていません。
- 「スマートフォンの設定にしたChrome」は、中身はWindowsのChromeです。Androidで動かしたことにはなりません。直している途中で、スマートフォン向けの動きを早く見るためのものです。
- △は、Android Studioのエミュレータを自分で起動してあれば動かせる、という意味です。

GitHubでは、pushするたびに全部が自動で動きます（`.github/workflows/test.yml`）。結果はリポジトリの「Actions」のページで見られます。GitHubのMacに空きがないと、始まらないまま15分ほどで止まることがあります。そのときは「Re-run failed jobs」を押してください。

## 準備（最初の1回だけ）

1. [Node.js](https://nodejs.org/) のLTS版をインストールする。
2. このリポジトリのフォルダでコマンドプロンプトを開き、次を実行する。

```
npm ci
npx playwright install firefox
```

ChromeとEdgeは、PCに入っているものをそのまま使います。

## 動かし方

| コマンド | 内容 |
|---|---|
| `npm test` | Windowsで動くものを全部 |
| `npm run test:pc` | PCだけ（Chrome、Edge、Firefox） |
| `npm run test:phone` | スマートフォンの設定にしたChromeだけ |
| `npm run test:chrome` | PCのChromeだけ。直しながら使うときに早い |
| `npm run report` | 前回の結果を画面で見る。失敗したテストには画面写真が付く |
| `npm run manual` | 手で確かめるページを開けるようにする |

次のコマンドは、ふだんはGitHubが使います。

| コマンド | 内容 | 必要なもの |
|---|---|---|
| `npm run test:safari` | MacのSafari | Mac |
| `npm run test:safari-ime` | MacのSafariに、Mac標準の日本語入力で打つ | Mac |
| `npm run test:iphone` | iPhoneシミュレータのSafari | MacとXcode |
| `npm run test:android` | AndroidエミュレータのChrome | 起動したエミュレータ（Pixel 7、日本語）と `adb` |

Macでは、先に `sudo safaridriver --enable` を1回実行します。

## テストの中身

| ファイル | 確かめること |
|---|---|
| `input.spec.js` | そのまま入力、Enter・Tab・Escape・F2・Backspace、クリックでの保存、読み取り専用や標準の列 |
| `ime.spec.js` | 日本語入力 |
| `mac-ime.spec.js` | Mac標準の日本語入力で「漢字」と打つ（MacのSafariだけ） |
| `android-ime.spec.js` | 画面のキーボードをたたいて日本語を入れる（Androidエミュレータだけ） |
| `options.spec.js` | READMEのオプション6つ |
| `clipboard.spec.js` | コピー、切り取り、貼り付け（空白セルの対策を含む） |
| `history.spec.js` | 元に戻す、やり直し |
| `layout.spec.js` | スクロールや列幅の変更のあとも、エディタがセルに重なるか |
| `multiple.spec.js` | 複数のシート、1ページに複数の表 |
| `touch.spec.js` | タップと長押し |
| `pages.spec.js` | `sample.html` と `manual.html` が動くか |
| `regression.spec.js` | 前にあった不具合が、また起きていないか |

テスト名に `@pc` と付いたものはPCだけ、`@phone` と付いたものはスマートフォンだけで動きます。

iPhoneシミュレータとAndroidエミュレータのテストは、動きの遅れで操作を取りこぼすことがあるので、失敗すると2回までやり直します。やり直して合格したものは、結果に `flaky` と出ます。

### 新しい不具合を見つけたとき

`regression.spec.js` に、「正しくはこう動くはず」というテストを `test.fail(` で書いておくと、直すまでは失敗しても合格と数えます。
不具合を直すと `Expected to fail, but passed` と出て赤くなるので、`test.fail(` を `test(` に変えてください。

## 日本語入力をどこまで確かめているか

| 環境 | 確かめ方 |
|---|---|
| MacのSafari | Mac標準の日本語入力を本当に動かして、変換して確定する |
| AndroidエミュレータのChrome | 画面に出たGboardのキーを本当にたたき、フリック入力と変換候補で「漢字」と入れる |
| WindowsのChrome、Edge | ブラウザの変換処理（未確定の文字と確定）を実際に通す。日本語入力ソフトは動かさない |
| Firefox、iPhoneシミュレータのSafari | 「変換中のキーが届いてから文字が入る」という順番だけを再現する |

## 自動テストでは確かめられないこと

- **WindowsのMicrosoft IMEやGoogle日本語入力**
- **iPhoneの画面のキーボード**: Safariを自動で動かしている間は、キーボードが画面に出ません。キーを押した合図は届きますが文字が入らないので、文字を入れるところはテストが代わりに行っています。タップでキーボードが出るか、フリック入力、予測変換は手で確かめます。
- **Androidの、Gboardの12キー以外のキーボード**: QWERTY配列、メーカー独自のキーボードなど
- **iPhoneシミュレータで飛ばしている3件**: 横向きへの回転、長押しで開いたあとの日本語入力、画面のキーボードにないDeleteキー
- **実機だけの動き**: iPhoneやAndroidの機種による違い

これらは `npm run manual` で確かめます。表示されたアドレスをPCや、同じWi-Fiのスマートフォンで開くと、入力できる表と確認リストが出ます。Windowsが通信の許可を聞いてきたら「プライベートネットワーク」だけを許可してください。

## Jspreadsheetの別の版で試す

ふだんはREADMEにある5.0.0で動かします。別の版で試すときは次のようにします。

```
npm install --no-save jspreadsheet-ce@5.0.4
npm test
```

元に戻すには `npm ci` を実行します。
