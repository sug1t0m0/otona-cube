import { describe, expect, it } from "vitest";
import type { Display, Layout } from "./display.ts";
import { INITIAL_DISPLAY, reduceDisplay, visibleSides } from "./display.ts";

const display = (layout: Layout): Display => ({
	layout,
	turns: { front: 1, back: 2 },
});

describe("表示の状態", () => {
	it("最初は、表側だけを、回さずに表示する", () => {
		expect(INITIAL_DISPLAY).toStrictEqual({
			layout: "front",
			turns: { front: 0, back: 0 },
		});
	});

	it.each<[Layout, readonly string[]]>([
		["front", ["front"]],
		["back", ["back"]],
		["both", ["front", "back"]],
	])("%s で表示する対角ビューを返す", (layout, sides) => {
		expect(visibleSides(layout)).toStrictEqual(sides);
	});

	it("表示する側を切り替えても、向きは変わらない", () => {
		expect(
			reduceDisplay(display("front"), {
				kind: "layout-chosen",
				layout: "both",
			}),
		).toStrictEqual(display("both"));
	});

	it.each([
		["clockwise", [1, 2, 0]],
		["counterclockwise", [2, 1, 0]],
	] as const)("%s に 3 回回すと、もとの向きに戻る", (direction, expected) => {
		const turnBack = (current: Display): Display =>
			reduceDisplay(current, { kind: "view-turned", side: "back", direction });
		const first = turnBack(INITIAL_DISPLAY);
		const second = turnBack(first);
		const third = turnBack(second);
		expect([first, second, third].map(({ turns }) => turns)).toStrictEqual(
			expected.map((back) => ({ front: 0, back })),
		);
	});

	it("マスの場所を示すときは、そのマスが見える側に切り替える", () => {
		const locate = (layout: Layout, cell: 0 | 26 | 27 | 53): Layout =>
			reduceDisplay(display(layout), { kind: "cell-located", cell }).layout;
		expect(locate("back", 0)).toBe("front");
		expect(locate("back", 26)).toBe("front");
		expect(locate("front", 27)).toBe("back");
		expect(locate("front", 53)).toBe("back");
		expect(locate("front", 0)).toBe("front");
		expect(locate("both", 53)).toBe("both");
	});
});
