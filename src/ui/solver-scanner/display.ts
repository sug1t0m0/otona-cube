// 表示だけに関わる状態。どの対角ビューを、どの向きで表示するか。

import type { Cell } from "../../domain/cube-input/model.ts";
import type { Side, ViewTurn } from "./projection.ts";
import { SIDES, sideOf } from "./projection.ts";

/** both は、2 つの対角ビューを並べて表示する。 */
export type Layout = Side | "both";

export type Display = {
	readonly layout: Layout;
	readonly turns: Readonly<Record<Side, ViewTurn>>;
};

export const INITIAL_DISPLAY: Display = {
	layout: "front",
	turns: { front: 0, back: 0 },
};

export type TurnDirection = "clockwise" | "counterclockwise";

export type DisplayAction =
	| { readonly kind: "layout-chosen"; readonly layout: Layout }
	| {
			readonly kind: "view-turned";
			readonly side: Side;
			readonly direction: TurnDirection;
	  }
	/** 図の外（検査の結果）からマスを選んだ。そのマスが見える側を表示する。 */
	| { readonly kind: "cell-located"; readonly cell: Cell };

const NEXT_TURN = {
	clockwise: { 0: 1, 1: 2, 2: 0 },
	counterclockwise: { 0: 2, 1: 0, 2: 1 },
} as const satisfies Readonly<
	Record<TurnDirection, Readonly<Record<ViewTurn, ViewTurn>>>
>;

export const reduceDisplay = (
	display: Display,
	action: DisplayAction,
): Display => {
	switch (action.kind) {
		case "layout-chosen":
			return { ...display, layout: action.layout };
		case "view-turned": {
			const { side, direction } = action;
			const turn = NEXT_TURN[direction][display.turns[side]];
			return { ...display, turns: { ...display.turns, [side]: turn } };
		}
		case "cell-located":
			return display.layout === "both"
				? display
				: { ...display, layout: sideOf(action.cell) };
	}
};

export const visibleSides = (layout: Layout): readonly Side[] =>
	SIDES.filter((side) => layout === "both" || layout === side);
