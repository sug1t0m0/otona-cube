// 入力状態を作る操作と、更新する操作。どれも元の状態を書き換えず、新しい状態を返す。

import type { FaceName } from "../move.ts";
import type { CubeInput, EditableCell } from "./model.ts";
import { CENTER_COLORS, EDITABLE_CELLS } from "./model.ts";

type Blanks = Readonly<Record<EditableCell, null>>;

/** 値が null であることは引数の型が保証するので、48 マスのすべてにあることだけを確かめる。 */
const hasAllEditableCells = (
	table: Readonly<Record<string, null>>,
): table is Blanks =>
	EDITABLE_CELLS.every((cell) => Object.hasOwn(table, cell));

const createBlanks = (): Blanks => {
	const table = Object.fromEntries(EDITABLE_CELLS.map((cell) => [cell, null]));
	if (!hasAllEditableCells(table)) {
		throw new Error("値のないマスがあります");
	}
	return table;
};

/** 初期状態。中央の 6 マスだけに色があり、残りの 48 マスは未選択。初期状態に戻すときにも使う。 */
export const createInput = (): CubeInput => ({
	...createBlanks(),
	...CENTER_COLORS,
});

/** マスに色を入れる。すでに色があれば置き換える。 */
export const setColor = (
	input: CubeInput,
	cell: EditableCell,
	color: FaceName,
): CubeInput => ({ ...input, [cell]: color });

/** マスを未選択に戻す。 */
export const clearColor = (
	input: CubeInput,
	cell: EditableCell,
): CubeInput => ({ ...input, [cell]: null });
