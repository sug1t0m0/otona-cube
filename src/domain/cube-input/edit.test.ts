import { describe, expect, it } from "vitest";
import { clearColor, createInput, setColor } from "./edit.ts";
import { CELLS, CENTER_COLORS, EDITABLE_CELLS } from "./model.ts";

describe("初期状態", () => {
	it("中央の 6 マスだけに色があり、残りの 48 マスは未選択", () => {
		const input = createInput();
		expect(Object.keys(input)).toHaveLength(54);
		expect(input).toMatchObject(CENTER_COLORS);
		expect(EDITABLE_CELLS.every((cell) => input[cell] === null)).toBe(true);
	});

	it("入力した後に作り直しても、同じ初期状態になる", () => {
		const before = createInput();
		setColor(before, 0, "R");
		expect(createInput()).toEqual(before);
	});
});

describe("色の設定と取り消し", () => {
	it("選んだマスだけが変わる", () => {
		const input = setColor(createInput(), 8, "F");
		expect(input).toEqual({ ...createInput(), 8: "F" });
	});

	it("すでにある色を置き換える", () => {
		const input = setColor(setColor(createInput(), 8, "F"), 8, "D");
		expect(input[8]).toBe("D");
	});

	it("選んだマスだけを未選択に戻す", () => {
		const input = setColor(setColor(createInput(), 8, "F"), 9, "U");
		expect(clearColor(input, 8)).toEqual(setColor(createInput(), 9, "U"));
	});

	it("未選択のマスを未選択に戻しても変わらない", () => {
		expect(clearColor(createInput(), 8)).toEqual(createInput());
	});

	it("元の状態を書き換えない", () => {
		// 凍結した状態を書き換えようとすると例外になる。
		const input = Object.freeze(setColor(createInput(), 8, "F"));
		const copy = { ...input };
		expect(setColor(input, 8, "D")).not.toBe(input);
		expect(setColor(input, 0, "D")).not.toBe(input);
		expect(clearColor(input, 8)).not.toBe(input);
		expect(input).toEqual(copy);
	});

	it("48 マスをすべて入力しても、中央の色は変わらない", () => {
		const filled = EDITABLE_CELLS.reduce(
			(input, cell) => setColor(input, cell, "D"),
			createInput(),
		);
		expect(filled).toMatchObject(CENTER_COLORS);
		expect(CELLS.filter((cell) => filled[cell] === "D")).toHaveLength(49);
	});
});
