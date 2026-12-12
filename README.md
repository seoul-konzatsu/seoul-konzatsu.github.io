# ソウル混雑予報 (seoul-konzatsu)

ソウル主要121か所の「いま」と12時間先までの混雑予報を日本語で見る PWA。

## しくみ

- GitHub Actions（`.github/workflows/deploy.yml` → `round.yml`）が、1 回の実行の中で
  「収集 → 検証 → GitHub Pages へ配信」を15分おきに最大22回（5時間半）くり返す。cron は実行を始めるきっかけ。
- ソウル市 API は15分に1回（121か所）まで。新しい実行が来たら、前の実行は配信を終えたところで引き継ぐ。
- ブラウザはソウル市 API を呼ばず、配信された `data/latest.json` だけを5分ごとに読み直す。
- 認証キーを使うのは収集ジョブだけ。

## 実行方法

必要なもの: Node.js 22.18 以上

```sh
npm ci
cp .env.example .env   # 値は自分で入れる（.env は Git 管理外）
npm run dev            # http://localhost:5173
```

| コマンド | 内容 |
|---|---|
| `npm run typecheck` | 型チェック |
| `npm run build` | サイトをビルド（`dist/`） |
| `npm run collect` | 本番と同じ方法でデータを取得し `dist/data/latest.json` に書く |
| `npm run validate` | `dist/data/latest.json` の形式検査 |

## 環境変数・設定（名前のみ）

ローカル（`.env`）:

| 名前 | 必須 | 用途 |
|---|---|---|
| `SEOUL_API_KEY` | 必須 | ソウル市オープンデータの認証キー。`VITE_` を付けない |
| `VITE_SUPABASE_URL` | 任意 | 体感投票の保存先。未設定ならこの端末だけに保存 |
| `VITE_SUPABASE_ANON_KEY` | 任意 | 同上 |
| `VITE_DATA_URL` | 任意 | データの取得先を変える場合だけ |

GitHub リポジトリ設定:

| 名前 | 種類 | 用途 |
|---|---|---|
| `SEOUL_API_KEY` | Actions secret | 収集ジョブ専用 |
| `SITE_URL` | Actions variable | 公開サイトの URL（末尾 `/`）。前回データの取得に使う |
| `BASE_PATH` | Actions variable | サイトの公開パス。未設定なら `/` |

## ライセンス

All rights reserved（オープンソースライセンスはありません）。詳しくは [LICENSE](LICENSE)。
混雑データはソウル特別市「リアルタイム都市データ」で、同市の利用条件に従います。
