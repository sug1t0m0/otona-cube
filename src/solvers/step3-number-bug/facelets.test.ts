import { describe, expect, it } from "vitest";
import { formatState } from "./facelets.ts";

/** 文字列のうち、マスの名前で選んだ文字を並べる。 */
const lettersAt = (
	text: string,
	facelets: readonly (readonly [face: string, number: number])[],
): string =>
	facelets
		.map(([face, number]) =>
			text.charAt("URFDLB".indexOf(face) * 9 + number - 1),
		)
		.join("");

/** 位置 0 のコーナー（URF）と、位置 0 のエッジ（UR）のマス。 */
const URF = [
	["U", 9],
	["R", 1],
	["F", 3],
] as const;
const UR = [
	["U", 6],
	["R", 2],
] as const;

describe("正準な値の位置", () => {
	it.each([
		{ orientation: 0, letters: "DFR" },
		{ orientation: 1, letters: "RDF" },
		{ orientation: 2, letters: "FRD" },
	])(
		"コーナーは、番号の色を、向き $orientation だけずらして置く",
		({ orientation, letters }) => {
			const text = formatState({ corners: orientation * 8 + 4, edges: 0 });
			expect(lettersAt(text, URF)).toBe(letters);
		},
	);

	it.each([
		{ orientation: 0, letters: "BL" },
		{ orientation: 1, letters: "LB" },
	])(
		"エッジは、番号の色を、向き $orientation だけずらして置く",
		({ orientation, letters }) => {
			const text = formatState({ corners: 0, edges: orientation * 16 + 10 });
			expect(lettersAt(text, UR)).toBe(letters);
		},
	);

	it("同じパーツが 2 つの位置にあっても、値のとおりに置く", () => {
		// 2 つのワードが 0 なら、どの位置も、番号 0 で向き 0 のパーツ（URF と UR）になる。
		expect(formatState({ corners: 0, edges: 0 })).toBe(
			"UUUUUUUUURRFRRRFRRRRFUFUFRRUUUUDUUUURRFRLRFRRRRFUBUFRR",
		);
	});
});

describe("正準でない値の位置", () => {
	it.each([0, 1, 2, 3, 4, 5, 6, 7])(
		"コーナーの向きが 3 なら、番号が %i でも、3 枚とも ? にする",
		(number) => {
			const text = formatState({ corners: 3 * 8 + number, edges: 0 });
			expect(lettersAt(text, URF)).toBe("???");
		},
	);

	it.each([
		{ number: 11, letters: "BR" },
		{ number: 12, letters: "??" },
		{ number: 13, letters: "??" },
		{ number: 14, letters: "??" },
		{ number: 15, letters: "??" },
	])("エッジの番号が $number なら、$letters を置く", ({ number, letters }) => {
		const text = formatState({ corners: 0, edges: number });
		expect(lettersAt(text, UR)).toBe(letters);
	});
});
