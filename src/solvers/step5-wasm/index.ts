// Step 5: Rust のソルバーを WebAssembly で呼ぶ薄いアダプタ。
// 初期化と型の変換だけを行う。アルゴリズムは crates/solver-wasm にある。

import type { TargetSolver } from "../../domain/contract.ts";
import { toFaceletString } from "../../domain/facelet.ts";
import type { StateSolver } from "../../domain/state-solver.ts";
import {
	toCubeWords,
	toSearchResult,
	toSolveResult,
	toU32,
} from "./convert.ts";
import init, {
	apply_moves,
	apply_moves_to_words,
	solve,
	solve_iddfs,
} from "./pkg/solver_wasm.js";

/** Wasm バイナリの供給元。バイト列、コンパイル済みモジュール、URL のいずれか。 */
export type WasmSource = BufferSource | WebAssembly.Module | URL;

/**
 * Wasm を初期化する。何度呼んでもよい。初期化が済んだ後は、供給元を渡しても何もしない。
 *
 * @param source 省略時は、生成グルーの既定の解決に任せる。
 */
export const initialize = async (source?: WasmSource): Promise<void> => {
	await init(source && { module_or_path: source });
};

export const step5Wasm: TargetSolver = {
	id: "step5-wasm",
	role: "target",
	prepare: () => initialize(),
	applyMoves: (moves, iterations) =>
		toFaceletString(apply_moves(moves, toU32(iterations))),
	solveIddfs: (scramble, maxDepth) =>
		toSearchResult(solve_iddfs(scramble, toU32(maxDepth))),
	applyMovesToWords: (moves, iterations) =>
		toCubeWords(apply_moves_to_words(moves, toU32(iterations))),
};

/**
 * 解法ソルバー。フェイスレット文字列の解釈と正当性検証は、Rust の engine が行う。
 * 1 手深くなるごとに時間が約 13 倍になる探索なので、手数上限を小さくとどめる。
 */
export const step5WasmStateSolver: StateSolver = {
	id: step5Wasm.id,
	maxDepthLimit: 8,
	defaultMaxDepth: 7,
	prepare: step5Wasm.prepare,
	solve: (facelets, maxDepth) =>
		toSolveResult(solve(facelets, toU32(maxDepth))),
};
