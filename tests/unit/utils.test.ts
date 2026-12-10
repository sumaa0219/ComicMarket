import { describe, expect, it, vi } from "vitest";

// utils.ts は db.ts（= firebase）を import するので、DB 層はモックにする
vi.mock("@/lib/db", () => ({ getCircle: vi.fn() }));

import type { CircleCondition, CircleWithID } from "@/lib/types";
import { circleToDatePlaceString, isMatchCondition, sortCircleByDP } from "@/lib/utils";

function makeCircle(day: string, overrides: Partial<CircleWithID> = {}): CircleWithID {
  return {
    id: `00000000-0000-4000-8000-00000000000${day}`,
    name: `サークル${day}`,
    day: day as CircleWithID["day"],
    wing: "east",
    place: "ア01a",
    deleted: false,
    ...overrides,
  };
}

const allDays: CircleCondition["days"] = { "1": true, "2": true, "3": true };
function condition(days: Record<string, boolean>): CircleCondition {
  return {
    name: "",
    place: "",
    days: days as CircleCondition["days"],
    wings: { west: true, east: true, south: true },
    excludeDeleted: true,
  };
}

const circles = ["1", "2", "3"].map((day) => makeCircle(day));
const matchedDays = (cond: CircleCondition) =>
  circles.filter((c) => isMatchCondition(cond, c)).map((c) => c.day);

describe("isMatchCondition の日付フィルタ", () => {
  it("3 日分すべて選択なら全サークルが残る", () => {
    expect(matchedDays(condition(allDays))).toEqual(["1", "2", "3"]);
  });

  it.each([
    [{ "1": true, "2": false, "3": false }, ["1"]],
    [{ "1": false, "2": true, "3": false }, ["2"]],
    [{ "1": false, "2": false, "3": true }, ["3"]],
    [{ "1": true, "2": false, "3": true }, ["1", "3"]],
    [{ "1": false, "2": false, "3": false }, []],
  ])("days=%j → %j", (days, expected) => {
    expect(matchedDays(condition(days))).toEqual(expected);
  });

  it("条件に 3 日目のキーが無くても落ちず、3 日目は絞り込まない", () => {
    expect(matchedDays(condition({ "1": false, "2": true }))).toEqual(["2", "3"]);
  });

  it("条件に未知の日付キーがあっても落ちない", () => {
    expect(matchedDays(condition({ ...allDays, "4": false }))).toEqual(["1", "2", "3"]);
  });

  it("day が開催日以外のサークルは一致しない", () => {
    const bad = makeCircle("1", { day: "4" as CircleWithID["day"] });
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
    expect(isMatchCondition(condition(allDays), bad)).toBe(false);
  });

  it("削除済みは excludeDeleted で除外される", () => {
    const deleted = makeCircle("3", { deleted: true });
    expect(isMatchCondition(condition(allDays), deleted)).toBe(false);
  });
});

describe("日付の表示・並び替え", () => {
  it("3 日目の表示", () => {
    expect(circleToDatePlaceString(makeCircle("3"))).toBe("3日目 東ア01a");
  });

  it("日付順に並ぶ", () => {
    const sorted = sortCircleByDP([makeCircle("3"), makeCircle("1"), makeCircle("2")]);
    expect(sorted.map((c) => c.day)).toEqual(["1", "2", "3"]);
  });
});
