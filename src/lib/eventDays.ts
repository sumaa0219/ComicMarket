/**
 * 開催日の定義
 * 開催日数が変わったらここだけを変更する。
 */

/** 開催日（circle.day に入る値） */
export const EVENT_DAYS = ["1", "2", "3"] as const;

export type EventDay = (typeof EVENT_DAYS)[number];

/** 開催日の表示名 */
export const EVENT_DAY_LABELS: Record<EventDay, string> = {
  "1": "1日目",
  "2": "2日目",
  "3": "3日目",
};

/** 開催日の表示名（未知の値でも落ちないよう "N日目" にする） */
export function eventDayLabel(day: string): string {
  return (EVENT_DAY_LABELS as Record<string, string | undefined>)[day] ?? `${day}日目`;
}

/** 全開催日を同じ値にした { "1": value, ... } */
export function eventDaysRecord<T>(value: T): Record<EventDay, T> {
  return Object.fromEntries(EVENT_DAYS.map((day) => [day, value])) as Record<EventDay, T>;
}
