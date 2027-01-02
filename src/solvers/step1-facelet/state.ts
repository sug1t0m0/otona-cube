// 状態の表現と Move の適用。54 マスの色を、通常の配列で持つ。

import type { FaceletString } from "../../domain/facelet.ts";
import { toFaceletString } from "../../domain/facelet.ts";
import type { Face, FaceName, MoveSequence } from "../../domain/move.ts";
import { FACES } from "../../domain/move.ts";
import { PERMUTATIONS } from "./permutations.ts";

/** 長さ 54。添字は 9 × 面の番号 + (マスの番号 − 1)、値はそのマスの色を表す面の番号。 */
export type State = readonly Face[];

/** 1 つの面の 9 マスを、同じ色で埋めたもの。 */
const nineOf = (face: Face): State => [
	face,
	face,
	face,
	face,
	face,
	face,
	face,
	face,
	face,
];

/**
 * 完成状態。すべての状態は、ここから slice を重ねて作る。
 * slice は要素の種別を引き継ぐので、PACKED_SMI_ELEMENTS になる配列リテラルで作る。
 * flatMap で作ると、穴のある配列の種別（HOLEY_SMI_ELEMENTS）になる。
 */
export const SOLVED_STATE: State = [
	...nineOf(FACES.U),
	...nineOf(FACES.R),
	...nineOf(FACES.F),
	...nineOf(FACES.D),
	...nineOf(FACES.L),
	...nineOf(FACES.B),
];

/**
 * 1 手を適用した、新しい状態を返す。
 * slice で複製するのは、要素の種別が PACKED_SMI_ELEMENTS の配列を、1 回の確保で得るためである。
 */
export const applyMove = (state: State, move: number): State => {
	const permutation = PERMUTATIONS[move];
	if (permutation === undefined) {
		return state;
	}
	const next = state.slice();
	for (let i = 0; i < next.length; i += 1) {
		const source = permutation[i];
		if (source === undefined) {
			continue;
		}
		const color = state[source];
		if (color === undefined) {
			continue;
		}
		next[i] = color;
	}
	return next;
};

/** 列の全体を、iterations 回繰り返して適用する。 */
export const applySequence = (
	start: State,
	moves: MoveSequence,
	iterations: number,
): State => {
	let state = start;
	for (let round = 0; round < iterations; round += 1) {
		for (let i = 0; i < moves.length; i += 1) {
			const move = moves[i];
			if (move === undefined) {
				continue;
			}
			state = applyMove(state, move);
		}
	}
	return state;
};

export const isSolved = (state: State): boolean => {
	for (let i = 0; i < state.length; i += 1) {
		if (state[i] !== SOLVED_STATE[i]) {
			return false;
		}
	}
	return true;
};

const LETTERS: Readonly<Record<Face, FaceName>> = {
	[FACES.U]: "U",
	[FACES.R]: "R",
	[FACES.F]: "F",
	[FACES.D]: "D",
	[FACES.L]: "L",
	[FACES.B]: "B",
};

export const formatState = (state: State): FaceletString =>
	toFaceletString(state.map((face) => LETTERS[face]).join(""));

const FACES_BY_LETTER: ReadonlyMap<string, Face> = new Map(
	Object.entries(FACES),
);

/** formatState の逆。どの入力もそのまま状態になり、到達できる状態かどうかは見ない。 */
export const parseFacelets = (facelets: FaceletString): State =>
	Array.from(facelets, (letter) => {
		const face = FACES_BY_LETTER.get(letter);
		if (face === undefined) {
			throw new RangeError(`面の文字ではありません: ${letter}`);
		}
		return face;
	});
