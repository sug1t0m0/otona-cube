import { describe, expect, it, vi } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import type {
	Agreement,
	RotationAgreement,
	RotationResponse,
	SearchResponse,
	SolverFailedResponse,
} from "../../workers/protocol.ts";
import type { Job } from "./plan.ts";
import type { LabClient, RunEvent } from "./run.ts";
import { runJobs } from "./run.ts";

const TIMING = { samplesMs: [1], medianMs: 1, minMs: 1 };
const ENVIRONMENT = { crossOriginIsolated: true, userAgent: "test" };
const rotationOf = (solverId: string): RotationResponse => ({
	kind: "rotation",
	report: {
		solverId,
		role: "target",
		seed: 1,
		length: 10,
		iterations: 2,
		timing: TIMING,
		nsPerMove: 50_000,
		facelets: SOLVED_FACELETS,
		words: null,
		stable: true,
		expected: null,
		expectation: { kind: "no-expectation" },
		reading: "undetermined",
	},
	environment: ENVIRONMENT,
});
const searchOf = (solverId: string, scramble: string): SearchResponse => ({
	kind: "search",
	report: {
		solverId,
		scramble,
		maxDepth: 1,
		timing: TIMING,
		nodesPerSecond: 5000,
		result: { found: true, solution: Uint8Array.of(2), visitedNodes: 5 },
		stable: true,
		solutionValid: true,
		expectation: { kind: "match" },
		reading: "as-expected",
	},
	environment: ENVIRONMENT,
});
const failureOf = (solverId: string): SolverFailedResponse => ({
	kind: "solver-failed",
	solverId,
	role: "target",
	message: "計算できません",
});
const AGREEMENT: Agreement = { kind: "agree", solverIds: ["a", "b"] };
const ROTATION_AGREEMENT: RotationAgreement = {
	facelets: AGREEMENT,
	words: { kind: "not-comparable" },
};

/** 依頼にすぐ答える、偽の client。 */
const createLab = () => ({
	measureRotation: vi.fn<LabClient["measureRotation"]>((solverId) =>
		Promise.resolve(rotationOf(solverId)),
	),
	measureSearch: vi.fn<LabClient["measureSearch"]>((solverId, scramble) =>
		Promise.resolve(searchOf(solverId, scramble)),
	),
	checkRotationAgreement: vi.fn<LabClient["checkRotationAgreement"]>(() =>
		Promise.resolve(ROTATION_AGREEMENT),
	),
	checkSearchAgreement: vi.fn<LabClient["checkSearchAgreement"]>(() =>
		Promise.resolve(AGREEMENT),
	),
});

const JOBS: readonly Job[] = [
	{ kind: "rotation", solverId: "a" },
	{ kind: "rotation", solverId: "b" },
	{ kind: "rotation-agreement" },
	{ kind: "search", solverId: "a", scramble: "U" },
	{ kind: "search", solverId: "b", scramble: "U" },
	{ kind: "search-agreement", scramble: "U" },
	{ kind: "search", solverId: "a", scramble: "R" },
	{ kind: "search-agreement", scramble: "R" },
];

describe("runJobs", () => {
	it("依頼の順に実行し、始まりと結果を 1 件ずつ知らせる", async () => {
		const notify = vi.fn<(event: RunEvent) => void>();
		await runJobs(JOBS, 3, createLab(), new AbortController().signal, notify);
		expect(notify.mock.calls.map(([event]) => event)).toEqual([
			{ kind: "job-started", index: 0 },
			{ kind: "rotation-measured", outcome: rotationOf("a") },
			{ kind: "job-started", index: 1 },
			{ kind: "rotation-measured", outcome: rotationOf("b") },
			{ kind: "job-started", index: 2 },
			{ kind: "rotation-agreed", agreement: ROTATION_AGREEMENT },
			{ kind: "job-started", index: 3 },
			{ kind: "search-measured", scramble: "U", outcome: searchOf("a", "U") },
			{ kind: "job-started", index: 4 },
			{ kind: "search-measured", scramble: "U", outcome: searchOf("b", "U") },
			{ kind: "job-started", index: 5 },
			{ kind: "search-agreed", scramble: "U", agreement: AGREEMENT },
			{ kind: "job-started", index: 6 },
			{ kind: "search-measured", scramble: "R", outcome: searchOf("a", "R") },
			{ kind: "job-started", index: 7 },
			{ kind: "search-agreed", scramble: "R", agreement: AGREEMENT },
		]);
	});

	it("計測には、繰り返しの回数と中止の合図を渡す", async () => {
		const lab = createLab();
		const { signal } = new AbortController();
		await runJobs(JOBS, 3, lab, signal, () => {});
		expect(lab.measureRotation.mock.calls).toEqual([
			["a", 3, { signal }],
			["b", 3, { signal }],
		]);
		expect(lab.measureSearch.mock.calls).toEqual([
			["a", "U", 3, { signal }],
			["b", "U", 3, { signal }],
			["a", "R", 3, { signal }],
		]);
	});

	it("相互の比較には、同じ入力の計測結果だけを渡す", async () => {
		const lab = createLab();
		const { signal } = new AbortController();
		await runJobs(JOBS, 1, lab, signal, () => {});
		expect(lab.checkRotationAgreement.mock.calls).toEqual([
			[[rotationOf("a").report, rotationOf("b").report], { signal }],
		]);
		expect(lab.checkSearchAgreement.mock.calls).toEqual([
			[[searchOf("a", "U").report, searchOf("b", "U").report], { signal }],
			[[searchOf("a", "R").report], { signal }],
		]);
	});

	it("ソルバーの例外で終わった計測は、結果として知らせ、残りを続ける", async () => {
		const lab = createLab();
		const notify = vi.fn<(event: RunEvent) => void>();
		lab.measureRotation.mockResolvedValueOnce(failureOf("a"));
		lab.measureSearch.mockResolvedValueOnce(failureOf("a"));
		await runJobs(JOBS, 1, lab, new AbortController().signal, notify);
		const events = notify.mock.calls.map(([event]) => event);
		expect(events).toContainEqual({
			kind: "rotation-measured",
			outcome: failureOf("a"),
		});
		expect(events).toContainEqual({
			kind: "search-measured",
			scramble: "U",
			outcome: failureOf("a"),
		});
		expect(events.filter(({ kind }) => kind === "job-started")).toHaveLength(
			JOBS.length,
		);
	});

	it("相互の比較には、例外で終わった計測を渡さない", async () => {
		const lab = createLab();
		const { signal } = new AbortController();
		lab.measureRotation.mockResolvedValueOnce(failureOf("a"));
		lab.measureSearch.mockResolvedValueOnce(failureOf("a"));
		await runJobs(JOBS, 1, lab, signal, () => {});
		expect(lab.checkRotationAgreement.mock.calls).toEqual([
			[[rotationOf("b").report], { signal }],
		]);
		expect(lab.checkSearchAgreement.mock.calls).toEqual([
			[[searchOf("b", "U").report], { signal }],
			[[searchOf("a", "R").report], { signal }],
		]);
	});

	it("前の依頼が終わるまで、次の依頼を送らない", async () => {
		const lab = createLab();
		const log = vi.fn<(text: string) => void>();
		lab.measureRotation.mockImplementation(async (solverId) => {
			log(`${solverId} の開始`);
			await new Promise((resolve) => setTimeout(resolve));
			log(`${solverId} の終了`);
			return rotationOf(solverId);
		});
		await runJobs(JOBS, 1, lab, new AbortController().signal, () => {});
		expect(log.mock.calls.flat()).toEqual([
			"a の開始",
			"a の終了",
			"b の開始",
			"b の終了",
		]);
	});

	it("依頼が失敗または中止で終わると、残りを実行せず、その理由で失敗する", async () => {
		const lab = createLab();
		const notify = vi.fn<(event: RunEvent) => void>();
		const reason = new Error("中止");
		lab.measureRotation.mockRejectedValueOnce(reason);
		await expect(
			runJobs(JOBS, 1, lab, new AbortController().signal, notify),
		).rejects.toBe(reason);
		expect(notify.mock.calls).toEqual([[{ kind: "job-started", index: 0 }]]);
		expect(lab.measureRotation).toHaveBeenCalledTimes(1);
		expect(lab.measureSearch).not.toHaveBeenCalled();
	});

	it("依頼がなければ、何もせずに終わる", async () => {
		const notify = vi.fn<(event: RunEvent) => void>();
		await runJobs([], 1, createLab(), new AbortController().signal, notify);
		expect(notify).not.toHaveBeenCalled();
	});
});
