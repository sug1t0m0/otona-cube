import { describe, expect, expectTypeOf, it } from "vitest";
import type { FaceletString } from "./facelet.ts";
import {
	isFaceletString,
	SOLVED_FACELETS,
	toFaceletString,
} from "./facelet.ts";

const SOLVED = "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB";

it("完成状態は、面を U R F D L B の順に 9 文字ずつ並べた 54 文字", () => {
	expect(SOLVED_FACELETS).toBe(SOLVED);
	expect(SOLVED_FACELETS).toHaveLength(54);
});

describe("形の正しい文字列", () => {
	it.each([
		["完成状態", SOLVED],
		["6 種の文字の繰り返し", "URFDLB".repeat(9)],
		// 形だけを見るので、キューブとしてありえない枚数でも通る。
		["1 色だけ", "U".repeat(54)],
	])("%s を受け入れ、同じ文字列を返す", (_, value) => {
		expect(isFaceletString(value)).toBe(true);
		expect(toFaceletString(value)).toBe(value);
	});
});

describe("形の正しくない文字列", () => {
	it.each([
		["空文字列", ""],
		["53 文字", SOLVED.slice(1)],
		["55 文字", `${SOLVED}B`],
		["先頭が別の文字", `X${SOLVED.slice(1)}`],
		["途中が別の文字", `${SOLVED.slice(0, 26)}X${SOLVED.slice(27)}`],
		["末尾が別の文字", `${SOLVED.slice(0, 53)}X`],
		["小文字", SOLVED.toLowerCase()],
		["末尾に改行", `${SOLVED}\n`],
		["2 行のうち 1 行だけが正しい", `${SOLVED}\nU`],
		["スクランブル表記", "R U R' U'"],
	])("%s を拒む", (_, value) => {
		expect(isFaceletString(value)).toBe(false);
		expect(() => toFaceletString(value)).toThrow(RangeError);
	});
});

// 型の検証。実行時には何も確かめず、`pnpm typecheck` が不一致をエラーにする。
describe("FaceletString の型", () => {
	it("素の string は代入できない", () => {
		expectTypeOf<string>().not.toExtend<FaceletString>();
		expectTypeOf(SOLVED).not.toExtend<FaceletString>();
	});

	it("string として読める", () => {
		expectTypeOf<FaceletString>().toExtend<string>();
	});

	it("isFaceletString で絞り込むと FaceletString になる", () => {
		expectTypeOf(isFaceletString).guards.toEqualTypeOf<FaceletString>();
		expectTypeOf(toFaceletString).returns.toEqualTypeOf<FaceletString>();
	});
});
