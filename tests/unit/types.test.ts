import { describe, expect, it } from "vitest";
import { EVENT_DAYS } from "@/lib/eventDays";
import { circle, circleCondition, circleWithID } from "@/lib/types";

const baseCircle = {
  name: "テストサークル",
  wing: "east",
  place: "ア01a",
} as const;

describe("circle スキーマの day", () => {
  it("開催日は 1〜3 日目", () => {
    expect(EVENT_DAYS).toEqual(["1", "2", "3"]);
  });

  it.each(["1", "2", "3"])("day=%s を受け付ける", (day) => {
    const result = circle.safeParse({ ...baseCircle, day });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.day).toBe(day);
  });

  it.each(["0", "4", "", 1, 3, null, undefined])("day=%j を拒否する", (day) => {
    expect(circle.safeParse({ ...baseCircle, day }).success).toBe(false);
  });

  it("既存データ（day=1/2）を ID 付きで読める", () => {
    for (const day of ["1", "2"]) {
      const parsed = circleWithID.parse({
        ...baseCircle,
        day,
        id: "0b9a0b44-3b1c-4b5e-9a3e-8f6f7d3c2a10",
        deleted: false,
      });
      expect(parsed.day).toBe(day);
    }
  });
});

describe("circleCondition スキーマの days", () => {
  it("既定値は 3 日分すべて true", () => {
    expect(circleCondition.parse({}).days).toEqual({ "1": true, "2": true, "3": true });
  });

  it("条件に無い日付キーは true で補う（旧形式の条件 {1,2} でも落ちない）", () => {
    const parsed = circleCondition.parse({ days: { "1": false, "2": true } });
    expect(parsed.days).toEqual({ "1": false, "2": true, "3": true });
  });

  it("未知の日付キーは無視する", () => {
    const parsed = circleCondition.parse({ days: { "1": true, "4": false } });
    expect(parsed.days).toEqual({ "1": true, "2": true, "3": true });
  });
});
