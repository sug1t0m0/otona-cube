// 解法の操作（ARCHITECTURE.md 4.6）。探索の再帰は、solveIddfs と共有する。

import type { FaceletString } from "../../domain/facelet.ts";
import type { SolveResult } from "../../domain/state-solver.ts";
import { parseFacelets } from "./facelets.ts";
import type { Progress } from "./search.ts";
import { NO_FACE, search } from "./search.ts";

/** 手数が maxDepth 以下の最短解を探す。探索の手順は、solveIddfs と同じ（docs/experiments/README.md 4.3）。 */
export const solve = (
	facelets: FaceletString,
	maxDepth: number,
): SolveResult => {
	const start = parseFacelets(facelets);
	if (start === null) {
		return { kind: "invalid-input" };
	}
	const progress: Progress = { visitedNodes: 0, path: [] };
	for (let bound = 0; bound <= maxDepth; bound += 1) {
		if (search(progress, start, bound, NO_FACE)) {
			return { kind: "solved", solution: Uint8Array.from(progress.path) };
		}
	}
	return { kind: "not-found" };
};
