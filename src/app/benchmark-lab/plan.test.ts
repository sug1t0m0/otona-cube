import { describe, expect, it } from "vitest";
import { BENCH_SEARCH_VECTORS } from "../../domain/vectors.ts";
import type { SolverInfo } from "../../workers/protocol.ts";
import type { Selection } from "./plan.ts";
import { isRunnable, isValidRepeat, planJobs } from "./plan.ts";

const SOLVERS: readonly SolverInfo[] = [
	{ id: "a", role: "target", hasWords: true },
	{ id: "control", role: "negative-control", hasWords: false },
	{ id: "b", role: "target", hasWords: false },
];
const SIX = "R U2 F' L D2 B";
const SEVEN = "R U2 F' L D2 B U'";

const NOTHING: Selection = {
	solverIds: [],
	rotation: false,
	scrambles: [],
	repeat: 1,
};

describe("planJobs", () => {
	it("選んだ順によらず、ソルバーは一覧の順、種目 B は入力集合の順に並べ、入力ごとに相互の比較を続ける", () => {
		expect(
			planJobs(SOLVERS, {
				solverIds: ["b", "control", "a"],
				rotation: true,
				scrambles: [SEVEN, SIX],
				repeat: 3,
			}),
		).toEqual([
			{ kind: "rotation", solverId: "a" },
			{ kind: "rotation", solverId: "control" },
			{ kind: "rotation", solverId: "b" },
			{ kind: "rotation-agreement" },
			{ kind: "search", solverId: "a", scramble: SIX },
			{ kind: "search", solverId: "b", scramble: SIX },
			{ kind: "search-agreement", scramble: SIX },
			{ kind: "search", solverId: "a", scramble: SEVEN },
			{ kind: "search", solverId: "b", scramble: SEVEN },
			{ kind: "search-agreement", scramble: SEVEN },
		]);
	});

	it("ソルバーが 1 つでも相互の比較を依頼し、比較できるかの判定は Worker に任せる", () => {
		expect(
			planJobs(SOLVERS, {
				...NOTHING,
				solverIds: ["a"],
				rotation: true,
				scrambles: [SIX],
			}),
		).toEqual([
			{ kind: "rotation", solverId: "a" },
			{ kind: "rotation-agreement" },
			{ kind: "search", solverId: "a", scramble: SIX },
			{ kind: "search-agreement", scramble: SIX },
		]);
	});

	it("計測するソルバーがなければ、相互の比較も依頼しない", () => {
		const all = {
			...NOTHING,
			rotation: true,
			scrambles: BENCH_SEARCH_VECTORS.map(({ scramble }) => scramble),
		};
		expect(planJobs(SOLVERS, all)).toEqual([]);
		expect(planJobs(SOLVERS, { ...all, solverIds: ["control"] })).toEqual([
			{ kind: "rotation", solverId: "control" },
			{ kind: "rotation-agreement" },
		]);
	});

	it("一覧にないソルバーと、入力集合にないスクランブルは並べない", () => {
		expect(
			planJobs(SOLVERS, {
				...NOTHING,
				solverIds: ["none"],
				rotation: true,
				scrambles: [SIX],
			}),
		).toEqual([]);
		expect(
			planJobs(SOLVERS, { ...NOTHING, solverIds: ["a"], scrambles: ["U"] }),
		).toEqual([]);
	});
});

describe("isValidRepeat", () => {
	it.each([1, 5, 1000])("1 以上の整数は正しい: %s", (repeat) => {
		expect(isValidRepeat(repeat)).toBe(true);
	});

	it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
		"それ以外は正しくない: %s",
		(repeat) => {
			expect(isValidRepeat(repeat)).toBe(false);
		},
	);
});

describe("isRunnable", () => {
	const selection = { ...NOTHING, solverIds: ["a"], rotation: true };

	it("実行する依頼があり、繰り返しの回数が正しければ、実行できる", () => {
		expect(isRunnable(SOLVERS, selection)).toBe(true);
	});

	it.each<[string, Partial<Selection>]>([
		["繰り返しの回数が正しくない", { repeat: Number.NaN }],
		["ソルバーを選んでいない", { solverIds: [] }],
		["種目を選んでいない", { rotation: false }],
		[
			"選んだソルバーが、選んだ種目の操作を持たない",
			{ solverIds: ["control"], rotation: false, scrambles: [SIX] },
		],
	])("%sときは、実行できない", (_, change) => {
		expect(isRunnable(SOLVERS, { ...selection, ...change })).toBe(false);
	});
});
