import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { ROTATION_EXPECTED } from "../bench/input.ts";
import { createStandIn, STAND_IN_ID } from "../bench/stand-in.ts";
import type {
	NegativeControlSolver,
	TargetSolver,
} from "../domain/contract.ts";
import { BENCH_SEARCH_VECTORS } from "../domain/vectors.ts";
import type { HandlerContext } from "./handler.ts";
import {
	createMessageListener,
	handleRequest,
	selectSolvers,
} from "./handler.ts";
import type { BenchRequest, RotationReport, SearchReport } from "./protocol.ts";
import { isBenchResponse } from "./protocol.ts";

const standIn = createStandIn();
const BROKEN_FACELETS = "?".repeat(54);
const BROKEN_WORDS = { corners: -1, edges: 0.5 };
const control: NegativeControlSolver = {
	id: "control",
	role: "negative-control",
	prepare: () => Promise.resolve(),
	applyMoves: () => BROKEN_FACELETS,
	applyMovesToWords: () => BROKEN_WORDS,
};
/** 拡張操作を持たず、準備に失敗する負の対照。 */
const unpreparedControl: NegativeControlSolver = {
	id: "unprepared-control",
	role: "negative-control",
	prepare: () => Promise.reject(new Error("準備できません")),
	applyMoves: () => BROKEN_FACELETS,
};
/** 操作が例外を投げるソルバー。 */
const throwing: TargetSolver = {
	...standIn,
	id: "throwing",
	applyMoves: () => {
		throw new Error("計算できません");
	},
	solveIddfs: () => {
		throw "文字列の例外";
	},
};
/** 連続回転は終わるが、拡張操作が例外を投げるソルバー。 */
const wordsThrowing: TargetSolver = {
	...standIn,
	id: "words-throwing",
	applyMovesToWords: () => {
		throw new Error("2 ワードを計算できません");
	},
};
/** 準備に失敗するソルバー。 */
const unprepared: TargetSolver = {
	...standIn,
	id: "unprepared",
	prepare: () => Promise.reject(new Error("準備できません")),
};

const ENVIRONMENT = { crossOriginIsolated: true, userAgent: "test" };
const context: HandlerContext = {
	solvers: [standIn, control, throwing, unprepared, unpreparedControl],
	clock: () => 0,
	environment: ENVIRONMENT,
};
const ask = (request: BenchRequest) => handleRequest(request, context);

const rotationReport = async (): Promise<RotationReport> => {
	const response = await ask({
		kind: "run-rotation",
		solverId: STAND_IN_ID,
		repeat: 1,
	});
	if (response.kind !== "rotation") {
		throw new Error(`想定外の応答です: ${response.kind}`);
	}
	return response.report;
};
const searchReport = async (): Promise<SearchReport> => {
	const response = await ask({
		kind: "run-search",
		solverId: STAND_IN_ID,
		scramble: "R U2 F' L D2 B",
		repeat: 1,
	});
	if (response.kind !== "search") {
		throw new Error(`想定外の応答です: ${response.kind}`);
	}
	return response.report;
};

describe("selectSolvers", () => {
	it("registry が空なら、代役だけを一覧にする", () => {
		expect(selectSolvers([], () => standIn)).toEqual([standIn]);
	});

	it("registry に 1 つでもあれば、registry をそのまま使い、代役を作らない", () => {
		const createSolver = vi.fn(createStandIn);
		const registry = [control];
		expect(selectSolvers(registry, createSolver)).toBe(registry);
		expect(createSolver).not.toHaveBeenCalled();
	});
});

describe("list-solvers", () => {
	it("ID、役割、拡張操作の有無を、一覧の順に返す", async () => {
		expect(await ask({ kind: "list-solvers" })).toEqual({
			kind: "solvers",
			solvers: [
				{ id: "stand-in", role: "target", hasWords: true },
				{ id: "control", role: "negative-control", hasWords: true },
				{ id: "throwing", role: "target", hasWords: true },
				{ id: "unprepared", role: "target", hasWords: true },
				{
					id: "unprepared-control",
					role: "negative-control",
					hasWords: false,
				},
			],
		});
	});
});

describe("run-rotation", () => {
	it("種目 A の計測入力を、指定した回数だけ計測し、実行環境とともに返す", async () => {
		const clock = [0, 4, 10, 12].reduce(
			(mock, tick) => mock.mockReturnValueOnce(tick),
			vi.fn<HandlerContext["clock"]>(),
		);
		const response = await handleRequest(
			{ kind: "run-rotation", solverId: STAND_IN_ID, repeat: 2 },
			{ ...context, clock },
		);
		expect(response).toMatchObject({
			kind: "rotation",
			report: {
				solverId: STAND_IN_ID,
				seed: 0x4355_4245,
				length: 100_000,
				iterations: 100,
				timing: { samplesMs: [4, 2], medianMs: 3, minMs: 2 },
				facelets: ROTATION_EXPECTED.bench.facelets,
				words: ROTATION_EXPECTED.bench.words,
				expected: ROTATION_EXPECTED.bench,
				expectation: { kind: "match" },
				reading: "as-expected",
			},
			environment: ENVIRONMENT,
		});
	});

	it("負の対照も計測し、破綻した出力と、期待どおりの不一致を、結果として返す", async () => {
		const response = await ask({
			kind: "run-rotation",
			solverId: "control",
			repeat: 1,
		});
		expect(response).toMatchObject({
			kind: "rotation",
			report: {
				role: "negative-control",
				facelets: BROKEN_FACELETS,
				words: BROKEN_WORDS,
				expected: ROTATION_EXPECTED.bench,
				expectation: {
					kind: "mismatch",
					differences: ["facelets", "corners", "edges"],
				},
				reading: "as-expected",
			},
		});
		// 受け取る側の検証も通る。
		expect(isBenchResponse(structuredClone(response))).toBe(true);
	});
});

it("どの計測も例外で終わり、比べる結果が 1 つもなければ、失敗ではなく比較不能を返す", async () => {
	expect(await ask({ kind: "cross-check-rotation", reports: [] })).toEqual({
		kind: "rotation-agreement",
		agreement: {
			facelets: { kind: "not-comparable" },
			words: { kind: "not-comparable" },
		},
	});
	expect(await ask({ kind: "cross-check-search", reports: [] })).toEqual({
		kind: "search-agreement",
		agreement: { kind: "not-comparable" },
	});
});

describe("run-search", () => {
	it.each(BENCH_SEARCH_VECTORS)(
		"計測用の入力「$scramble」を計測し、実行環境とともに返す",
		async ({ scramble, maxDepth, expected }) => {
			expect(
				await ask({
					kind: "run-search",
					solverId: STAND_IN_ID,
					scramble,
					repeat: 2,
				}),
			).toMatchObject({
				kind: "search",
				report: {
					solverId: STAND_IN_ID,
					scramble,
					maxDepth,
					timing: { samplesMs: [0, 0] },
					result: expected,
					expectation: { kind: "match" },
				},
				environment: ENVIRONMENT,
			});
		},
	);
});

describe("cross-check-rotation", () => {
	it("相互一致とビット単位比較の結果を返す", async () => {
		const report = await rotationReport();
		const other = { ...report, solverId: "other", words: null };
		expect(
			await ask({ kind: "cross-check-rotation", reports: [report, other] }),
		).toEqual({
			kind: "rotation-agreement",
			agreement: {
				facelets: { kind: "agree", solverIds: [STAND_IN_ID, "other"] },
				words: { kind: "not-comparable" },
			},
		});
	});

	it("入力が違う結果と、同じソルバーの結果は比べない", async () => {
		const report = await rotationReport();
		const different = { ...report, solverId: "other", iterations: 1 };
		const responses = await Promise.all(
			[different, report].map((second) =>
				ask({ kind: "cross-check-rotation", reports: [report, second] }),
			),
		);
		expect(responses).toMatchObject([
			{ kind: "failed", reason: "invalid-request" },
			{ kind: "failed", reason: "invalid-request" },
		]);
	});
});

describe("cross-check-search", () => {
	it("相互一致の結果を返す", async () => {
		const report = await searchReport();
		const other = {
			...report,
			solverId: "other",
			result: { ...report.result, visitedNodes: 1 },
		};
		expect(
			await ask({ kind: "cross-check-search", reports: [report, other] }),
		).toEqual({
			kind: "search-agreement",
			agreement: { kind: "disagree", groups: [[STAND_IN_ID], ["other"]] },
		});
	});

	it("入力が違う結果と、同じソルバーの結果は比べない", async () => {
		const report = await searchReport();
		const different = { ...report, solverId: "other", maxDepth: 7 };
		const responses = await Promise.all(
			[different, report].map((second) =>
				ask({ kind: "cross-check-search", reports: [report, second] }),
			),
		);
		expect(responses).toMatchObject([
			{ kind: "failed", reason: "invalid-request" },
			{ kind: "failed", reason: "invalid-request" },
		]);
	});
});

describe("失敗の応答", () => {
	const rotation = {
		kind: "run-rotation",
		solverId: STAND_IN_ID,
		repeat: 1,
	} as const;
	const search = {
		kind: "run-search",
		solverId: STAND_IN_ID,
		scramble: "R U2 F' L D2 B",
		repeat: 1,
	} as const;

	it.each([0, -1, 1.5, Number.NaN])(
		"繰り返しの回数 %d は invalid-request",
		async (repeat) => {
			const expected = {
				kind: "failed",
				reason: "invalid-request",
				message: `繰り返しの回数は 1 以上の整数にしてください: ${repeat}`,
			};
			expect(await ask({ ...rotation, repeat })).toEqual(expected);
			expect(await ask({ ...search, repeat })).toEqual(expected);
		},
	);

	it("一覧にないソルバーは unknown-solver", async () => {
		const expected = {
			kind: "failed",
			reason: "unknown-solver",
			message: "一覧にないソルバーです: none",
		};
		expect(await ask({ ...rotation, solverId: "none" })).toEqual(expected);
		expect(await ask({ ...search, solverId: "none" })).toEqual(expected);
	});

	it("IDDFS を持たないソルバーへの種目 B の依頼は unsupported-event", async () => {
		expect(await ask({ ...search, solverId: "control" })).toEqual({
			kind: "failed",
			reason: "unsupported-event",
			message: "種目 B を持たないソルバーです: control",
		});
	});

	it("計測用の入力集合にないスクランブルは unknown-input", async () => {
		// U は検証用の入力集合にはあるが、計測用にはない。
		expect(await ask({ ...search, scramble: "U" })).toEqual({
			kind: "failed",
			reason: "unknown-input",
			message: "計測用の入力集合にないスクランブルです: U",
		});
	});

	it("操作や準備の例外は、ほかの失敗と区別し、失敗した計測として返す", async () => {
		expect(await ask({ ...rotation, solverId: "throwing" })).toEqual({
			kind: "solver-failed",
			solverId: "throwing",
			role: "target",
			message: "計算できません",
		});
		expect(await ask({ ...search, solverId: "throwing" })).toEqual({
			kind: "solver-failed",
			solverId: "throwing",
			role: "target",
			message: "文字列の例外",
		});
		expect(await ask({ ...search, solverId: "unprepared" })).toEqual({
			kind: "solver-failed",
			solverId: "unprepared",
			role: "target",
			message: "準備できません",
		});
		expect(await ask({ ...rotation, solverId: "unprepared-control" })).toEqual({
			kind: "solver-failed",
			solverId: "unprepared-control",
			role: "negative-control",
			message: "準備できません",
		});
	});

	it("拡張操作の例外も、連続回転が終わった後であっても、失敗した計測として返す", async () => {
		expect(
			await handleRequest(
				{ ...rotation, solverId: "words-throwing" },
				{ ...context, solvers: [wordsThrowing] },
			),
		).toEqual({
			kind: "solver-failed",
			solverId: "words-throwing",
			role: "target",
			message: "2 ワードを計算できません",
		});
	});

	it("計測の外で起きた想定外の例外は、ソルバーの例外として扱わない", async () => {
		const error = new Error("一覧を読めません");
		const broken: HandlerContext = {
			...context,
			get solvers(): HandlerContext["solvers"] {
				throw error;
			},
		};
		const send = vi.fn();
		const reportFailure = vi.fn();
		await createMessageListener(
			broken,
			send,
			reportFailure,
		)({ data: { kind: "list-solvers" } });
		expect(send).not.toHaveBeenCalled();
		expect(reportFailure.mock.calls).toEqual([[error]]);
	});
});

describe("形の不正な依頼", () => {
	const INVALID = {
		kind: "failed",
		reason: "invalid-request",
		message: "依頼の形式が不正です",
	};
	const rotation = {
		kind: "run-rotation",
		solverId: STAND_IN_ID,
		repeat: 1,
	};

	it("入口は、届いた値を型のわからない値として受け取る", () => {
		expectTypeOf(handleRequest).parameter(0).toBeUnknown();
	});

	it.each<[string, unknown]>([
		["undefined", undefined],
		["null", null],
		["文字列", "list-solvers"],
		["数", 1],
		["配列", []],
		["空のオブジェクト", {}],
		["未知の種類", { ...rotation, kind: "unknown" }],
		["文字列ではない ID", { ...rotation, solverId: 1 }],
		["文字列の繰り返しの回数", { ...rotation, repeat: "1" }],
		["繰り返しの回数の欠落", { kind: "run-rotation", solverId: STAND_IN_ID }],
		[
			"スクランブルの欠落",
			{ kind: "run-search", solverId: STAND_IN_ID, repeat: 1 },
		],
		["結果の欠落（連続回転）", { kind: "cross-check-rotation" }],
		["結果の欠落（IDDFS）", { kind: "cross-check-search" }],
		[
			"配列ではない結果",
			{ kind: "cross-check-rotation", reports: { length: 0 } },
		],
		["null の結果", { kind: "cross-check-search", reports: [null] }],
	])("%s は、計測せずに invalid-request", async (_, request) => {
		const clock = vi.fn(() => 0);
		expect(await handleRequest(request, { ...context, clock })).toEqual(
			INVALID,
		);
		expect(clock).not.toHaveBeenCalled();
	});

	it("一部が壊れた結果の組と、別の種目の結果は invalid-request", async () => {
		const rotationResult = await rotationReport();
		const searchResult = await searchReport();
		const requests: readonly unknown[] = [
			{
				kind: "cross-check-rotation",
				reports: [rotationResult, { ...rotationResult, facelets: "U" }],
			},
			{
				kind: "cross-check-search",
				reports: [searchResult, { ...searchResult, result: null }],
			},
			{ kind: "cross-check-rotation", reports: [searchResult] },
			{ kind: "cross-check-search", reports: [rotationResult] },
		];
		expect(
			await Promise.all(
				requests.map((request) => handleRequest(request, context)),
			),
		).toEqual(requests.map(() => INVALID));
	});
});

describe("createMessageListener", () => {
	it("イベントの data を依頼として処理し、応答を 1 回送る", async () => {
		const send = vi.fn();
		const reportFailure = vi.fn();
		const listener = createMessageListener(context, send, reportFailure);
		const request: BenchRequest = { kind: "list-solvers" };
		await listener({ data: request });
		expect(send.mock.calls).toEqual([[await ask(request)]]);
		expect(reportFailure).not.toHaveBeenCalled();
	});

	it("形の不正な依頼にも応答を送る", async () => {
		const send = vi.fn();
		const reportFailure = vi.fn();
		await createMessageListener(
			context,
			send,
			reportFailure,
		)({ data: undefined });
		expect(send.mock.calls).toMatchObject([
			[{ kind: "failed", reason: "invalid-request" }],
		]);
		expect(reportFailure).not.toHaveBeenCalled();
	});

	it("応答を送れなければ、その例外を伝える", async () => {
		const error = new Error("複製できません");
		const send = vi.fn(() => {
			throw error;
		});
		const reportFailure = vi.fn();
		await createMessageListener(
			context,
			send,
			reportFailure,
		)({ data: { kind: "list-solvers" } });
		expect(send).toHaveBeenCalledTimes(1);
		expect(reportFailure.mock.calls).toEqual([[error]]);
	});
});

it("依頼と応答は、どの種類も構造化複製で変わらない", async () => {
	const requests: readonly BenchRequest[] = [
		{ kind: "list-solvers" },
		{ kind: "run-rotation", solverId: STAND_IN_ID, repeat: 1 },
		{
			kind: "run-search",
			solverId: STAND_IN_ID,
			scramble: "R U2 F' L D2 B",
			repeat: 1,
		},
		{ kind: "cross-check-rotation", reports: [await rotationReport()] },
		{ kind: "cross-check-search", reports: [await searchReport()] },
		{ kind: "run-rotation", solverId: "none", repeat: 1 },
		{ kind: "run-rotation", solverId: "control", repeat: 1 },
		{ kind: "run-rotation", solverId: "throwing", repeat: 1 },
	];
	const responses = await Promise.all(requests.map(ask));
	expect(responses.map(({ kind }) => kind)).toEqual([
		"solvers",
		"rotation",
		"search",
		"rotation-agreement",
		"search-agreement",
		"failed",
		"rotation",
		"solver-failed",
	]);
	expect(structuredClone(requests)).toEqual(requests);
	expect(structuredClone(responses)).toEqual(responses);
});
