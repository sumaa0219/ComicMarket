/**
 * firebase.ts / firebase_admin.ts / db.ts / db_v2.ts が
 * NEXT_PUBLIC_FIRESTORE_DATABASE_ID で選んだ DB を使うことの確認（Firebase SDK はすべてモック）
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  clientApp: { name: "client-app" },
  adminApp: { name: "admin-app" },
  clientGetFirestore: vi.fn((_app: unknown, databaseId?: string) => ({ kind: "client-firestore", databaseId })),
  adminGetFirestore: vi.fn((_app: unknown, databaseId?: string) => ({ kind: "admin-firestore", databaseId })),
  connectFirestoreEmulator: vi.fn(),
  doc: vi.fn((firestore: unknown, ...path: string[]) => ({ firestore, path: path.join("/") })),
  collection: vi.fn((firestore: unknown, ...path: string[]) => ({ firestore, path: path.join("/") })),
  setDoc: vi.fn(async () => {}),
  getDocs: vi.fn(async () => ({ docs: [] })),
}));

vi.mock("firebase/app", () => ({
  getApps: () => [],
  initializeApp: () => sdk.clientApp,
}));
vi.mock("firebase/auth", () => ({ getAuth: () => ({}) }));
vi.mock("firebase/storage", () => ({
  getStorage: () => ({}),
  ref: () => ({}),
  getDownloadURL: vi.fn(),
  uploadBytes: vi.fn(),
}));
vi.mock("firebase/performance", () => ({ getPerformance: () => null }));
vi.mock("firebase/firestore", () => ({
  getFirestore: sdk.clientGetFirestore,
  connectFirestoreEmulator: sdk.connectFirestoreEmulator,
  doc: sdk.doc,
  collection: sdk.collection,
  setDoc: sdk.setDoc,
  getDocs: sdk.getDocs,
  getDoc: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
}));
vi.mock("firebase-admin", () => {
  const admin = {
    apps: [],
    initializeApp: () => sdk.adminApp,
    app: () => sdk.adminApp,
    credential: { cert: (c: unknown) => c },
    storage: () => ({ bucket: () => ({ file: vi.fn() }) }),
    // 旧実装（admin.firestore）が呼ばれたら失敗させる
    firestore: () => { throw new Error("admin.firestore() はデフォルト DB 固定なので使わない") },
  };
  return { default: admin, ...admin };
});
vi.mock("firebase-admin/firestore", () => ({ getFirestore: sdk.adminGetFirestore }));

const dummyCredential = Buffer.from(JSON.stringify({
  projectId: "demo-comicmarket",
  privateKey: "dummy",
  clientEmail: "dummy@example.com",
})).toString("base64");

beforeEach(() => {
  vi.resetModules();
  sdk.clientGetFirestore.mockClear();
  sdk.adminGetFirestore.mockClear();
  sdk.connectFirestoreEmulator.mockClear();
  sdk.doc.mockClear();
  sdk.collection.mockClear();
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_CONFIG_BASE64", "");
  vi.stubEnv("NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST", "");
  vi.stubEnv("FIREBASE_ADMIN_CREDENTIAL_BASE64", dummyCredential);
});

describe.each([
  [undefined, "(default)"],
  ["", "(default)"],
  ["(default)", "(default)"],
  ["c107", "c107"],
])("NEXT_PUBLIC_FIRESTORE_DATABASE_ID=%j", (envValue, expectedId) => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_FIRESTORE_DATABASE_ID", envValue);
  });

  it(`firebase.ts は getFirestore(app, "${expectedId}") を呼ぶ`, async () => {
    const mod = await import("@/lib/firebase");
    expect(sdk.clientGetFirestore).toHaveBeenCalledTimes(1);
    expect(sdk.clientGetFirestore).toHaveBeenCalledWith(sdk.clientApp, expectedId);
    expect(mod.firestoreDatabaseId).toBe(expectedId);
    expect(mod.firestore).toEqual({ kind: "client-firestore", databaseId: expectedId });
    expect(sdk.connectFirestoreEmulator).not.toHaveBeenCalled();
  });

  it(`firebase_admin.ts は firebase-admin/firestore の getFirestore(adminApp, "${expectedId}") を呼ぶ`, async () => {
    const mod = await import("@/lib/firebase_admin");
    expect(sdk.adminGetFirestore).toHaveBeenCalledTimes(1);
    expect(sdk.adminGetFirestore).toHaveBeenCalledWith(sdk.adminApp, expectedId);
    expect(mod.firestoreDatabaseId).toBe(expectedId);
    expect(mod.firestore).toEqual({ kind: "admin-firestore", databaseId: expectedId });
  });

  it("db.ts と db_v2.ts は firebase.ts と同じ firestore を使う", async () => {
    const { firestore } = await import("@/lib/firebase");
    const db = await import("@/lib/db");
    const dbV2 = await import("@/lib/db_v2");
    const circle = { name: "テスト", day: "3", wing: "east", place: "ア01a" } as const;

    vi.spyOn(console, "log").mockImplementation(() => {});
    await db.addCircle(circle, "00000000-0000-4000-8000-000000000001");
    await db.getAllCircles();
    await dbV2.addCircle(circle);
    await dbV2.getAllItems();

    const used = [...sdk.doc.mock.calls, ...sdk.collection.mock.calls].map(([fs]) => fs);
    expect(used.length).toBeGreaterThanOrEqual(4);
    for (const fs of used) expect(fs).toBe(firestore);
  });
});

describe("不正な NEXT_PUBLIC_FIRESTORE_DATABASE_ID", () => {
  it("firebase.ts の読み込み時に分かりやすいエラーになる", async () => {
    vi.stubEnv("NEXT_PUBLIC_FIRESTORE_DATABASE_ID", "Bad_DB");
    await expect(import("@/lib/firebase")).rejects.toThrow(/NEXT_PUBLIC_FIRESTORE_DATABASE_ID の値 "Bad_DB"/);
    expect(sdk.clientGetFirestore).not.toHaveBeenCalled();
  });

  it("firebase_admin.ts の読み込み時に分かりやすいエラーになる", async () => {
    vi.stubEnv("NEXT_PUBLIC_FIRESTORE_DATABASE_ID", "ab");
    await expect(import("@/lib/firebase_admin")).rejects.toThrow(/NEXT_PUBLIC_FIRESTORE_DATABASE_ID/);
    expect(sdk.adminGetFirestore).not.toHaveBeenCalled();
  });
});

describe("NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST", () => {
  it("設定時はエミュレータに接続する", async () => {
    vi.stubEnv("NEXT_PUBLIC_FIRESTORE_DATABASE_ID", "c107");
    vi.stubEnv("NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST", "127.0.0.1:8080");
    const { firestore } = await import("@/lib/firebase");
    expect(sdk.connectFirestoreEmulator).toHaveBeenCalledWith(firestore, "127.0.0.1", 8080);
  });
});
