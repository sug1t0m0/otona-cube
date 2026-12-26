import { describe, expect, it } from "vitest";
import { MOVE_NAMES, MOVES } from "./move.ts";
import { formatScramble, parseScramble } from "./scramble.ts";

const FOUR_MOVES = Uint8Array.of(MOVES.R, MOVES.U, MOVES["R'"], MOVES["U'"]);
const ALL_MOVES = Uint8Array.from(MOVE_NAMES, (name) => MOVES[name]);

describe("parseScramble", () => {
	it.each(MOVE_NAMES)("1 手 %s を Move ID にする", (name) => {
		expect(parseScramble(name)).toEqual({
			ok: true,
			moves: Uint8Array.of(MOVES[name]),
		});
	});

	it("左から順に並べる", () => {
		expect(parseScramble("R U R' U'")).toEqual({ ok: true, moves: FOUR_MOVES });
	});

	it.each(["", " ", " \t\r\n "])("%j は長さ 0 の列", (text) => {
		expect(parseScramble(text)).toEqual({ ok: true, moves: Uint8Array.of() });
	});

	it.each([
		"R  U   R' U'",
		"R\tU\tR'\tU'",
		"R\nU\nR'\nU'",
		"R\r\nU\r\nR'\r\nU'",
		"  R U R' U'  ",
		"\n\tR \t U\r\n\r\nR' U'\n",
	])("空白類の並び %j を 1 つの区切りとし、先頭と末尾では無視する", (text) => {
		expect(parseScramble(text)).toEqual({ ok: true, moves: FOUR_MOVES });
	});

	it.each([
		["全角スペース", "R\u3000U"],
		["ノーブレークスペース", "R\u00a0U"],
		["垂直タブ", "R\u000bU"],
	])("%s は区切りにしない", (_, text) => {
		expect(parseScramble(text)).toEqual({ ok: false, index: 0, token: text });
	});

	it.each([
		"r",
		"RU",
		"R3",
		"R'2",
		"R2'",
		"R’",
		"M",
		"(R",
		"2",
		"'",
		"constructor",
	])("18 種以外のトークン %j をエラーにする", (token) => {
		expect(parseScramble(token)).toEqual({ ok: false, index: 0, token });
	});

	it("最初の不正なトークンと、その 0 始まりの手数を返す", () => {
		expect(parseScramble("R U2 X F Y")).toEqual({
			ok: false,
			index: 2,
			token: "X",
		});
	});

	it("位置は文字数ではなく手数で数え、余分な空白類に左右されない", () => {
		expect(parseScramble(" \n R' \t U2   F'  R3 ")).toEqual({
			ok: false,
			index: 3,
			token: "R3",
		});
	});
});

describe("formatScramble", () => {
	it("半角スペース 1 個で区切る", () => {
		expect(formatScramble(FOUR_MOVES)).toBe("R U R' U'");
	});

	it("長さ 0 の列は空文字列", () => {
		expect(formatScramble(Uint8Array.of())).toBe("");
	});

	it("18 種の手を、それぞれの表記にする", () => {
		expect(formatScramble(ALL_MOVES)).toBe(
			"U U2 U' R R2 R' F F2 F' D D2 D' L L2 L' B B2 B'",
		);
	});

	it.each([
		["先頭", [18, 0, 3]],
		["途中", [0, 18, 3]],
		["末尾", [0, 3, 255]],
	])("%s に範囲外の値がある列は、例外にする", (_, values) => {
		expect(() => formatScramble(Uint8Array.from(values))).toThrow(RangeError);
	});
});

describe("往復", () => {
	it("フォーマットしてパースすると、元の列に戻る", () => {
		expect(parseScramble(formatScramble(ALL_MOVES))).toEqual({
			ok: true,
			moves: ALL_MOVES,
		});
	});
});
