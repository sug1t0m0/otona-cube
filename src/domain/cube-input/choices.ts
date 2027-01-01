// 選べる色の絞り込みと、選べない理由の導出。

import type { FaceName } from "../move.ts";
import { FACE_NAMES } from "../move.ts";
import { setColor } from "./edit.ts";
import { inspectInput } from "./inspect.ts";
import type { ColorChoice, CubeInput, EditableCell } from "./model.ts";

const choiceOf = (
	input: CubeInput,
	cell: EditableCell,
	color: FaceName,
): ColorChoice => {
	const { checks } = inspectInput(setColor(input, cell, color));
	const reasons = checks.flatMap(({ conflicts }) => conflicts);
	return reasons.length === 0
		? { color, selectable: true }
		: { color, selectable: false, reasons };
};

/**
 * cell に入れる 6 色を、面の番号順に判定する。cell にすでに色があれば、置き換えた場合で判定する。
 * ほかのマスだけで矛盾しているときは、どの色も選べない。矛盾がなければ、1 色以上を選べる。
 */
export const colorChoices = (
	input: CubeInput,
	cell: EditableCell,
): readonly ColorChoice[] =>
	FACE_NAMES.map((color) => choiceOf(input, cell, color));
