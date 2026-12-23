# 綻び織りのツムギ

オリジナルの2D横スクロール・メトロイドヴァニア。単一HTML + Canvas 2D + TypeScript、画像・音声アセットなし（図形描画と WebAudio 合成音のみ）。

- 8エリア / 186部屋 / 収集アイテム50（主要能力9）/ ボス8 / エンディング
- 想定プレイ時間: 初回クリア約9〜10時間（プレイテスト見積もり）

## 遊び方
`dist/index.html` をブラウザで開く。

PC はキーボード＋マウスで、2 つのキーセットを同時に受け付けます（切替操作なし。案内文は最後に使ったセットの表記で出ます）。

| 操作 | セットA（矢印＋ZXC） | セットB 左手 | B-マウス（右手） | B-キー（右手） |
|---|---|---|---|---|
| 移動 | ← → | A D | | |
| 上・下（↑ セーブ・扉・刺繍文 / ↓ 下突き照準・天上糸の溜め） | ↑ ↓ | W S | | |
| ジャンプ（空中で再押し=二段） | Z | Space | | |
| 攻撃（空中で↓+攻撃=下突き、長押しで投げ針） | X | | 左クリック | J / Enter |
| ダッシュ | C | | 右クリック | K |
| 鉤糸 | V | E | サイドボタン（前・戻る） | L |
| 染め替え | F | F | | U |
| 縫い直し（回復・長押し） | R | R | | I |
| 重錘 | 空中で ↓ + Z | 空中で S + Space | | |
| 滑空 | 空中でジャンプ長押し | 同左 | | |
| 天上糸 | 地上で ↓ を0.6秒 → Z | 地上で S を0.6秒 → Space | | |
| 地図 | M | Tab | | |
| ポーズ | Esc | Esc / P | | |
| メニューの決定 | Z / X | Space | 左クリック | J / Enter |

- マウスは照準に使いません（右クリックメニュー・ホイール・中ボタン・戻る/進むはゲーム中は無効）。Shift・Ctrl は割り当てていません。
- 中断メニューの「操作一覧」でも同じ表を見られます。ゲームパッド（標準配置）・タッチ操作にも対応（`docs/MOBILE.md`）。

詳細は `docs/DESIGN.md` §3。

## 開発
```
npm install
npm run build      # dist/index.html を生成
npm run typecheck
npm run validate   # 部屋データ検証 + 能力ゲート到達可能性ソルバー（約4分）
```

## 制作プロセス
デザイナー / 実装者 / プレイテスター / コードレビュワーの4役をそれぞれ別のAIエージェントに割り当てて開発（`docs/PROCESS.md`）。

- `docs/DESIGN.md` — 設計書・仮説・ラウンドごとの仕様変更（§12）・残課題
- `docs/DESIGN_CHANGELOG.md` — 1ラウンド1変更の記録
- `docs/playtest/round-*.md` — プレイテスト報告（仮説の判定）
- `docs/review/round-*.md` — バグレビュー
- `docs/IMPL_NOTES.md` — 実装者の解釈メモ

## 公開（GitHub Pages）

`dist/` を `.github/workflows/pages.yml` が GitHub Pages に公開します（`dist/` を含む push で自動実行、Actions タブから手動実行も可）。
初回のみリポジトリの Settings → Pages → Source を「GitHub Actions」に設定してください。
公開 URL: `https://<owner>.github.io/metroidvania/`（スマホでは「ホーム画面に追加」で全画面・オフライン起動）。
