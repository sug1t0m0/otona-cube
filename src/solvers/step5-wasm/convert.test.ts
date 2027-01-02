import { describe, expect, it } from "vitest";
import {
	toCubeWords,
	toSearchResult,
	toSolveResult,
	toU32,
} from "./convert.ts";

// Rust が返すことのない値も含めて、詰め方（ARCHITECTURE.md 3.7）の検証と変換を、バイト列で直接確かめる。

/** visitedNodes を、8 バイトのリトルエンディアンにする。 */
const littleEndian = (value: bigint): readonly number[] =>
	Array.from({ length: 8 }, (_, i) => Number((value >> BigInt(8 * i)) & 0xffn));

const searchBytes = (
	found: number,
	visitedNodes: bigint,
	...solution: readonly number[]
): Uint8Array =>
	Uint8Array.of(found, ...littleEndian(visitedNodes), ...solution);

describe("toCubeWords", () => {
	it("corners、edges の順に、下位のバイトから読む", () => {
		const bytes = Uint8Array.from({ length: 16 }, (_, i) => i + 1);
		expect(toCubeWords(bytes)).toEqual({
			corners: 0x0807_0605_0403_0201n,
			edges: 0x100f_0e0d_0c0b_0a09n,
		});
	});

	it("最上位のビットが立っていても、符号なしで読む", () => {
		expect(toCubeWords(new Uint8Array(16).fill(0xff))).toEqual({
			corners: 0xffff_ffff_ffff_ffffn,
			edges: 0xffff_ffff_ffff_ffffn,
		});
	});

	it("大きな領域の途中を指すバイト列でも、その範囲だけを読む", () => {
		const region = new Uint8Array(32).fill(0xff);
		region.fill(0, 8, 24);
		expect(toCubeWords(region.subarray(8, 24))).toEqual({
			corners: 0n,
			edges: 0n,
		});
	});

	it.each([0, 8, 15, 17])("%i バイトは例外にする", (length) => {
		expect(() => toCubeWords(new Uint8Array(length))).toThrow(RangeError);
	});
});

describe("toSearchResult", () => {
	it("found、visitedNodes、解を読む", () => {
		expect(toSearchResult(searchBytes(1, 0x01_0203_0405n, 0, 17))).toEqual({
			found: true,
			solution: Uint8Array.of(0, 17),
			visitedNodes: 0x01_0203_0405,
		});
	});

	it("解が見つからなければ、解の長さは 0 になる", () => {
		expect(toSearchResult(searchBytes(0, 20n))).toEqual({
			found: false,
			solution: new Uint8Array(0),
			visitedNodes: 20,
		});
	});

	it("解は、渡したバイト列とは別の領域にある", () => {
		const bytes = searchBytes(1, 5n, 2);
		const { solution } = toSearchResult(bytes);
		bytes.fill(0xff);
		expect(solution).toEqual(Uint8Array.of(2));
	});

	it("visitedNodes は、2^53 − 1 まで正確に変換し、2^53 からは例外にする", () => {
		const limit = 2n ** 53n;
		expect(toSearchResult(searchBytes(0, limit - 1n)).visitedNodes).toBe(
			Number.MAX_SAFE_INTEGER,
		);
		for (const visitedNodes of [limit, limit + 1n, 2n ** 64n - 1n]) {
			expect(() => toSearchResult(searchBytes(0, visitedNodes))).toThrow(
				"visitedNodes",
			);
		}
	});

	it.each([
		["空", new Uint8Array(0)],
		["visitedNodes の途中で終わる", searchBytes(1, 1n).subarray(0, 8)],
		["found が 2", searchBytes(2, 1n)],
		["found が 255", searchBytes(255, 1n)],
		["found が 0 なのに解がある", searchBytes(0, 1n, 0)],
		["解に 18 がある", searchBytes(1, 1n, 0, 18)],
	])("詰め方に合わないバイト列は例外にする: %s", (_, bytes) => {
		expect(() => toSearchResult(bytes)).toThrow(RangeError);
	});
});

describe("toSolveResult", () => {
	it.each([
		["0 は、見つからなかった", [0], { kind: "not-found" }],
		[
			"1 は、解けた",
			[1, 0, 17],
			{ kind: "solved", solution: Uint8Array.of(0, 17) },
		],
		[
			"1 だけなら、0 手で解けた",
			[1],
			{ kind: "solved", solution: new Uint8Array(0) },
		],
		["2 は、入力が不正である", [2], { kind: "invalid-input" }],
	])("先頭のバイトを結果の種類として読む: %s", (_, bytes, expected) => {
		expect(toSolveResult(Uint8Array.from(bytes))).toStrictEqual(expected);
	});

	it("大きな領域の途中を指すバイト列でも、その範囲だけを読む", () => {
		const region = Uint8Array.of(0xff, 0xff, 1, 5, 0xff);
		expect(toSolveResult(region.subarray(2, 4))).toStrictEqual({
			kind: "solved",
			solution: Uint8Array.of(5),
		});
	});

	it("解は、渡したバイト列とは別の領域にある", () => {
		const bytes = Uint8Array.of(1, 2);
		const result = toSolveResult(bytes);
		bytes.fill(0xff);
		expect(result).toStrictEqual({
			kind: "solved",
			solution: Uint8Array.of(2),
		});
	});

	it.each([
		["空", []],
		["種類が 3", [3]],
		["種類が 255", [255]],
		["見つからなかったのに解がある", [0, 0]],
		["入力が不正なのに解がある", [2, 0]],
		["解に 18 がある", [1, 0, 18]],
		["解に 255 がある", [1, 255]],
	])("詰め方に合わないバイト列は例外にする: %s", (_, bytes) => {
		expect(() => toSolveResult(Uint8Array.from(bytes))).toThrow(RangeError);
	});
});

describe("toU32", () => {
	it("32bit の最大値までは、そのまま返す", () => {
		for (const value of [0, 1, 2 ** 31, 2 ** 32 - 1]) {
			expect(toU32(value)).toBe(value);
		}
	});

	it.each([
		["2^32", 2 ** 32],
		["2^53 − 1", Number.MAX_SAFE_INTEGER],
		["-1", -1],
		["-2^32", -(2 ** 32)],
		["0.5", 0.5],
		["1.5", 1.5],
		["-0.5", -0.5],
		["NaN", Number.NaN],
		["Infinity", Number.POSITIVE_INFINITY],
		["-Infinity", Number.NEGATIVE_INFINITY],
	])("u32 で表せない値は例外にする: %s", (_, value) => {
		expect(() => toU32(value)).toThrow(RangeError);
	});
});
