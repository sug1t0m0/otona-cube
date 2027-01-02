// Rust との境界での型の変換（ARCHITECTURE.md 3.7 の「FFI の戻り値」）。
// 詰め方に合わない値は、補って続けずに例外にする。

import type { CubeWords, SearchResult } from "../../domain/contract.ts";
import { isMoveId } from "../../domain/move.ts";
import type { SolveResult } from "../../domain/state-solver.ts";

/** 64bit × 2 出力の長さ。corners と edges が 8 バイトずつ。 */
const WORDS_LENGTH = 16;

/** IDDFS の結果のうち、解より前の部分の長さ。found が 1 バイト、visitedNodes が 8 バイト。 */
const SEARCH_HEADER_LENGTH = 9;

/** 解法の結果の種類。並び順が、先頭の 1 バイトの値になる。 */
const SOLVE_KINDS = ["not-found", "solved", "invalid-input"] as const;

const U32_MAX = 0xffff_ffff;

const viewOf = (bytes: Uint8Array): DataView =>
	new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

/**
 * Rust の u32 に渡す整数。u32 で表せない値は、境界で黙って別の整数に変わるので、渡す前に例外にする。
 * たとえば、-1 は 4294967295 に、1.5 は 1 に、NaN と 2^32 は 0 に変わる。
 */
export const toU32 = (value: number): number => {
	if (!Number.isInteger(value) || value < 0 || value > U32_MAX) {
		throw new RangeError(
			`u32 に渡せるのは 0 以上 ${U32_MAX} 以下の整数です: ${value}`,
		);
	}
	return value;
};

/** 64bit × 2 出力のバイト列を、2 つのワードにする。 */
export const toCubeWords = (bytes: Uint8Array): CubeWords => {
	if (bytes.length !== WORDS_LENGTH) {
		throw new RangeError(
			`64bit × 2 出力は ${WORDS_LENGTH} バイトです: ${bytes.length} バイト`,
		);
	}
	const view = viewOf(bytes);
	return {
		corners: view.getBigUint64(0, true),
		edges: view.getBigUint64(8, true),
	};
};

/** IDDFS のバイト列を、探索の結果にする。解は、渡したバイト列とは別の領域に写す。 */
export const toSearchResult = (bytes: Uint8Array): SearchResult => {
	if (bytes.length < SEARCH_HEADER_LENGTH) {
		throw new RangeError(
			`IDDFS の結果は ${SEARCH_HEADER_LENGTH} バイト以上です: ${bytes.length} バイト`,
		);
	}
	const view = viewOf(bytes);
	const found = view.getUint8(0);
	const visitedNodes = view.getBigUint64(1, true);
	const solution = bytes.slice(SEARCH_HEADER_LENGTH);
	if (found > 1) {
		throw new RangeError(`found は 0 か 1 です: ${found}`);
	}
	if (visitedNodes > Number.MAX_SAFE_INTEGER) {
		throw new RangeError(
			`visitedNodes が 2^53 以上で、number では正確に表せません: ${visitedNodes}`,
		);
	}
	if (found === 0 && solution.length > 0) {
		throw new RangeError("解が見つからないのに、解の Move ID 列があります");
	}
	if (!solution.every(isMoveId)) {
		throw new RangeError(`解に Move ID ではない値があります: ${solution}`);
	}
	return { found: found === 1, solution, visitedNodes: Number(visitedNodes) };
};

/** 解法のバイト列を、解法の契約の結果にする。解は、渡したバイト列とは別の領域に写す。 */
export const toSolveResult = (bytes: Uint8Array): SolveResult => {
	if (bytes.length === 0) {
		throw new RangeError("解法の結果は 1 バイト以上です: 0 バイト");
	}
	const code = viewOf(bytes).getUint8(0);
	const kind = SOLVE_KINDS[code];
	const solution = bytes.slice(1);
	if (kind === undefined) {
		throw new RangeError(`解法の結果の種類は 0 から 2 です: ${code}`);
	}
	if (kind !== "solved" && solution.length > 0) {
		throw new RangeError("解けていないのに、解の Move ID 列があります");
	}
	if (!solution.every(isMoveId)) {
		throw new RangeError(`解に Move ID ではない値があります: ${solution}`);
	}
	return kind === "solved" ? { kind, solution } : { kind };
};
