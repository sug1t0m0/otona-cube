// Benchmark Lab 用の Worker とやり取りするメッセージ（ARCHITECTURE.md 2.7）。
// メッセージの型と、受け取った値がその型のとおりかを確かめる関数を置く。

import type {
	Agreement,
	Comparison,
	Difference,
	ExpectationReading,
	NegativeControlRotationReport,
	RotationAgreement,
	RotationExpectation,
	RotationReport,
	SearchReport,
	TargetRotationReport,
	Timing,
} from "../bench/report.ts";
import type {
	CubeWords,
	NumberWords,
	SearchResult,
	SolverRole,
} from "../domain/contract.ts";
import type { FaceletString } from "../domain/facelet.ts";
import { isFaceletString } from "../domain/facelet.ts";
import type { MoveSequence } from "../domain/move.ts";

// app は bench を import できないので、結果の型をここから受け取る。
export type {
	Agreement,
	Comparison,
	Difference,
	ExpectationReading,
	RotationAgreement,
	RotationExpectation,
	RotationReport,
	SearchReport,
	Timing,
} from "../bench/report.ts";

/** 一覧に載せるソルバーの情報。画面は、ソルバーごとの違いをこれだけから知る。 */
export type SolverInfo = {
	readonly id: string;
	readonly role: SolverRole;
	/** 64bit × 2 出力（拡張操作）を持つか。 */
	readonly hasWords: boolean;
};

/** 計測した Worker の実行環境。計測条件として記録する。 */
export type WorkerEnvironment = {
	readonly crossOriginIsolated: boolean;
	readonly userAgent: string;
};

export type BenchRequest =
	| { readonly kind: "list-solvers" }
	| {
			readonly kind: "run-rotation";
			readonly solverId: string;
			readonly repeat: number;
	  }
	| {
			readonly kind: "run-search";
			readonly solverId: string;
			/** 計測用の入力集合にあるスクランブル表記。 */
			readonly scramble: string;
			readonly repeat: number;
	  }
	| {
			readonly kind: "cross-check-rotation";
			readonly reports: readonly RotationReport[];
	  }
	| {
			readonly kind: "cross-check-search";
			readonly reports: readonly SearchReport[];
	  };

export type FailureReason =
	"unknown-solver" | "unsupported-event" | "unknown-input" | "invalid-request";

export type SolversResponse = {
	readonly kind: "solvers";
	readonly solvers: readonly SolverInfo[];
};
export type RotationResponse = {
	readonly kind: "rotation";
	readonly report: RotationReport;
	readonly environment: WorkerEnvironment;
};
export type SearchResponse = {
	readonly kind: "search";
	readonly report: SearchReport;
	readonly environment: WorkerEnvironment;
};
export type RotationAgreementResponse = {
	readonly kind: "rotation-agreement";
	readonly agreement: RotationAgreement;
};
export type SearchAgreementResponse = {
	readonly kind: "search-agreement";
	readonly agreement: Agreement;
};
/**
 * ソルバーの準備または操作が例外を投げて、失敗した計測。計測値と出力は持たない。
 * ほかの失敗（FailedResponse）とは違い、計測の結果として扱う。
 */
export type SolverFailedResponse = {
	readonly kind: "solver-failed";
	readonly solverId: string;
	readonly role: SolverRole;
	/** 例外のメッセージ。 */
	readonly message: string;
};
/** 依頼を処理できなかったという応答。 */
export type FailedResponse = {
	readonly kind: "failed";
	readonly reason: FailureReason;
	readonly message: string;
};

/** 種目 A の計測 1 件の結果。 */
export type RotationOutcome = RotationResponse | SolverFailedResponse;
/** 種目 B の計測 1 件の結果。 */
export type SearchOutcome = SearchResponse | SolverFailedResponse;

export type BenchResponse =
	| SolversResponse
	| RotationResponse
	| SearchResponse
	| RotationAgreementResponse
	| SearchAgreementResponse
	| SolverFailedResponse
	| FailedResponse;

// ここから下は、Worker の境界を越えて届いた値の検証。
// 確かめるのは値の形だけで、数の範囲や、項目どうし、結果どうしのつじつまは見ない。

type Guard<Value> = (value: unknown) => value is Value;

const isString: Guard<string> = (value) => typeof value === "string";
const isNumber: Guard<number> = (value) => typeof value === "number";
const isBoolean: Guard<boolean> = (value) => typeof value === "boolean";
const isBigint: Guard<bigint> = (value) => typeof value === "bigint";
const isArray: Guard<readonly unknown[]> = (value) => Array.isArray(value);
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
	typeof value === "object" && value !== null;

/** 決まった文字列のどれかか。 */
const literal =
	<Value extends string>(...expected: readonly Value[]): Guard<Value> =>
	(value): value is Value =>
		expected.some((item) => item === value);

/** すべての要素が isItem を満たす配列か。every は抜けた要素を飛ばすので、undefined で埋めてから見る。 */
const arrayOf =
	<Item>(isItem: Guard<Item>): Guard<readonly Item[]> =>
	(value): value is readonly Item[] =>
		isArray(value) && Array.from(value).every(isItem);

/** すべての項目が、それぞれのガードを満たすオブジェクトか。ほかの項目があってもよい。 */
const objectOf = <Shape extends object>(
	fields: {
		readonly [Key in keyof Shape]: Guard<Shape[Key]>;
	},
): Guard<Shape> => {
	const entries = Object.entries<Guard<unknown>>(fields);
	return (value): value is Shape =>
		isRecord(value) && entries.every(([key, isField]) => isField(value[key]));
};

/** どれか 1 つのガードを満たすか。 */
const unionOf =
	<Value>(...guards: readonly Guard<Value>[]): Guard<Value> =>
	(value): value is Value =>
		guards.some((guard) => guard(value));

/** null か、isValue を満たすか。 */
const nullable =
	<Value>(isValue: Guard<Value>): Guard<Value | null> =>
	(value): value is Value | null =>
		value === null || isValue(value);

const isFacelets: Guard<FaceletString> = (value) =>
	isString(value) && isFaceletString(value);
const isMoves: Guard<MoveSequence> = (value) => value instanceof Uint8Array;
const isSolverRole: Guard<SolverRole> = literal("target", "negative-control");

const isCubeWords: Guard<CubeWords> = objectOf({
	corners: isBigint,
	edges: isBigint,
});
const isNumberWords: Guard<NumberWords> = objectOf({
	corners: isNumber,
	edges: isNumber,
});
const isSearchResult: Guard<SearchResult> = objectOf({
	found: isBoolean,
	solution: isMoves,
	visitedNodes: isNumber,
});

const isTiming: Guard<Timing> = objectOf({
	samplesMs: arrayOf(isNumber),
	medianMs: isNumber,
	minMs: isNumber,
});
const isDifference: Guard<Difference> = literal(
	"facelets",
	"corners",
	"edges",
	"found",
	"solution",
	"visitedNodes",
);
const isComparison: Guard<Comparison> = unionOf<Comparison>(
	objectOf({ kind: literal("match") }),
	objectOf({ kind: literal("mismatch"), differences: arrayOf(isDifference) }),
	objectOf({ kind: literal("no-expectation") }),
);
const isAgreement: Guard<Agreement> = unionOf<Agreement>(
	objectOf({ kind: literal("agree"), solverIds: arrayOf(isString) }),
	objectOf({ kind: literal("disagree"), groups: arrayOf(arrayOf(isString)) }),
	objectOf({ kind: literal("not-comparable") }),
);
const isRotationAgreement: Guard<RotationAgreement> = objectOf({
	facelets: isAgreement,
	words: isAgreement,
});
const isReading: Guard<ExpectationReading> = literal(
	"as-expected",
	"contrary",
	"undetermined",
);
const isRotationExpectation: Guard<RotationExpectation> = objectOf({
	facelets: isFacelets,
	words: isCubeWords,
});

/** 種目 A の報告のうち、役割によって型が変わらない項目。 */
const ROTATION_REPORT_FIELDS = {
	solverId: isString,
	seed: isNumber,
	length: isNumber,
	iterations: isNumber,
	timing: isTiming,
	nsPerMove: isNumber,
	stable: isBoolean,
	expected: nullable(isRotationExpectation),
	expectation: isComparison,
	reading: isReading,
};
const isTargetRotationReport: Guard<TargetRotationReport> = objectOf({
	...ROTATION_REPORT_FIELDS,
	role: literal("target"),
	facelets: isFacelets,
	words: nullable(isCubeWords),
});
// 負の対照の文字列は、フェイスレット文字列の形式を満たさないことがあるので、文字列かどうかだけを見る。
const isNegativeControlRotationReport: Guard<NegativeControlRotationReport> =
	objectOf({
		...ROTATION_REPORT_FIELDS,
		role: literal("negative-control"),
		facelets: isString,
		words: nullable(isNumberWords),
	});
const isRotationReport: Guard<RotationReport> = unionOf<RotationReport>(
	isTargetRotationReport,
	isNegativeControlRotationReport,
);
const isSearchReport: Guard<SearchReport> = objectOf({
	solverId: isString,
	scramble: isString,
	maxDepth: isNumber,
	timing: isTiming,
	// 中央値が 0 のときは有限の値にならないので、有限かどうかは見ない。
	nodesPerSecond: isNumber,
	result: isSearchResult,
	stable: isBoolean,
	solutionValid: isBoolean,
	expectation: isComparison,
	reading: isReading,
});

const isSolverInfo: Guard<SolverInfo> = objectOf({
	id: isString,
	role: isSolverRole,
	hasWords: isBoolean,
});
const isWorkerEnvironment: Guard<WorkerEnvironment> = objectOf({
	crossOriginIsolated: isBoolean,
	userAgent: isString,
});
const isFailureReason: Guard<FailureReason> = literal(
	"unknown-solver",
	"unsupported-event",
	"unknown-input",
	"invalid-request",
);

/** 依頼の形をしているか。repeat は数であることだけを見て、値の正しさは依頼を処理する側が見る。 */
export const isBenchRequest: Guard<BenchRequest> = unionOf<BenchRequest>(
	objectOf({ kind: literal("list-solvers") }),
	objectOf({
		kind: literal("run-rotation"),
		solverId: isString,
		repeat: isNumber,
	}),
	objectOf({
		kind: literal("run-search"),
		solverId: isString,
		scramble: isString,
		repeat: isNumber,
	}),
	objectOf({
		kind: literal("cross-check-rotation"),
		reports: arrayOf(isRotationReport),
	}),
	objectOf({
		kind: literal("cross-check-search"),
		reports: arrayOf(isSearchReport),
	}),
);

/** 応答の形をしているか。 */
export const isBenchResponse: Guard<BenchResponse> = unionOf<BenchResponse>(
	objectOf({ kind: literal("solvers"), solvers: arrayOf(isSolverInfo) }),
	objectOf({
		kind: literal("rotation"),
		report: isRotationReport,
		environment: isWorkerEnvironment,
	}),
	objectOf({
		kind: literal("search"),
		report: isSearchReport,
		environment: isWorkerEnvironment,
	}),
	objectOf({
		kind: literal("rotation-agreement"),
		agreement: isRotationAgreement,
	}),
	objectOf({ kind: literal("search-agreement"), agreement: isAgreement }),
	objectOf({
		kind: literal("solver-failed"),
		solverId: isString,
		role: isSolverRole,
		message: isString,
	}),
	objectOf({
		kind: literal("failed"),
		reason: isFailureReason,
		message: isString,
	}),
);
