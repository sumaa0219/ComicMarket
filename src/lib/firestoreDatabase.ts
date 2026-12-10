/**
 * 使用する Firestore データベースの解決
 *
 * 環境変数 NEXT_PUBLIC_FIRESTORE_DATABASE_ID で切り替える（クライアント・サーバー共通）。
 * - 未設定・空文字・"(default)" → デフォルト DB
 * - それ以外 → その名前のデータベース（例: "c107"）
 */

/** デフォルト DB の ID（Firestore の予約名） */
export const DEFAULT_FIRESTORE_DATABASE_ID = "(default)";

/**
 * Firestore の名前付きデータベース ID の形式
 * 小文字英数字とハイフンで 4〜63 文字。先頭は英小文字、末尾はハイフン不可（Firestore の命名規則）。
 */
const DATABASE_ID_PATTERN = /^[a-z][a-z0-9-]{2,61}[a-z0-9]$/;

export class InvalidFirestoreDatabaseIdError extends Error {
  constructor(value: string) {
    super(
      `NEXT_PUBLIC_FIRESTORE_DATABASE_ID の値 "${value}" は Firestore のデータベース ID として使えません。` +
      `小文字英数字とハイフンで 4〜63 文字（先頭は英小文字、末尾はハイフン以外）にするか、` +
      `デフォルト DB を使う場合は未設定・空・"(default)" にしてください。`
    );
    this.name = "InvalidFirestoreDatabaseIdError";
  }
}

/**
 * 環境変数の値からデータベース ID を求める
 * @param raw 環境変数の値
 * @returns デフォルト DB なら "(default)"、それ以外は名前付き DB の ID
 * @throws InvalidFirestoreDatabaseIdError ID の形式が不正なとき
 */
export function resolveFirestoreDatabaseId(raw: string | undefined | null): string {
  const value = (raw ?? "").trim();
  if (value === "" || value === DEFAULT_FIRESTORE_DATABASE_ID) {
    return DEFAULT_FIRESTORE_DATABASE_ID;
  }
  if (!DATABASE_ID_PATTERN.test(value)) {
    throw new InvalidFirestoreDatabaseIdError(value);
  }
  return value;
}

/** デフォルト DB かどうか */
export function isDefaultFirestoreDatabase(databaseId: string): boolean {
  return databaseId === DEFAULT_FIRESTORE_DATABASE_ID;
}

/**
 * 設定されているデータベース ID
 * Next.js がクライアント向けに値を埋め込めるよう、process.env.NEXT_PUBLIC_... を直接参照する。
 */
export function getConfiguredFirestoreDatabaseId(): string {
  return resolveFirestoreDatabaseId(process.env.NEXT_PUBLIC_FIRESTORE_DATABASE_ID);
}
