// Benchmark Lab の画面の状態と、その遷移。React には依存しない。

import { BENCH_SEARCH_VECTORS } from "../../domain/vectors.ts";
import type {
	Agreement,
	RotationAgreement,
	RotationOutcome,
	SearchOutcome,
	SolverInfo,
	WorkerEnvironment,
} from "../../workers/protocol.ts";
import type { Job, Selection } from "./plan.ts";
import type { RunEvent } from "./run.ts";

export type SolverList =
	| { readonly kind: "loading" }
	| { readonly kind: "loaded"; readonly solvers: readonly SolverInfo[] }
	| { readonly kind: "failed"; readonly message: string };

export type RunStatus =
	| { readonly kind: "idle" }
	| {
			readonly kind: "running";
			readonly jobs: readonly Job[];
			/** 実行中の依頼の位置。 */
			readonly current: number;
	  }
	| { readonly kind: "finished" }
	| { readonly kind: "aborted" }
	| { readonly kind: "failed"; readonly message: string };

/** 種目 B の計測 1 件の結果と、その入力。 */
export type SearchEntry = {
	readonly scramble: string;
	readonly outcome: SearchOutcome;
};

export type SearchAgreement = {
	readonly scramble: string;
	readonly agreement: Agreement;
};

export type LabState = {
	readonly solvers: SolverList;
	readonly selection: Selection;
	readonly status: RunStatus;
	readonly rotations: readonly RotationOutcome[];
	readonly rotationAgreement: RotationAgreement | null;
	readonly searches: readonly SearchEntry[];
	readonly searchAgreements: readonly SearchAgreement[];
};

export type LabAction =
	| { readonly kind: "solvers-loaded"; readonly solvers: readonly SolverInfo[] }
	| { readonly kind: "solvers-failed"; readonly message: string }
	| { readonly kind: "solver-toggled"; readonly solverId: string }
	| { readonly kind: "rotation-toggled" }
	| { readonly kind: "scramble-toggled"; readonly scramble: string }
	| { readonly kind: "repeat-changed"; readonly repeat: number }
	| { readonly kind: "run-started"; readonly jobs: readonly Job[] }
	| { readonly kind: "run-finished" }
	| { readonly kind: "run-aborted" }
	| { readonly kind: "run-failed"; readonly message: string }
	| RunEvent;

/** 最初は、種目 A と、種目 B の先頭の入力（動作確認用）を選んでおく。 */
export const INITIAL_STATE: LabState = {
	solvers: { kind: "loading" },
	selection: {
		solverIds: [],
		rotation: true,
		scrambles: BENCH_SEARCH_VECTORS.slice(0, 1).map(({ scramble }) => scramble),
		repeat: 5,
	},
	status: { kind: "idle" },
	rotations: [],
	rotationAgreement: null,
	searches: [],
	searchAgreements: [],
};

const toggle = (items: readonly string[], item: string): readonly string[] =>
	items.includes(item)
		? items.filter((other) => other !== item)
		: [...items, item];

const select = (state: LabState, selection: Partial<Selection>): LabState => ({
	...state,
	selection: { ...state.selection, ...selection },
});

export const reduce = (state: LabState, action: LabAction): LabState => {
	switch (action.kind) {
		case "solvers-loaded":
			// 一覧が届いたら、すべてのソルバーを選んでおく。
			return select(
				{ ...state, solvers: { kind: "loaded", solvers: action.solvers } },
				{ solverIds: action.solvers.map(({ id }) => id) },
			);
		case "solvers-failed":
			return { ...state, solvers: { kind: "failed", message: action.message } };
		case "solver-toggled":
			return select(state, {
				solverIds: toggle(state.selection.solverIds, action.solverId),
			});
		case "rotation-toggled":
			return select(state, { rotation: !state.selection.rotation });
		case "scramble-toggled":
			return select(state, {
				scrambles: toggle(state.selection.scrambles, action.scramble),
			});
		case "repeat-changed":
			return select(state, { repeat: action.repeat });
		case "run-started":
			// 前回の結果を消してから始める。
			return {
				...state,
				status: { kind: "running", jobs: action.jobs, current: 0 },
				rotations: [],
				rotationAgreement: null,
				searches: [],
				searchAgreements: [],
			};
		case "job-started":
			return state.status.kind === "running"
				? { ...state, status: { ...state.status, current: action.index } }
				: state;
		case "rotation-measured":
			return { ...state, rotations: [...state.rotations, action.outcome] };
		case "rotation-agreed":
			return { ...state, rotationAgreement: action.agreement };
		case "search-measured":
			return {
				...state,
				searches: [
					...state.searches,
					{ scramble: action.scramble, outcome: action.outcome },
				],
			};
		case "search-agreed":
			return {
				...state,
				searchAgreements: [
					...state.searchAgreements,
					{ scramble: action.scramble, agreement: action.agreement },
				],
			};
		case "run-finished":
			return { ...state, status: { kind: "finished" } };
		case "run-aborted":
			return { ...state, status: { kind: "aborted" } };
		case "run-failed":
			return { ...state, status: { kind: "failed", message: action.message } };
	}
};

/** 結果とともに記録する計測条件。 */
export type MeasurementConditions = WorkerEnvironment & {
	/** 繰り返しの回数。選択欄の値ではなく、実際に計測した回数。 */
	readonly repeat: number;
};

/** 表示中の結果の計測条件。計測値のある結果がなければ null。 */
export const conditionsOf = (state: LabState): MeasurementConditions | null => {
	// 1 度の実行の中では、どの計測も条件が同じなので、最初の 1 件から読み取る。
	const first = [
		...state.rotations,
		...state.searches.map(({ outcome }) => outcome),
	].find((outcome) => outcome.kind !== "solver-failed");
	return first === undefined
		? null
		: { ...first.environment, repeat: first.report.timing.samplesMs.length };
};
