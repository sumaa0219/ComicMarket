import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_FIRESTORE_DATABASE_ID,
  InvalidFirestoreDatabaseIdError,
  getConfiguredFirestoreDatabaseId,
  resolveFirestoreDatabaseId,
} from "@/lib/firestoreDatabase";

describe("resolveFirestoreDatabaseId", () => {
  it.each([undefined, null, "", "   ", "(default)", " (default) "])("%j → デフォルト DB", (raw) => {
    expect(resolveFirestoreDatabaseId(raw)).toBe(DEFAULT_FIRESTORE_DATABASE_ID);
  });

  it.each(["c107", "c107-test", "comicmarket-2026", "abcd", "a".repeat(63)])("%s → 名前付き DB", (raw) => {
    expect(resolveFirestoreDatabaseId(raw)).toBe(raw);
  });

  it("前後の空白は除く", () => {
    expect(resolveFirestoreDatabaseId(" c107 ")).toBe("c107");
  });

  it.each([
    "abc", // 短すぎる
    "a".repeat(64), // 長すぎる
    "C107", // 大文字
    "c107_test", // アンダースコア
    "c107.test",
    "107c", // 数字始まり
    "-c107",
    "c107-", // 末尾ハイフン
    "コミケ",
  ])("%s → エラー", (raw) => {
    expect(() => resolveFirestoreDatabaseId(raw)).toThrow(InvalidFirestoreDatabaseIdError);
    expect(() => resolveFirestoreDatabaseId(raw)).toThrow(/NEXT_PUBLIC_FIRESTORE_DATABASE_ID/);
  });
});

describe("getConfiguredFirestoreDatabaseId", () => {
  it("環境変数が未設定ならデフォルト DB", () => {
    vi.stubEnv("NEXT_PUBLIC_FIRESTORE_DATABASE_ID", undefined);
    expect(getConfiguredFirestoreDatabaseId()).toBe("(default)");
  });

  it("環境変数の値を使う", () => {
    vi.stubEnv("NEXT_PUBLIC_FIRESTORE_DATABASE_ID", "c107");
    expect(getConfiguredFirestoreDatabaseId()).toBe("c107");
  });

  it("不正値なら分かりやすいエラー", () => {
    vi.stubEnv("NEXT_PUBLIC_FIRESTORE_DATABASE_ID", "Bad_DB");
    expect(() => getConfiguredFirestoreDatabaseId()).toThrow(/"Bad_DB"/);
  });
});
