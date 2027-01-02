// IDDFS 最短解探索（docs/experiments/README.md 4.3、4.4）。

import type { SearchResult } from "../../domain/contract.ts";
import type { MoveSequence } from "../../domain/move.ts";
import { MOVE_COUNT } from "../../domain/move.ts";
import { applyMove, applySequence } from "./moves.ts";
import { reserveSearchRegions, SEARCH_REGIONS } from "./regions.ts";
import { isSolved } from "./state.ts";

/** 直前の手がないことを表す。どの面の番号とも、対面の判定の値とも等しくならない。 */
const NO_FACE = -1;

/** 1 回の探索の訪問ノード数と経路。solveIddfs の外には出さない。 */
type Progress = { visitedNodes: number; readonly path: number[] };

/**
 * 深さ depth の領域にある状態から探す。書き換えるのは、それより深い領域だけである。
 * 子から戻ったときに元の状態が残っているので、手を戻す処理は要らない。
 */
const search = (
	progress: Progress,
	depth: number,
	remaining: number,
	lastFace: number,
): boolean => {
	progress.visitedNodes += 1;
	const state = SEARCH_REGIONS[depth];
	if (state === undefined) {
		return false;
	}
	if (remaining === 0) {
		return isSolved(state);
	}
	const next = SEARCH_REGIONS[depth + 1];
	if (next === undefined) {
		return false;
	}
	for (let move = 0; move < MOVE_COUNT; move += 1) {
		const face = Math.floor(move / 3);
		// P1: 直前と同じ面は回さない。P2: 対面どうしは、番号の小さい面を先に回す。
		if (face === lastFace || face + 3 === lastFace) {
			continue;
		}
		progress.path.push(move);
		applyMove(state, move, next);
		if (search(progress, depth + 1, remaining - 1, face)) {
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
	reserveSearchRegions(maxDepth);
	SEARCH_REGIONS[0].set(applySequence(scramble, 1));
	const progress: Progress = { visitedNodes: 0, path: [] };
	for (let bound = 0; bound <= maxDepth; bound += 1) {
		if (search(progress, 0, bound, NO_FACE)) {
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
