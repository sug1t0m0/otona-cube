import { describe, expect, expectTypeOf, it } from "vitest";
import type { FaceName } from "../move.ts";
import { FACE_NAMES } from "../move.ts";
import type { clearColor, setColor } from "./edit.ts";
import type { Cell, CubeInput, EditableCell } from "./model.ts";
import {
	CELLS,
	CENTER_COLORS,
	EDITABLE_CELLS,
	isEditableCell,
} from "./model.ts";

it("マスは 0 から 53 までの 54 個", () => {
	expect(CELLS).toEqual(Array.from({ length: 54 }, (_, index) => index));
});

it("中央のマスは各面の 5 番で、色はその面の文字", () => {
	expect(CENTER_COLORS).toEqual(
		Object.fromEntries(FACE_NAMES.map((name, face) => [9 * face + 4, name])),
	);
});

it("入力できるマスは、中央の 6 マスを除く 48 個", () => {
	expect(EDITABLE_CELLS).toHaveLength(48);
	expect(CELLS.filter((cell) => !isEditableCell(cell))).toEqual([
		4, 13, 22, 31, 40, 49,
	]);
});

// 型の検証。実行時には何も確かめず、`pnpm typecheck` が不一致をエラーにする。
describe("入力状態は型で守られている", () => {
	it("更新操作は、中央のマスの番号を受け取らない", () => {
		expectTypeOf<4 | 13 | 22 | 31 | 40 | 49>().toExtend<Cell>();
		expectTypeOf<
			Extract<EditableCell, 4 | 13 | 22 | 31 | 40 | 49>
		>().toBeNever();
		expectTypeOf<typeof setColor>().parameter(1).toEqualTypeOf<EditableCell>();
		expectTypeOf<typeof clearColor>()
			.parameter(1)
			.toEqualTypeOf<EditableCell>();
	});

	it("中央のマスの色は、その面の文字に決まっている", () => {
		expectTypeOf<CubeInput[4]>().toEqualTypeOf<"U">();
		expectTypeOf<CubeInput[49]>().toEqualTypeOf<"B">();
		expectTypeOf<CubeInput[0]>().toEqualTypeOf<FaceName | null>();
	});

	it("どのマスにも、直接は代入できない", () => {
		expectTypeOf<Pick<CubeInput, 0 | 4>>().toEqualTypeOf<{
			readonly 0: FaceName | null;
			readonly 4: "U";
		}>();
	});
});
