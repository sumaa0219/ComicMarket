# ComicMarket

コミックマーケットの買い物リスト（サークル・商品・購入者）を管理する Next.js 14 アプリ。
データは Firebase（Firestore・Storage・Authentication）に保存する。
Discord BOT（[ComicMarketAutoMapping](https://github.com/sumaa0219/ComicMarketAutoMapping)）は `/api/db/*` を HTTP で読む。

## セットアップ

```bash
corepack enable
pnpm install
cp .env.example .env.local   # 値を埋める
pnpm dev
```

| コマンド | 内容 |
|---|---|
| `pnpm dev` | 開発サーバー |
| `pnpm build` | 本番ビルド（`SENTRY_ORG`・`SENTRY_PROJECT`・`SENTRY_AUTH_TOKEN` が必要） |
| `pnpm test` | 単体テスト（vitest） |
| `pnpm test:emulator` | Firestore エミュレータを使う結合テスト（Java 11 以上が必要） |

環境変数は [.env.example](.env.example) を参照。

## 開催日（3日開催）

開催日は [src/lib/eventDays.ts](src/lib/eventDays.ts) の `EVENT_DAYS` と `EVENT_DAY_LABELS` の1か所で定義している。
`circle.day` のスキーマ、検索条件 `circleCondition.days`、各画面の日付ボタン・表示はすべてここから生成される。
開催日数が変わったらこのファイルだけを変更する。既存データの `"1"`・`"2"` はそのまま有効。

## Firestore データベースの切替

環境変数 `NEXT_PUBLIC_FIRESTORE_DATABASE_ID` だけで、使う Firestore データベースを切り替えられる。
Firebase プロジェクトを毎回作り直さずに、イベントごとに新しい DB を使える。

| 値 | 使う DB |
|---|---|
| 未設定・空・`(default)` | デフォルト DB（従来どおり） |
| `c107` などの名前 | その名前の DB |

- クライアント（`src/lib/firebase.ts`）とサーバー（`src/lib/firebase_admin.ts`）の両方が同じ値を使う。解決処理は [src/lib/firestoreDatabase.ts](src/lib/firestoreDatabase.ts)。
- 名前は小文字英数字とハイフンで 4〜63 文字（先頭は英小文字、末尾はハイフン以外）。不正な値だと起動時に分かりやすいエラーになる。
- `NEXT_PUBLIC_` の値はビルド時に埋め込まれる。**値を変えたら再ビルド・再デプロイが必要**（Vercel なら環境変数を変えたあと Redeploy）。
- 切り替えても既存の DB のデータは変更・移行されない。新しい DB は空から始まる。

### 新しい DB の作り方

```bash
# ログインと対象プロジェクトの確認
pnpm exec firebase login
pnpm exec firebase projects:list

# DB を作る（ロケーションは既存 DB に合わせる。例: 東京 asia-northeast1）
pnpm exec firebase firestore:databases:create c107 --location=asia-northeast1 --project <プロジェクトID>

# 作成されたか確認
pnpm exec firebase firestore:databases:list --project <プロジェクトID>
```

作成後に `NEXT_PUBLIC_FIRESTORE_DATABASE_ID=c107` を設定して再デプロイする。
Google Cloud コンソール（Firestore → データベースを作成）から作ってもよい。

### セキュリティルールのデプロイ

**セキュリティルールは DB ごとに設定する。新しい DB にもルールをデプロイしないと、クライアントから読み書きできない（または意図せず開いたままになる）。**

このリポジトリの `firebase.json` はエミュレータ設定だけで、ルールファイルは含んでいない。
デプロイするときは、現在デフォルト DB に適用しているルールを Firebase コンソールから `firestore.rules` に保存し、
`firebase.json` の `firestore` を DB ごとの配列にする。

```json
{
  "firestore": [
    { "database": "(default)", "rules": "firestore.rules" },
    { "database": "c107", "rules": "firestore.rules" }
  ]
}
```

```bash
pnpm exec firebase deploy --only firestore:rules --project <プロジェクトID>
```

配列に書いたすべての DB にルールがデプロイされる。デフォルト DB のルールを変えたくない場合は、
配列から `(default)` を外してからデプロイする。

### Storage は共有

Cloud Storage（お品書き画像）は DB を切り替えても**同じバケットを共有**する。
画像のパスは `/<サークルID>/<ファイル名>` で、サークル ID は UUID なので DB 間で衝突はしないが、
古い DB のサークルの画像も同じバケットに残る。不要になった画像は手動で削除する。
Storage のセキュリティルールも DB とは別に管理される。

## テスト

```bash
pnpm test           # 単体テスト
pnpm test:emulator  # Firestore エミュレータでデフォルト DB と名前付き DB を切り替えて CRUD と /api/db/* を確認
```

`pnpm test:emulator` は `firebase emulators:exec` で `demo-comicmarket` プロジェクトのエミュレータを起動して実行する
（`demo-` で始まるプロジェクトは本番の Firebase に接続しない）。Java 11 以上が必要。

ローカルでエミュレータに繋いで開発する場合:

```bash
pnpm exec firebase emulators:start --only firestore --project demo-comicmarket
# 別のターミナルで
NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-comicmarket \
NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 \
NEXT_PUBLIC_FIRESTORE_DATABASE_ID=c107 pnpm dev
```

エミュレータに向くのは Firestore だけ。ログイン（Authentication）や Storage は設定どおりのプロジェクトに接続する。
