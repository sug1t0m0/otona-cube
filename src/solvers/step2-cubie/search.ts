// IDDFS 最短解探索（docs/experiments/README.md 4.3、4.4）。

import type { SearchResult } from "../../domain/contract.ts";
import type { MoveSequence } from "../../domain/move.ts";
import { MOVE_COUNT } from "../../domain/move.ts";
import { applyMove, applySequence } from "./moves.ts";
import type { State } from "./state.ts";
import { isSolved, SOLVED_STATE } from "./state.ts";

/** 直前の手がないことを表す。どの面の番号とも、対面の判定の値とも等しくならない。 */
export const NO_FACE = -1;

/** 1 回の探索の作業領域。探索を始める solveIddfs と solve の外には出さない。 */
export type Progress = { visitedNodes: number; readonly path: number[] };

export const search = (
	progress: Progress,
	state: State,
	remaining: number,
	lastFace: number,
): boolean => {
	progress.visitedNodes += 1;
	if (remaining === 0) {
		return isSolved(state);
	}
	for (let move = 0; move < MOVE_COUNT; move += 1) {
		const face = Math.floor(move / 3);
		// P1: 直前と同じ面は回さない。P2: 対面どうしは、番号の小さい面を先に回す。
		if (face === lastFace || face + 3 === lastFace) {
			continue;
		}
		progress.path.push(move);
		if (search(progress, applyMove(state, move), remaining - 1, face)) {
			return true;
		}
		progress.path.pop();
	}
	return false;
};

export const solveIddfs = (
	scramble: MoveSequence,
	maxDepth: number,
): SearchResult => {
	const start = applySequence(SOLVED_STATE, scramble, 1);
	const progress: Progress = { visitedNodes: 0, path: [] };
	for (let bound = 0; bound <= maxDepth; bound += 1) {
		if (search(progress, start, bound, NO_FACE)) {
			return {
				found: true,
				solution: Uint8Array.from(progress.path),
				visitedNodes: progress.visitedNodes,
			};
		}
	}
	return {
		found: false,
		solution: new Uint8Array(0),
		visitedNodes: progress.visitedNodes,
	};
};
