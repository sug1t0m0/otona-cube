import { describe, expect, it } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import type {
	Agreement,
	RotationResponse,
	SearchResponse,
	SolverInfo,
} from "../../workers/protocol.ts";
import type { Job } from "./plan.ts";
import type { LabAction, LabState } from "./state.ts";
import { conditionsOf, INITIAL_STATE, reduce } from "./state.ts";

const SOLVERS: readonly SolverInfo[] = [
	{ id: "a", role: "target", hasWords: true },
	{ id: "control", role: "negative-control", hasWords: false },
];
const JOBS: readonly Job[] = [
	{ kind: "rotation", solverId: "a" },
	{ kind: "rotation-agreement" },
];
const ROTATION: RotationResponse = {
	kind: "rotation",
	report: {
		solverId: "a",
		role: "target",
		seed: 1,
		length: 10,
		iterations: 2,
		timing: { samplesMs: [3, 1, 2], medianMs: 2, minMs: 1 },
		nsPerMove: 50_000,
		facelets: SOLVED_FACELETS,
		words: null,
		stable: true,
		expectation: { kind: "match" },
	},
	environment: { crossOriginIsolated: true, userAgent: "rotation" },
};
const SEARCH: SearchResponse = {
	kind: "search",
	report: {
		solverId: "a",
		scramble: "U",
		maxDepth: 1,
		timing: { samplesMs: [4, 5], medianMs: 4.5, minMs: 4 },
		nodesPerSecond: 5000,
		result: { found: true, solution: Uint8Array.of(2), visitedNodes: 5 },
		stable: true,
		solutionValid: true,
		expectation: { kind: "match" },
	},
	environment: { crossOriginIsolated: false, userAgent: "search" },
};
const AGREEMENT: Agreement = { kind: "agree", solverIds: ["a", "b"] };
const ROTATION_AGREEMENT = {
	facelets: AGREEMENT,
	words: { kind: "not-comparable" },
} as const;

/** 操作を先頭から順に当てはめる。 */
const after = (state: LabState, ...actions: readonly LabAction[]): LabState =>
	actions.reduce(reduce, state);

const LOADED = after(INITIAL_STATE, {
	kind: "solvers-loaded",
	solvers: SOLVERS,
});
const RUNNING = after(LOADED, { kind: "run-started", jobs: JOBS });
const FINISHED = after(
	RUNNING,
	{ kind: "rotation-measured", response: ROTATION },
	{ kind: "rotation-agreed", agreement: ROTATION_AGREEMENT },
	{ kind: "search-measured", response: SEARCH },
	{ kind: "search-agreed", scramble: "U", agreement: AGREEMENT },
	{ kind: "run-finished" },
);

describe("ソルバーの一覧", () => {
	it("最初は取得中で、種目 A と、種目 B の動作確認用の入力だけを選んでいる", () => {
		expect(INITIAL_STATE).toMatchObject({
			solvers: { kind: "loading" },
			selection: {
				solverIds: [],
				rotation: true,
				scrambles: ["R U2 F' L D2 B"],
				repeat: 5,
			},
			status: { kind: "idle" },
		});
	});

	it("一覧が届いたら、すべてのソルバーを選ぶ", () => {
		expect(LOADED.solvers).toEqual({ kind: "loaded", solvers: SOLVERS });
		expect(LOADED.selection).toEqual({
			...INITIAL_STATE.selection,
			solverIds: ["a", "control"],
		});
	});

	it("取得に失敗したら、理由を持つ", () => {
		expect(
			after(INITIAL_STATE, { kind: "solvers-failed", message: "理由" }).solvers,
		).toEqual({ kind: "failed", message: "理由" });
	});
});

describe("選択", () => {
	it("ソルバーを切り替える", () => {
		const removed = after(LOADED, { kind: "solver-toggled", solverId: "a" });
		expect(removed.selection.solverIds).toEqual(["control"]);
		expect(
			after(removed, { kind: "solver-toggled", solverId: "a" }).selection
				.solverIds,
		).toEqual(["control", "a"]);
	});

	it("種目 A を切り替える", () => {
		const removed = after(LOADED, { kind: "rotation-toggled" });
		expect(removed.selection.rotation).toBe(false);
		expect(
			after(removed, { kind: "rotation-toggled" }).selection.rotation,
		).toBe(true);
	});

	it("種目 B の入力を切り替える", () => {
		const added = after(LOADED, { kind: "scramble-toggled", scramble: "U" });
		expect(added.selection.scrambles).toEqual(["R U2 F' L D2 B", "U"]);
		expect(
			after(added, { kind: "scramble-toggled", scramble: "R U2 F' L D2 B" })
				.selection.scrambles,
		).toEqual(["U"]);
	});

	it("繰り返しの回数を変える", () => {
		expect(
			after(LOADED, { kind: "repeat-changed", repeat: 9 }).selection,
		).toEqual({ ...LOADED.selection, repeat: 9 });
	});
});

describe("実行", () => {
	it("始めると、先頭の依頼を実行中にする", () => {
		expect(RUNNING.status).toEqual({ kind: "running", jobs: JOBS, current: 0 });
	});

	it("依頼が始まるたびに、実行中の位置を進める", () => {
		expect(after(RUNNING, { kind: "job-started", index: 1 }).status).toEqual({
			kind: "running",
			jobs: JOBS,
			current: 1,
		});
	});

	it("実行中でなければ、依頼の始まりを無視する", () => {
		expect(after(FINISHED, { kind: "job-started", index: 1 })).toBe(FINISHED);
	});

	it("結果を、届いた順に積む", () => {
		const second = {
			...ROTATION,
			report: { ...ROTATION.report, solverId: "b" },
		};
		expect(FINISHED).toMatchObject({
			status: { kind: "finished" },
			rotations: [ROTATION],
			rotationAgreement: ROTATION_AGREEMENT,
			searches: [SEARCH],
			searchAgreements: [{ scramble: "U", agreement: AGREEMENT }],
		});
		expect(
			after(
				FINISHED,
				{ kind: "rotation-measured", response: second },
				{ kind: "search-measured", response: SEARCH },
				{
					kind: "search-agreed",
					scramble: "R",
					agreement: { kind: "not-comparable" },
				},
			),
		).toMatchObject({
			rotations: [ROTATION, second],
			searches: [SEARCH, SEARCH],
			searchAgreements: [
				{ scramble: "U", agreement: AGREEMENT },
				{ scramble: "R", agreement: { kind: "not-comparable" } },
			],
		});
	});

	it("もう一度始めると、選択を残して前回の結果を消す", () => {
		const selection = { ...FINISHED.selection, repeat: 9 };
		expect(
			after(
				FINISHED,
				{ kind: "repeat-changed", repeat: 9 },
				{ kind: "run-started", jobs: JOBS },
			),
		).toEqual({ ...RUNNING, selection });
	});

	it("中止または失敗で終わっても、そこまでの結果を残す", () => {
		const measured = after(RUNNING, {
			kind: "rotation-measured",
			response: ROTATION,
		});
		expect(after(measured, { kind: "run-aborted" })).toEqual({
			...measured,
			status: { kind: "aborted" },
		});
		expect(after(measured, { kind: "run-failed", message: "理由" })).toEqual({
			...measured,
			status: { kind: "failed", message: "理由" },
		});
	});
});

describe("conditionsOf", () => {
	it("まだ計測していなければ、計測条件はない", () => {
		expect(conditionsOf(RUNNING)).toBeNull();
	});

	it("計測した Worker の実行環境と、実際に計測した回数を返す", () => {
		const changed = after(FINISHED, { kind: "repeat-changed", repeat: 9 });
		expect(conditionsOf(changed)).toEqual({
			crossOriginIsolated: true,
			userAgent: "rotation",
			repeat: 3,
		});
	});

	it("種目 A を計測していなければ、種目 B の計測から読み取る", () => {
		expect(
			conditionsOf(
				after(RUNNING, { kind: "search-measured", response: SEARCH }),
			),
		).toEqual({ crossOriginIsolated: false, userAgent: "search", repeat: 2 });
	});
});
