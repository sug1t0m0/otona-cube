import { describe, expect, it } from "vitest";
import type { FaceName, MoveName, TurnSuffix } from "./move.ts";
import {
	FACE_NAMES,
	FACES,
	faceOf,
	inverseMove,
	invertMoves,
	isMoveId,
	isMoveName,
	MOVE_COUNT,
	MOVE_NAMES,
	MOVES,
	moveNameOf,
	moveOf,
	TURNS,
	toMoveId,
	turnOf,
} from "./move.ts";

// ARCHITECTURE.md 4.1 の番号を、実装の表とは別に書き下す。
const FACE_ORDER: readonly FaceName[] = ["U", "R", "F", "D", "L", "B"];
const SUFFIX_ORDER: readonly TurnSuffix[] = ["", "2", "'"];

const nameOf = (face: FaceName, suffix: TurnSuffix): MoveName =>
	`${face}${suffix}`;

/** 18 手それぞれの、名前と、4.1 の式から求めた番号。 */
const SPEC = FACE_ORDER.flatMap((faceName, face) =>
	SUFFIX_ORDER.map((suffix, index) => {
		const turn = index + 1;
		return {
			name: nameOf(faceName, suffix),
			faceName,
			suffix,
			face,
			turn,
			id: 3 * face + (turn - 1),
		};
	}),
);

describe("番号の表", () => {
	it("面の番号は U R F D L B の順に 0..5", () => {
		expect(FACES).toEqual({ U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 });
	});

	it("回転量は 時計回り 90°、180°、反時計回り 90° の順に 1..3", () => {
		expect(TURNS).toEqual({ "": 1, "2": 2, "'": 3 });
	});

	it("対面は番号の差が 3", () => {
		expect([FACES.D - FACES.U, FACES.L - FACES.R, FACES.B - FACES.F]).toEqual([
			3, 3, 3,
		]);
	});

	it("Move ID は 18 手すべてで 3f + (k − 1)", () => {
		expect(MOVES).toEqual(
			Object.fromEntries(SPEC.map(({ name, id }) => [name, id])),
		);
	});
});

describe("逆引き", () => {
	it("FACE_NAMES は面の番号順", () => {
		expect(FACE_NAMES).toEqual(FACE_ORDER);
	});

	it("MOVE_NAMES は Move ID 順", () => {
		expect(MOVE_NAMES).toEqual(SPEC.map(({ name }) => name));
		expect(MOVE_NAMES.map((name) => MOVES[name])).toEqual(
			Array.from({ length: 18 }, (_, id) => id),
		);
	});

	it.each(SPEC)("Move ID $id の表記は $name", ({ name }) => {
		expect(moveNameOf(MOVES[name])).toBe(name);
	});

	it("MOVE_COUNT は 18", () => {
		expect(MOVE_COUNT).toBe(18);
	});
});

describe("面と回転量", () => {
	it.each(SPEC)("$name は面 $face、回転量 $turn", (spec) => {
		const move = MOVES[spec.name];
		expect(faceOf(move)).toBe(spec.face);
		expect(turnOf(move)).toBe(spec.turn);
		expect(moveOf(FACES[spec.faceName], TURNS[spec.suffix])).toBe(spec.id);
	});
});

describe("isMoveId", () => {
	it("0..17 の整数だけを受け入れる", () => {
		const accepted = [-1, 0, 1, 16, 17, 18, 255].filter(isMoveId);
		expect(accepted).toEqual([0, 1, 16, 17]);
	});

	it.each([
		0.5,
		17.5,
		Number.NaN,
		Number.POSITIVE_INFINITY,
		Number.NEGATIVE_INFINITY,
	])("整数でない値 %d を拒む", (value) => {
		expect(isMoveId(value)).toBe(false);
	});
});

describe("toMoveId", () => {
	it("0..17 はそのまま返す", () => {
		const ids = SPEC.map(({ id }) => id);
		expect(ids.map(toMoveId)).toEqual(ids);
	});

	it.each([-1, 18, 255, 0.5, Number.NaN])("%d は例外にする", (value) => {
		expect(() => toMoveId(value)).toThrow(RangeError);
	});
});

describe("isMoveName", () => {
	it("18 種の表記を受け入れる", () => {
		expect(SPEC.every(({ name }) => isMoveName(name))).toBe(true);
	});

	it.each([
		"",
		"u",
		"U3",
		"U1",
		"U'2",
		"U2'",
		"U’",
		" U",
		"M",
		"x",
		"toString",
		"constructor",
		"__proto__",
	])("表記でない %j を拒む", (text) => {
		expect(isMoveName(text)).toBe(false);
	});
});

describe("inverseMove", () => {
	it.each(SPEC)("$name の逆手は 3 × (m div 3) + (2 − m mod 3)", (spec) => {
		const inverse = inverseMove(MOVES[spec.name]);
		expect(inverse).toBe(3 * Math.floor(spec.id / 3) + (2 - (spec.id % 3)));
		expect(inverseMove(inverse)).toBe(spec.id);
	});

	it("180° の手の逆手は自分自身", () => {
		const selfInverse = MOVE_NAMES.filter(
			(name) => inverseMove(MOVES[name]) === MOVES[name],
		);
		expect(selfInverse).toEqual(["U2", "R2", "F2", "D2", "L2", "B2"]);
	});
});

describe("invertMoves", () => {
	const { R, U, F2 } = MOVES;
	const moves = Uint8Array.of(R, U, F2, MOVES["R'"]);
	const inverted = Uint8Array.of(R, F2, MOVES["U'"], MOVES["R'"]);

	it("逆順にして、各手を逆手にする", () => {
		expect(invertMoves(moves)).toEqual(inverted);
	});

	it("空の列は空のまま", () => {
		expect(invertMoves(Uint8Array.of())).toEqual(Uint8Array.of());
	});

	it("2 回続けると元の列に戻る", () => {
		const all = Uint8Array.from(SPEC, ({ id }) => id);
		expect(invertMoves(invertMoves(all))).toEqual(all);
	});

	it("連結した列の逆手順は、それぞれの逆手順を逆の順につないだもの", () => {
		const other = Uint8Array.of(MOVES.D, MOVES["B'"]);
		expect(invertMoves(Uint8Array.of(...moves, ...other))).toEqual(
			Uint8Array.of(...invertMoves(other), ...invertMoves(moves)),
		);
	});

	it.each([
		["先頭", [18, 0, 3]],
		["途中", [0, 18, 3]],
		["末尾", [0, 3, 255]],
	])("%s に範囲外の値がある列は、例外にする", (_, values) => {
		expect(() => invertMoves(Uint8Array.from(values))).toThrow(RangeError);
	});

	it("元の列を書き換えず、新しい列を返す", () => {
		const input = moves.slice();
		const output = invertMoves(input);
		expect(input).toEqual(moves);
		expect(output.buffer).not.toBe(input.buffer);
	});
});
