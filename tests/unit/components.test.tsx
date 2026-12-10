// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
  addCircle: vi.fn(async (circle: object) => ({ ...circle, id: "00000000-0000-4000-8000-0000000000aa", deleted: false })),
  updateCircle: vi.fn(),
  uploadImage: vi.fn(),
  getCircle: vi.fn(),
}));
vi.mock("@/lib/db", () => dbMock);

import AddCircle from "@/components/add/circle";
import { CircleItemContext } from "@/components/add/contexts";
import CircleFilterForm from "@/components/circleFilterForm";
import { CircleSelectorComponent } from "@/components/circleSelector";
import CircleCard from "@/lib/circleCard";
import type { CircleWithID } from "@/lib/types";
import { polyfillFormNamedAccess } from "./formNamedAccess";

polyfillFormNamedAccess();

afterEach(() => {
  cleanup();
});

const circles: CircleWithID[] = ["1", "2", "3"].map((day) => ({
  id: `00000000-0000-4000-8000-00000000000${day}`,
  name: `サークル${day}`,
  day: day as CircleWithID["day"],
  wing: "east",
  place: `ア0${day}a`,
  deleted: false,
}));

function dayInputs(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLInputElement>('input[name="circleDay"]'));
}

describe("CircleSelector", () => {
  it("出店日のチェックボックスを 3 日分描画する", () => {
    const { container } = render(<CircleSelectorComponent circles={circles} />);
    const inputs = dayInputs(container);
    expect(inputs.map((i) => [i.value, i.getAttribute("aria-label"), i.type, i.checked])).toEqual([
      ["1", "1日目", "checkbox", true],
      ["2", "2日目", "checkbox", true],
      ["3", "3日目", "checkbox", true],
    ]);
  });

  it("3 日目のサークルを表示し、3日目を外すと消える", async () => {
    const { container } = render(<CircleSelectorComponent circles={circles} />);
    expect(screen.getByText("サークル3")).toBeTruthy();
    expect(screen.getByText("3日目", { selector: "div" })).toBeTruthy();

    const day3 = dayInputs(container)[2];
    fireEvent.click(day3);
    await waitFor(() => expect(screen.queryByText("サークル3")).toBeNull());
    expect(screen.getByText("サークル1")).toBeTruthy();
    expect(screen.getByText("サークル2")).toBeTruthy();
  });
});

describe("CircleFilterForm", () => {
  it("出店日のチェックボックスを 3 日分描画し、日付で絞り込める", async () => {
    const onChange = vi.fn();
    const { container } = render(
      <CircleFilterForm circles={circles} onChange={onChange} enableCircleSelector={false} />
    );
    const inputs = dayInputs(container);
    expect(inputs.map((i) => i.getAttribute("aria-label"))).toEqual(["1日目", "2日目", "3日目"]);

    // マウント時は全日
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(onChange.mock.lastCall?.[0].map((c: CircleWithID) => c.day)).toEqual(["1", "2", "3"]);

    // 1日目と2日目を外すと 3 日目だけ
    fireEvent.click(inputs[0]);
    fireEvent.click(inputs[1]);
    expect(onChange.mock.lastCall?.[0].map((c: CircleWithID) => c.day)).toEqual(["3"]);
  });
});

describe("AddCircle", () => {
  it("出店日のラジオボタンを 3 日分描画し、3日目で登録できる", async () => {
    const addNewCircle = vi.fn();
    const onSelect = vi.fn();
    const { container } = render(
      <CircleItemContext.Provider value={{ circles: [], items: [], addNewCircle, addNewItem: vi.fn() }}>
        <AddCircle onSelect={onSelect} />
      </CircleItemContext.Provider>
    );
    // サークル選択ダイアログ内のチェックボックスを除いた、新規登録フォームのラジオボタン
    const inputs = dayInputs(container).filter((i) => i.type === "radio");
    expect(inputs.map((i) => [i.value, i.getAttribute("aria-label"), i.type])).toEqual([
      ["1", "1日目", "radio"],
      ["2", "2日目", "radio"],
      ["3", "3日目", "radio"],
    ]);

    // サークル選択ダイアログにも同じ id の入力欄があるので、新規登録フォーム内で探す
    const form = inputs[0].form!;
    fireEvent.change(form.querySelector("#circleName")!, { target: { value: "三日目サークル" } });
    fireEvent.click(inputs[2]);
    fireEvent.click(form.querySelector('input[name="circleWing"][value="south"]')!);
    fireEvent.change(form.querySelector("#circlePlace")!, { target: { value: "ア12b" } });
    fireEvent.click(screen.getByText("次へ"));

    await waitFor(() => expect(onSelect).toHaveBeenCalled());
    expect(dbMock.addCircle).toHaveBeenCalledWith({
      name: "三日目サークル",
      place: "ア12b",
      day: "3",
      wing: "south",
    });
    expect(addNewCircle).toHaveBeenCalled();
  });
});

describe("CircleCard", () => {
  it("3日目を表示する", () => {
    render(<CircleCard circle={circles[2]} />);
    expect(screen.getByText(/3日目/)).toBeTruthy();
  });
});
