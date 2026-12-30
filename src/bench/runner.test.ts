import { describe, expect, expectTypeOf, it, vi } from "vitest";
import type {
	NegativeControlSolver,
	TargetSolver,
} from "../domain/contract.ts";
import { SOLVED_FACELETS, toFaceletString } from "../domain/facelet.ts";
import type { SearchVector } from "../domain/vectors.ts";
import { SOLVED_WORDS } from "../domain/vectors.ts";
import type { RotationInput } from "./input.ts";
import { ROTATION_EXPECTED, rotationBenchInputs } from "./input.ts";
import { runRotation, runSearch } from "./runner.ts";
import { createStandIn } from "./stand-in.ts";
import type { Clock } from "./timing.ts";

const OTHER_FACELETS = toFaceletString("URFDLB".repeat(9));
const standIn = createStandIn();
const { bench } = rotationBenchInputs();

/** F R U を上限 3 手で解く入力。 */
const SEARCH: SearchVector = {
	scramble: "F R U",
	moves: Uint8Array.of(6, 3, 0),
	maxDepth: 3,
	expected: {
		found: true,
		solution: Uint8Array.of(2, 5, 8),
		visitedNodes: 751,
	},
	visitedNodesByBound: [1, 19, 262, 469],
};

/** 呼ばれるたびに、ticks を先頭から 1 つずつ返す時計。 */
const clockOf = (ticks: readonly number[]) =>
	ticks.reduce(
		(clock, tick) => clock.mockReturnValueOnce(tick),
		vi.fn<Clock>(),
	);

/** 呼び出しの順序を events に記録するソルバーと時計。 */
const recorder = () => {
	const events: string[] = [];
	const solver: TargetSolver = {
		id: "recorder",
		role: "target",
		prepare: async () => {
			events.push("準備の開始");
			await Promise.resolve();
			events.push("準備の終了");
		},
		applyMoves: () => {
			events.push("連続回転");
			return SOLVED_FACELETS;
		},
		applyMovesToWords: () => {
			events.push("拡張操作");
			return SOLVED_WORDS;
		},
		solveIddfs: () => {
			events.push("IDDFS");
			return SEARCH.expected;
		},
	};
	// 記録した個数を、時刻の代わりに返す。
	const clock = () => events.push("時計");
	return { events, solver, clock };
};

describe("runRotation", () => {
	it("時計にはさまれるのは連続回転だけで、準備は前、拡張操作と判定は後になる", async () => {
		const { events, solver, clock } = recorder();
		const input: RotationInput = {
			seed: 1,
			moves: Uint8Array.of(0),
			iterations: 1,
			get expected() {
				events.push("判定");
				return null;
			},
		};
		await runRotation(solver, input, 2, clock);
		expect(events).toEqual([
			"準備の開始",
			"準備の終了",
			...["時計", "連続回転", "時計"],
			...["時計", "連続回転", "時計"],
			"拡張操作",
			"判定",
		]);
	});

	it("計測値と判定の結果を報告する", async () => {
		const clock = clockOf([0, 4, 10, 12, 20, 21, 30, 38]);
		const { nsPerMove, ...report } = await runRotation(
			standIn,
			bench,
			4,
			clock,
		);
		expect(report).toEqual({
			solverId: "stand-in",
			role: "target",
			seed: 0x4355_4245,
			length: 100_000,
			iterations: 100,
			timing: { samplesMs: [4, 2, 1, 8], medianMs: 3, minMs: 1 },
			facelets: ROTATION_EXPECTED.bench.facelets,
			words: ROTATION_EXPECTED.bench.words,
			stable: true,
			expected: ROTATION_EXPECTED.bench,
			expectation: { kind: "match" },
			reading: "as-expected",
		});
		// 中央値 3 ミリ秒 ÷ 1,000 万手。
		expect(nsPerMove).toBeCloseTo(0.3, 12);
	});

	it("列と反復回数を、そのまま操作に渡す", async () => {
		const applyMoves = vi.fn(standIn.applyMoves);
		const applyMovesToWords = vi.fn(() => SOLVED_WORDS);
		const solver = { ...standIn, applyMoves, applyMovesToWords };
		await runRotation(solver, bench, 3, () => 0);
		const args = [bench.moves, 100];
		expect(applyMoves.mock.calls).toEqual([args, args, args]);
		expect(applyMovesToWords.mock.calls).toEqual([args]);
	});

	it("繰り返しの間で出力が変わると stable が false になり、1 回目の出力を報告する", async () => {
		const applyMoves = vi
			.fn<TargetSolver["applyMoves"]>(() => OTHER_FACELETS)
			.mockReturnValueOnce(ROTATION_EXPECTED.bench.facelets);
		const report = await runRotation(
			{ ...standIn, applyMoves },
			bench,
			2,
			() => 0,
		);
		expect(report.stable).toBe(false);
		expect(report.facelets).toBe(ROTATION_EXPECTED.bench.facelets);
		expect(report.expectation).toEqual({ kind: "match" });
	});

	it("負の対照の出力を、文字列と number のまま報告し、不一致を期待どおりと読む", async () => {
		const broken = "?".repeat(54);
		const words = { corners: -1, edges: 2 ** 60 };
		const control: NegativeControlSolver = {
			id: "control",
			role: "negative-control",
			prepare: () => Promise.resolve(),
			applyMoves: () => broken,
			applyMovesToWords: () => words,
		};
		expect(await runRotation(control, bench, 2, () => 0)).toMatchObject({
			solverId: "control",
			role: "negative-control",
			facelets: broken,
			words,
			stable: true,
			expected: ROTATION_EXPECTED.bench,
			expectation: {
				kind: "mismatch",
				differences: ["facelets", "corners", "edges"],
			},
			reading: "as-expected",
		});
	});

	it("負の対照が期待値と一致したら、期待に反すると読む", async () => {
		const control: NegativeControlSolver = {
			id: "control",
			role: "negative-control",
			prepare: () => Promise.resolve(),
			applyMoves: () => ROTATION_EXPECTED.bench.facelets,
		};
		expect(await runRotation(control, bench, 1, () => 0)).toMatchObject({
			expectation: { kind: "match" },
			reading: "contrary",
		});
	});

	it("期待値のない入力では、期待値を null とし、判断しない", async () => {
		const input = { ...bench, expected: null };
		expect(await runRotation(standIn, input, 1, () => 0)).toMatchObject({
			expected: null,
			expectation: { kind: "no-expectation" },
			reading: "undetermined",
		});
	});

	it("拡張操作を持たない負の対照も計測でき、不一致を報告する", async () => {
		const control: NegativeControlSolver = {
			id: "control",
			role: "negative-control",
			prepare: () => Promise.resolve(),
			applyMoves: () => OTHER_FACELETS,
		};
		expect(await runRotation(control, bench, 1, () => 0)).toMatchObject({
			solverId: "control",
			role: "negative-control",
			words: null,
			expectation: { kind: "mismatch", differences: ["facelets"] },
		});
	});
});

describe("runSearch", () => {
	it("時計にはさまれるのは IDDFS だけで、準備は前、判定は後になる", async () => {
		const { events, solver, clock } = recorder();
		const vector: SearchVector = {
			...SEARCH,
			get expected() {
				events.push("期待値との照合");
				return SEARCH.expected;
			},
		};
		await runSearch(solver, vector, 2, clock);
		expect(events).toEqual([
			"準備の開始",
			"準備の終了",
			...["時計", "IDDFS", "時計"],
			...["時計", "IDDFS", "時計"],
			// 解の妥当性を、連続回転で確かめる。
			"連続回転",
			"期待値との照合",
		]);
	});

	it("計測値と判定の結果を報告する", async () => {
		const clock = clockOf([0, 500, 600, 1600, 1700, 1900]);
		expect(await runSearch(standIn, SEARCH, 3, clock)).toEqual({
			solverId: "stand-in",
			scramble: "F R U",
			maxDepth: 3,
			timing: { samplesMs: [500, 1000, 200], medianMs: 500, minMs: 200 },
			// 751 ノード ÷ 0.5 秒。
			nodesPerSecond: 1502,
			result: SEARCH.expected,
			stable: true,
			solutionValid: true,
			expectation: { kind: "match" },
			reading: "as-expected",
		});
	});

	it("期待値と異なる結果を、期待に反すると読む", async () => {
		const solveIddfs = () => ({ ...SEARCH.expected, visitedNodes: 1 });
		expect(
			await runSearch({ ...standIn, solveIddfs }, SEARCH, 1, () => 0),
		).toMatchObject({
			expectation: { kind: "mismatch", differences: ["visitedNodes"] },
			reading: "contrary",
		});
	});

	it("スクランブルと maxDepth を、そのまま操作に渡す", async () => {
		const solveIddfs = vi.fn(standIn.solveIddfs);
		await runSearch({ ...standIn, solveIddfs }, SEARCH, 2, () => 0);
		const args = [SEARCH.moves, 3];
		expect(solveIddfs.mock.calls).toEqual([args, args]);
	});

	it("繰り返しの間で結果が変わると stable が false になり、1 回目の結果を報告する", async () => {
		const solveIddfs = vi
			.fn<TargetSolver["solveIddfs"]>(() => ({
				...SEARCH.expected,
				visitedNodes: 1,
			}))
			.mockReturnValueOnce(SEARCH.expected);
		const report = await runSearch(
			{ ...standIn, solveIddfs },
			SEARCH,
			2,
			() => 0,
		);
		expect(report.stable).toBe(false);
		expect(report.result).toBe(SEARCH.expected);
	});

	it("解を適用しても完成状態にならなければ、解を不当とする", async () => {
		const solver = { ...standIn, applyMoves: () => OTHER_FACELETS };
		expect(await runSearch(solver, SEARCH, 1, () => 0)).toMatchObject({
			solutionValid: false,
			expectation: { kind: "match" },
		});
	});

	it("負の対照は、型で受け付けない", () => {
		type Accepted = Parameters<typeof runSearch>[0];
		expectTypeOf<TargetSolver>().toExtend<Accepted>();
		expectTypeOf<NegativeControlSolver>().not.toExtend<Accepted>();
	});
});
