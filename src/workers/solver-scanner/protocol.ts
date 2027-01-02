// 解法用の Worker とやり取りするメッセージ（ARCHITECTURE.md 2.7）。
// メッセージの型と、境界を越えて届いた値がその型のとおりかを確かめる関数を置く。

import type { FaceletString } from "../../domain/facelet.ts";
import { isFaceletString } from "../../domain/facelet.ts";
import { isMoveId } from "../../domain/move.ts";
import type {
	SolveResult,
	StateSolverInfo,
} from "../../domain/state-solver.ts";

export type SolverScannerRequest =
	| { readonly kind: "list-solvers" }
	| {
			readonly kind: "solve";
			readonly solverId: string;
			readonly facelets: FaceletString;
			readonly maxDepth: number;
	  };

/** 解法ソルバーの一覧。defaultSolverId は、一覧の中のどれかを指す。 */
export type SolversResponse = {
	readonly kind: "solvers";
	readonly solvers: readonly StateSolverInfo[];
	readonly defaultSolverId: string;
};
/** 解法ソルバーの準備または解法が、例外を投げた。 */
export type SolverFailedResponse = {
	readonly kind: "solver-failed";
	/** 例外のメッセージ。 */
	readonly message: string;
};
/** そのほかの失敗。依頼の不正など。 */
export type FailedResponse = {
	readonly kind: "failed";
	readonly message: string;
};

/** 解法の結果は、解法の契約の出力をそのまま返す。どの応答も、kind で区別できる。 */
export type SolverScannerResponse =
	SolversResponse | SolveResult | SolverFailedResponse | FailedResponse;

/** 例外から、失敗に添えるメッセージを作る。 */
export const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

// ここから下は、Worker の境界を越えて届いた値の検証。

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
	typeof value === "object" && value !== null;
const isArray = (value: unknown): value is readonly unknown[] =>
	Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string";
const isNumber = (value: unknown): value is number => typeof value === "number";

const isStateSolverInfo = (value: unknown): value is StateSolverInfo =>
	isRecord(value) &&
	isString(value.id) &&
	isNumber(value.maxDepthLimit) &&
	isNumber(value.defaultMaxDepth);

/** 依頼の形をしているか。ID と手数上限は型だけを見て、値の正しさは、一覧を持つ側が見る。 */
export const isSolverScannerRequest = (
	value: unknown,
): value is SolverScannerRequest => {
	if (!isRecord(value)) {
		return false;
	}
	switch (value.kind) {
		case "list-solvers":
			return true;
		case "solve":
			return (
				isString(value.solverId) &&
				isString(value.facelets) &&
				isFaceletString(value.facelets) &&
				isNumber(value.maxDepth)
			);
		default:
			return false;
	}
};

/** 応答の形をしているか。既定の ID が一覧にあることと、解の各要素が Move ID であることも見る。 */
export const isSolverScannerResponse = (
	value: unknown,
): value is SolverScannerResponse => {
	if (!isRecord(value)) {
		return false;
	}
	switch (value.kind) {
		case "solvers": {
			const { solvers, defaultSolverId } = value;
			if (!isArray(solvers)) {
				return false;
			}
			// every は抜けた要素を飛ばすので、undefined で埋めてから見る。
			const items = Array.from(solvers);
			return (
				items.every(isStateSolverInfo) &&
				items.some(({ id }) => id === defaultSolverId)
			);
		}
		case "solved":
			return (
				value.solution instanceof Uint8Array && value.solution.every(isMoveId)
			);
		case "not-found":
		case "invalid-input":
			return true;
		case "solver-failed":
		case "failed":
			return isString(value.message);
		default:
			return false;
	}
};
