/**
 * Firestore エミュレータを使った結合テスト
 * デフォルト DB と名前付き DB を NEXT_PUBLIC_FIRESTORE_DATABASE_ID で切り替えて、
 * db.ts の CRUD と /api/db/* のハンドラが動くこと、2 つの DB のデータが混ざらないことを確認する。
 *
 * 実行: pnpm test:emulator（firebase emulators:exec が FIRESTORE_EMULATOR_HOST を設定する）
 */
import { generateKeyPairSync } from "node:crypto";
import type { NextApiRequest, NextApiResponse } from "next";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST ?? "";
const PROJECT_ID = process.env.GCLOUD_PROJECT ?? "demo-comicmarket";
const NAMED_DB = "emu-named-db";

// 本番に接続しないための安全装置
if (!EMULATOR_HOST) {
  throw new Error("FIRESTORE_EMULATOR_HOST が未設定です。pnpm test:emulator で実行してください");
}
if (!PROJECT_ID.startsWith("demo-")) {
  throw new Error(`エミュレータ専用の demo- プロジェクトで実行してください（現在: ${PROJECT_ID}）`);
}

const demoFirebaseConfig = Buffer.from(JSON.stringify({
  apiKey: "demo-api-key",
  authDomain: `${PROJECT_ID}.firebaseapp.com`,
  projectId: PROJECT_ID,
  storageBucket: `${PROJECT_ID}.appspot.com`,
  appId: "1:000000000000:web:0000000000000000",
})).toString("base64");

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const demoAdminCredential = Buffer.from(JSON.stringify({
  projectId: PROJECT_ID,
  clientEmail: `test@${PROJECT_ID}.iam.gserviceaccount.com`,
  privateKey: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
})).toString("base64");

function restDocumentsUrl(databaseId: string, path = "") {
  return `http://${EMULATOR_HOST}/v1/projects/${PROJECT_ID}/databases/${databaseId}/documents${path}`;
}

async function clearDatabase(databaseId: string) {
  const res = await fetch(`http://${EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/${databaseId}/documents`, { method: "DELETE" });
  expect(res.ok).toBe(true);
}

/** REST API でコレクションの文書 ID と tag を取得（SDK を介さずに DB の中身を見る） */
async function listByRest(databaseId: string, collection: string): Promise<{ id: string; tag?: string }[]> {
  const res = await fetch(restDocumentsUrl(databaseId, `/${collection}?pageSize=1000`));
  const json = await res.json() as { documents?: { name: string; fields: Record<string, { stringValue?: string }> }[] };
  return (json.documents ?? []).map((d) => ({
    id: d.name.split("/").pop()!,
    tag: d.fields.name?.stringValue,
  }));
}

/** API ハンドラを呼んで JSON を受け取る */
async function callApi<T>(handler: (req: NextApiRequest, res: NextApiResponse<T>) => unknown): Promise<{ status: number; body: T }> {
  let status = 0;
  let body: T | undefined;
  const res = {
    status(code: number) { status = code; return res; },
    json(data: T) { body = data; return res; },
  } as unknown as NextApiResponse<T>;
  await handler({ method: "GET", query: {} } as NextApiRequest, res);
  return { status, body: body as T };
}

async function loadModules(databaseId: string) {
  vi.resetModules();
  process.env.NEXT_PUBLIC_FIREBASE_CONFIG_BASE64 = demoFirebaseConfig;
  process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST = EMULATOR_HOST;
  process.env.NEXT_PUBLIC_FIRESTORE_DATABASE_ID = databaseId === "(default)" ? "" : databaseId;
  process.env.FIREBASE_ADMIN_CREDENTIAL_BASE64 = demoAdminCredential;
  return {
    firebase: await import("@/lib/firebase"),
    db: await import("@/lib/db"),
    circleApi: (await import("@/pages/api/db/circle/index")).default,
    itemApi: (await import("@/pages/api/db/item")).default,
    userApi: (await import("@/pages/api/db/user")).default,
    sortByPriorityApi: (await import("@/pages/api/db/sortbypriority")).default,
  };
}

const created: Record<string, { circleIds: string[]; itemIds: string[]; userIds: string[] }> = {};

beforeAll(async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  await clearDatabase("(default)");
  await clearDatabase(NAMED_DB);
});

afterAll(async () => {
  await clearDatabase("(default)");
  await clearDatabase(NAMED_DB);
});

describe.each([
  ["(default)", "DEF"],
  [NAMED_DB, "NAMED"],
] as const)("データベース %s", (databaseId, tag) => {
  let m: Awaited<ReturnType<typeof loadModules>>;
  const ids = { circleIds: [] as string[], itemIds: [] as string[], userIds: [] as string[] };
  created[databaseId] = ids;

  beforeAll(async () => {
    m = await loadModules(databaseId);
  });

  it("firebase.ts が選んだ DB を使っている", () => {
    expect(m.firebase.firestoreDatabaseId).toBe(databaseId);
    expect((m.firebase.firestore as unknown as { _databaseId: { database: string } })._databaseId.database).toBe(databaseId);
  });

  it("サークルの追加・取得（1〜3日目）", async () => {
    for (const day of ["1", "2", "3"] as const) {
      const c = await m.db.addCircle({ name: `${tag}-サークル${day}`, day, wing: "east", place: `ア0${day}a` });
      ids.circleIds.push(c.id);
      const got = await m.db.getCircle(c.id);
      expect(got).toMatchObject({ id: c.id, name: `${tag}-サークル${day}`, day, deleted: false });
    }
    const all = await m.db.getAllCircles();
    expect(all.map((c) => c.name).sort()).toEqual([`${tag}-サークル1`, `${tag}-サークル2`, `${tag}-サークル3`]);
  });

  it("サークルの更新・削除", async () => {
    const [id1, id2] = ids.circleIds;
    const c1 = await m.db.getCircle(id1);
    await m.db.updateCircle({ ...c1, day: "3", place: "ア99b" }, id1);
    expect(await m.db.getCircle(id1)).toMatchObject({ day: "3", place: "ア99b" });

    await m.db.removeCircle(id2);
    expect((await m.db.getCircle(id2)).deleted).toBe(true);
    // 論理削除なので一覧には残る
    expect((await m.db.getAllCircles()).length).toBe(3);
  });

  it("商品の追加・購入者・優先度・取得", async () => {
    const circleId = ids.circleIds[2];
    const item = await m.db.addItem({ circleId, name: `${tag}-商品`, price: 500, users: [] });
    ids.itemIds.push(item.id);

    await m.db.addBuyer(item.id, { uid: `${tag}-user-a`, count: 1, priority: 2 });
    await m.db.addBuyer(item.id, { uid: `${tag}-user-b`, count: 2, priority: 1 });
    await m.db.updatePriority(item.id, `${tag}-user-a`, 5);
    let got = await m.db.getItem(item.id);
    expect(got.users).toEqual([
      { uid: `${tag}-user-a`, count: 1, priority: 5 },
      { uid: `${tag}-user-b`, count: 2, priority: 1 },
    ]);

    await m.db.removeBuyer(item.id, `${tag}-user-a`);
    got = await m.db.getItem(item.id);
    expect(got.users.map((u) => u.uid)).toEqual([`${tag}-user-b`]);

    await m.db.updateItem({ ...got, price: 700 }, item.id);
    expect((await m.db.getItem(item.id)).price).toBe(700);

    expect((await m.db.getAllItems(circleId)).map((i) => i.id)).toEqual([item.id]);
    expect((await m.db.getAllItems(ids.circleIds[0]))).toEqual([]);
    expect((await m.db.getAllItems()).length).toBe(1);
  });

  it("ユーザーの追加・更新・取得", async () => {
    const uid = `${tag}-user-b`;
    const fakeUser = { uid, displayName: `${tag}-ユーザー`, photoURL: "https://example.com/a.png" };
    await m.db.addUser(fakeUser as unknown as Parameters<typeof m.db.addUser>[0]);
    ids.userIds.push(uid);
    // overwrite=false なら既存を上書きしない
    await m.db.addUser({ ...fakeUser, displayName: "上書きされない" } as unknown as Parameters<typeof m.db.addUser>[0]);
    expect(await m.db.getUser(uid)).toEqual({ id: uid, name: `${tag}-ユーザー`, photoURL: fakeUser.photoURL });

    await m.db.updateUserName(uid, `${tag}-改名`);
    expect((await m.db.getUser(uid)).name).toBe(`${tag}-改名`);
    expect((await m.db.getAllUsers()).map((u) => u.id)).toEqual([uid]);
  });

  it("/api/db/circle はサークル ID をキーにしたオブジェクトを返す（形式は従来どおり）", async () => {
    const { status, body } = await callApi(m.circleApi);
    expect(status).toBe(200);
    expect(Object.keys(body).sort()).toEqual([...ids.circleIds].sort());
    for (const [id, c] of Object.entries(body)) {
      expect(c.id).toBe(id);
      expect(Object.keys(c).sort()).toEqual(["day", "deleted", "id", "name", "place", "wing"]);
      expect(c.name.startsWith(`${tag}-`)).toBe(true);
    }
    expect(Object.values(body).map((c) => c.day).sort()).toEqual(["2", "3", "3"]);
  });

  it("/api/db/item・/api/db/user", async () => {
    const items = await callApi(m.itemApi);
    expect(items.status).toBe(200);
    expect(Object.keys(items.body)).toEqual(ids.itemIds);
    expect(items.body[ids.itemIds[0]]).toMatchObject({ name: `${tag}-商品`, price: 700, circleId: ids.circleIds[2] });

    const users = await callApi(m.userApi);
    expect(users.status).toBe(200);
    expect(users.body).toEqual({ [`${tag}-user-b`]: { id: `${tag}-user-b`, name: `${tag}-改名`, photoURL: "https://example.com/a.png" } });
  });

  it("/api/db/sortbypriority", async () => {
    const { status, body } = await callApi(m.sortByPriorityApi);
    expect(status).toBe(200);
    expect(body).toContainEqual({
      circleId: ids.circleIds[2],
      itemId: ids.itemIds[0],
      uid: `${tag}-user-b`,
      count: 2,
      priority: 1,
    });
  });
});

describe("2 つの DB のデータが混ざらない", () => {
  it.each(["circles", "items", "users"])("%s", async (collection) => {
    const def = await listByRest("(default)", collection);
    const named = await listByRest(NAMED_DB, collection);
    expect(def.length).toBeGreaterThan(0);
    expect(named.length).toBeGreaterThan(0);
    for (const d of def) expect(d.tag?.startsWith("NAMED-") ?? false).toBe(false);
    for (const d of named) expect(d.tag?.startsWith("DEF-") ?? false).toBe(false);
    const defIds = new Set(def.map((d) => d.id));
    expect(named.filter((d) => defIds.has(d.id))).toEqual([]);

    const key = collection === "circles" ? "circleIds" : collection === "items" ? "itemIds" : "userIds";
    expect(def.map((d) => d.id).sort()).toEqual([...created["(default)"][key]].sort());
    expect(named.map((d) => d.id).sort()).toEqual([...created[NAMED_DB][key]].sort());
  });

  it("firebase_admin.ts（Admin SDK）も名前付き DB だけを読む", async () => {
    vi.resetModules();
    process.env.NEXT_PUBLIC_FIRESTORE_DATABASE_ID = NAMED_DB;
    const admin = await import("@/lib/firebase_admin");
    expect(admin.firestoreDatabaseId).toBe(NAMED_DB);
    const snap = await admin.firestore.collection("circles").get();
    expect(snap.docs.map((d) => d.id).sort()).toEqual([...created[NAMED_DB].circleIds].sort());
    expect(snap.docs.every((d) => String(d.get("name")).startsWith("NAMED-"))).toBe(true);
  });
});
