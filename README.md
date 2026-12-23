# 綻び織りのツムギ

オリジナルの2D横スクロール・メトロイドヴァニア。単一HTML + Canvas 2D + TypeScript、画像・音声アセットなし（図形描画と WebAudio 合成音のみ）。

- 8エリア / 186部屋 / 収集アイテム50（主要能力9）/ ボス8 / エンディング
- 想定プレイ時間: 初回クリア約9〜10時間（プレイテスト見積もり）

## 遊び方
`dist/index.html` をブラウザで開く。

| 操作 | キー |
|---|---|
| 移動 | ← → / A D |
| ジャンプ（空中で再押し=二段） | Z / Space |
| 攻撃（空中で↓+X=下突き） | X / J |
| ダッシュ | C / K |
| 鉤糸 | V / L |
| 染め替え | F / U |
| 回復（長押し） | R / I |
| 糸車でセーブ・刺繍文を読む | ↑ |
| 天上糸 | 地上で↓を0.6秒長押し→Z |
| 地図 / ポーズ | M・Tab / Esc・Enter |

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
