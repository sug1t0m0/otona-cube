// 壊れる 3 つの理由（docs/experiments/README.md 2.2）を、1 つずつ分けて確かめる。
// 固定値は、事前仮説（docs/experiments/step3-number-bug/README.md 1 章）の「破綻の予測」に対応する。

import { describe, expect, it } from "vitest";
import { ROTATION_VECTORS, SOLVED_WORDS } from "../../domain/vectors.ts";
import { readSlots } from "./facelets.ts";
import { applySequence, MOVE_TABLES } from "./moves.ts";
import type { State } from "./state.ts";
import { applyTable, SOLVED_STATE } from "./state.ts";

const U = Uint8Array.of(0);
const D = Uint8Array.of(9);

/** 完成状態の下位 32 bit（0x8A41_8820）を、符号付き 32bit 整数として読んだ値。丸めで失われるビットがない。 */
const SOLVED_LOW_32 = -1_975_416_800;

/** 64bit のビット列として読む。負の値は 2 の補数になる。 */
const bitsOf = (word: number): bigint => BigInt.asUintN(64, BigInt(word));
const highOf = (bits: bigint): bigint => bits >> 32n;
const lowOf = (bits: bigint): bigint => BigInt.asUintN(32, bits);
/** 値が異なるビットの番号。 */
const differentBits = (a: bigint, b: bigint): readonly number[] =>
	Array.from({ length: 64 }, (_, bit) => bit).filter(
		(bit) => (((a ^ b) >> BigInt(bit)) & 1n) === 1n,
	);

/** 1 手を適用した、正しい 2 ワード。 */
const expectedWords = (scramble: string) => {
	const vector = ROTATION_VECTORS.find((entry) => entry.scramble === scramble);
	if (vector === undefined) {
		throw new Error(`テストベクタにない列です: ${scramble}`);
	}
	return vector.words;
};

describe("理由 1: ビット演算子は、値を 32bit の符号付き整数に変換する（ToInt32）", () => {
	it("読み出し: 完成状態の corners の位置 6 は、6 ではなく 30 と読まれる", () => {
		// 値そのものは正しい。読むときに bit 32〜34 が失われ、符号の bit 31 の写しが 3 個入る。
		expect(BigInt(SOLVED_STATE.corners)).toBe(SOLVED_WORDS.corners);
		expect((SOLVED_WORDS.corners >> 30n) & 31n).toBe(0b00110n);
		expect(readSlots(SOLVED_STATE.corners, 8)[6]).toBe(0b11110);
	});

	it("読み出し: 位置 6 から読める値は、bit 30 と 31 で決まる 0、1、30、31 だけである", () => {
		const words = [0, 2 ** 30, 2 ** 31, 2 ** 31 + 2 ** 30];
		expect(words.map((word) => readSlots(word, 8)[6])).toEqual([0, 1, 30, 31]);
		// 本来のビットのうち bit 32〜34 は、どの値でも読まれない。
		expect(readSlots(7 * 2 ** 32, 8)[6]).toBe(0);
	});

	it("書き込み: 1 手で bit 32 以上がすべて失われ、bit 31 の写しで埋まる", () => {
		const afterU = applySequence(SOLVED_STATE, U, 1);
		expect(highOf(expectedWords("U").corners)).toBe(0x0000_0039n);
		expect(highOf(expectedWords("U").edges)).toBe(0x05a9_2839n);
		// U を適用した結果は、bit 31 が 1 なので、負の値になる。
		expect(afterU).toEqual({ corners: -1_975_450_589, edges: -1_975_416_829 });
		expect(highOf(bitsOf(afterU.corners))).toBe(0xffff_ffffn);
		expect(highOf(bitsOf(afterU.edges))).toBe(0xffff_ffffn);
		// D を適用した結果は、bit 31 が 0 なので、正の値のまま上位が消える。
		const afterD = applySequence(SOLVED_STATE, D, 1);
		expect(highOf(expectedWords("D").corners)).toBe(0x0000_0021n);
		expect(afterD).toEqual({ corners: 206_669_856, edges: 1_045_530_656 });
	});
});

describe("理由 2: シフト量は、下位 5bit だけが使われる", () => {
	it.each([
		{ position: 7, home: 35, actual: 3 },
		{ position: 8, home: 40, actual: 8 },
		{ position: 9, home: 45, actual: 13 },
		{ position: 10, home: 50, actual: 18 },
		{ position: 11, home: 55, actual: 23 },
	])(
		"読み出し: 位置 $position は、bit $home からではなく bit $actual からの 5 bit を読む",
		({ position, home, actual }) => {
			// 5 bit だけが 1 の値は、2^53 を超えても正確に表せる。
			expect(readSlots(31 * 2 ** home, 12)[position]).toBe(0);
			expect(readSlots(31 * 2 ** actual, 12)[position]).toBe(31);
		},
	);

	it("読み出し: 完成状態の corners の位置 7 は、bit 3〜7 を読むので、7 ではなく 4 になる", () => {
		expect((SOLVED_WORDS.corners >> 35n) & 31n).toBe(7n);
		expect(readSlots(SOLVED_STATE.corners, 8)[7]).toBe(4);
	});

	it("書き込み: 位置 7 の値が bit 3〜7 に混ざり、U の後の corners の bit 5 に余分な 1 が立つ", () => {
		const { corners } = applySequence(SOLVED_STATE, U, 1);
		const low = lowOf(bitsOf(corners));
		const expectedLow = lowOf(expectedWords("U").corners);
		expect(expectedLow).toBe(0x8a41_0403n);
		expect(low).toBe(0x8a41_0423n);
		expect(differentBits(low, expectedLow)).toEqual([5]);
	});

	it("書き込み: U の後の edges には、位置 7、8、9 の 1 が、bit 5、11、15 に混ざる", () => {
		// 理由 3 の影響を除くため、丸めで失われるビットがない値から始める。
		const start: State = { ...SOLVED_STATE, edges: SOLVED_LOW_32 };
		const { edges } = applySequence(start, U, 1);
		expect(
			differentBits(lowOf(bitsOf(edges)), lowOf(expectedWords("U").edges)),
		).toEqual([5, 11, 15]);
	});
});

describe("理由 3: number が 1 刻みで正確に表せる整数は、2^53 まで", () => {
	it("60 bit を使う edges は、完成状態を作った時点で bit 5 を失う", () => {
		expect(bitsOf(SOLVED_STATE.edges)).toBe(0x05a9_2839_8a41_8800n);
		expect(
			differentBits(bitsOf(SOLVED_STATE.edges), SOLVED_WORDS.edges),
		).toEqual([5]);
		// 詰める手順のせいではない。正しい整数を number に変換しても、同じ値に丸められる。
		expect(SOLVED_STATE.edges).toBe(Number(SOLVED_WORDS.edges));
	});

	it("40 bit に収まる corners は、完成状態では何も失わない", () => {
		expect(bitsOf(SOLVED_STATE.corners)).toBe(0x0000_0039_8a41_8820n);
	});

	it("失われた bit 5 により、edges の位置 1 の番号が 1 から 0 になる", () => {
		expect(readSlots(SOLVED_LOW_32, 12)[1]).toBe(1);
		expect(readSlots(SOLVED_STATE.edges, 12)[1]).toBe(0);
	});

	it("U の後の edges では、失われた bit 5 の影響が、bit 5 と 10 に残る", () => {
		const rounded = applySequence(SOLVED_STATE, U, 1);
		const unrounded = applySequence(
			{ ...SOLVED_STATE, edges: SOLVED_LOW_32 },
			U,
			1,
		);
		// bit 10 は、位置 1 の番号が位置 2 へ移ったもの。bit 5 は、bit 3〜7 を読む位置 7 が書くはずのもの。
		expect(
			differentBits(bitsOf(rounded.edges), bitsOf(unrounded.edges)),
		).toEqual([5, 10]);
		// 理由 2 だけなら bit 5、11、15 が期待値と異なる。理由 3 が重なると、bit 5 には混ざらず、bit 10 が失われる。
		expect(
			differentBits(
				lowOf(bitsOf(rounded.edges)),
				lowOf(expectedWords("U").edges),
			),
		).toEqual([10, 11, 15]);
	});
});

describe("1 手の適用", () => {
	it.each(MOVE_TABLES.map((table, id) => ({ table, id })))(
		"Move $id を適用しても、元の状態と手の表を書き換えず、新しい状態を返す",
		({ table }) => {
			const start = applySequence(SOLVED_STATE, Uint8Array.of(3, 6, 0), 1);
			const before = structuredClone({ start, table });
			const next = applyTable(start, table);
			expect({ start, table }).toEqual(before);
			expect(next).not.toBe(start);
		},
	);
});
