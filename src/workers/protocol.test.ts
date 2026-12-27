import { describe, expect, it } from "vitest";
import type { SolverRole } from "../domain/contract.ts";
import { SOLVED_FACELETS } from "../domain/facelet.ts";
import type {
	Agreement,
	BenchRequest,
	BenchResponse,
	Comparison,
	Difference,
	FailureReason,
	RotationReport,
	SearchReport,
	WorkerEnvironment,
} from "./protocol.ts";
import { isBenchRequest, isBenchResponse } from "./protocol.ts";

const TIMING = { samplesMs: [1, 3], medianMs: 2, minMs: 1 };
const ROTATION: RotationReport = {
	solverId: "a",
	role: "target",
	seed: 1,
	length: 10,
	iterations: 2,
	timing: TIMING,
	nsPerMove: 50_000,
	facelets: SOLVED_FACELETS,
	words: { corners: 1n, edges: 2n },
	stable: true,
	expectation: { kind: "mismatch", differences: ["facelets"] },
};
const SEARCH: SearchReport = {
	solverId: "a",
	scramble: "U",
	maxDepth: 1,
	timing: TIMING,
	nodesPerSecond: 5000,
	result: { found: true, solution: Uint8Array.of(2), visitedNodes: 5 },
	stable: true,
	solutionValid: true,
	expectation: { kind: "match" },
};
const ENVIRONMENT: WorkerEnvironment = {
	crossOriginIsolated: true,
	userAgent: "test",
};

// 種類や値を型に足したら、ここにも足すまで型エラーになる。
const REQUESTS: {
	readonly [Kind in BenchRequest["kind"]]: BenchRequest & {
		readonly kind: Kind;
	};
} = {
	"list-solvers": { kind: "list-solvers" },
	"run-rotation": { kind: "run-rotation", solverId: "a", repeat: 3 },
	"run-search": {
		kind: "run-search",
		solverId: "a",
		scramble: "U",
		repeat: 3,
	},
	"cross-check-rotation": { kind: "cross-check-rotation", reports: [ROTATION] },
	"cross-check-search": { kind: "cross-check-search", reports: [SEARCH] },
};
const RESPONSES: {
	readonly [Kind in BenchResponse["kind"]]: BenchResponse & {
		readonly kind: Kind;
	};
} = {
	solvers: {
		kind: "solvers",
		solvers: [{ id: "a", role: "negative-control", hasWords: false }],
	},
	rotation: { kind: "rotation", report: ROTATION, environment: ENVIRONMENT },
	search: { kind: "search", report: SEARCH, environment: ENVIRONMENT },
	"rotation-agreement": {
		kind: "rotation-agreement",
		agreement: {
			facelets: { kind: "agree", solverIds: ["a", "b"] },
			words: { kind: "not-comparable" },
		},
	},
	"search-agreement": {
		kind: "search-agreement",
		agreement: { kind: "disagree", groups: [["a"], ["b"]] },
	},
	failed: { kind: "failed", reason: "solver-error", message: "壊れた" },
};
const COMPARISONS: {
	readonly [Kind in Comparison["kind"]]: Comparison & { readonly kind: Kind };
} = {
	match: { kind: "match" },
	mismatch: { kind: "mismatch", differences: [] },
	"no-expectation": { kind: "no-expectation" },
};
const AGREEMENTS: {
	readonly [Kind in Agreement["kind"]]: Agreement & { readonly kind: Kind };
} = {
	agree: { kind: "agree", solverIds: [] },
	disagree: { kind: "disagree", groups: [] },
	"not-comparable": { kind: "not-comparable" },
};
const ROLES: Readonly<Record<SolverRole, true>> = {
	target: true,
	"negative-control": true,
};
const DIFFERENCES: Readonly<Record<Difference, true>> = {
	facelets: true,
	corners: true,
	edges: true,
	found: true,
	solution: true,
	visitedNodes: true,
};
const REASONS: Readonly<Record<FailureReason, true>> = {
	"unknown-solver": true,
	"unsupported-event": true,
	"unknown-input": true,
	"invalid-request": true,
	"solver-error": true,
};

type Broken = { readonly path: string; readonly value: unknown };

/** 値の全体か、中のどこか 1 か所だけを、ありえない値（undefined と空のオブジェクト）に変えたものをすべて作る。 */
const breakOne = (value: unknown, path = "$"): readonly Broken[] => {
	const whole = [
		{ path: `${path} = undefined`, value: undefined },
		{ path: `${path} = {}`, value: {} },
	];
	if (
		typeof value !== "object" ||
		value === null ||
		value instanceof Uint8Array
	) {
		return whole;
	}
	const inner = Object.entries<unknown>({ ...value }).flatMap(([key, child]) =>
		breakOne(child, `${path}.${key}`).map((broken) => ({
			path: broken.path,
			value: Array.isArray(value)
				? value.with(Number(key), broken.value)
				: { ...value, [key]: broken.value },
		})),
	);
	return [...whole, ...inner];
};

const NOT_MESSAGES: readonly unknown[] = [
	undefined,
	null,
	true,
	0,
	1n,
	"",
	"list-solvers",
	[],
	{},
	{ kind: "unknown" },
	{ kind: "toString" },
	{ kind: ["list-solvers"] },
];

describe("isBenchRequest", () => {
	it.each(Object.values(REQUESTS))("$kind を受け入れる", (request) => {
		expect(isBenchRequest(request)).toBe(true);
		expect(isBenchRequest(structuredClone(request))).toBe(true);
	});

	it.each(Object.values(REQUESTS))(
		"$kind のどこか 1 か所でも壊れていれば、受け入れない",
		(request) => {
			const accepted = breakOne(request).filter(({ value }) =>
				isBenchRequest(value),
			);
			expect(accepted).toEqual([]);
		},
	);

	it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
		"数であれば、繰り返しの回数 %d も受け入れる",
		(repeat) => {
			expect(isBenchRequest({ ...REQUESTS["run-rotation"], repeat })).toBe(
				true,
			);
			expect(isBenchRequest({ ...REQUESTS["run-search"], repeat })).toBe(true);
		},
	);

	it("数を表す文字列は、数として受け入れない", () => {
		expect(isBenchRequest({ ...REQUESTS["run-rotation"], repeat: "3" })).toBe(
			false,
		);
	});

	it("依頼ではない値と、応答は受け入れない", () => {
		expect(
			[...NOT_MESSAGES, ...Object.values(RESPONSES)].filter(isBenchRequest),
		).toEqual([]);
	});
});

describe("isBenchResponse", () => {
	const rotationWith = (fields: Readonly<Record<string, unknown>>) => ({
		...RESPONSES.rotation,
		report: { ...ROTATION, ...fields },
	});

	it.each(Object.values(RESPONSES))("$kind を受け入れる", (response) => {
		expect(isBenchResponse(response)).toBe(true);
		expect(isBenchResponse(structuredClone(response))).toBe(true);
	});

	it.each(Object.values(RESPONSES))(
		"$kind のどこか 1 か所でも壊れていれば、受け入れない",
		(response) => {
			const accepted = breakOne(response).filter(({ value }) =>
				isBenchResponse(value),
			);
			expect(accepted).toEqual([]);
		},
	);

	it("照合と相互一致の結果、役割、失敗の理由は、どの種類も受け入れる", () => {
		const responses = [
			...Object.values(AGREEMENTS).map((agreement) => ({
				...RESPONSES["search-agreement"],
				agreement,
			})),
			...Object.keys(ROLES).map((role) => rotationWith({ role })),
			...Object.values(COMPARISONS).map((expectation) =>
				rotationWith({ expectation }),
			),
			...Object.keys(REASONS).map((reason) => ({
				...RESPONSES.failed,
				reason,
			})),
			rotationWith({
				expectation: {
					kind: "mismatch",
					differences: Object.keys(DIFFERENCES),
				},
			}),
		];
		expect(responses.filter((value) => !isBenchResponse(value))).toEqual([]);
	});

	it("2 ワードがない報告と、有限でない速度の報告を受け入れる", () => {
		expect(isBenchResponse(rotationWith({ words: null }))).toBe(true);
		expect(
			[Number.POSITIVE_INFINITY, Number.NaN].map((nodesPerSecond) =>
				isBenchResponse({
					...RESPONSES.search,
					report: { ...SEARCH, nodesPerSecond },
				}),
			),
		).toEqual([true, true]);
	});

	it("一覧にない文字列と、形の違う値は受け入れない", () => {
		const responses = [
			rotationWith({ facelets: SOLVED_FACELETS.slice(1) }),
			rotationWith({ facelets: SOLVED_FACELETS.replace("U", "X") }),
			rotationWith({ role: "unknown" }),
			rotationWith({ words: { corners: 1, edges: 2 } }),
			rotationWith({
				expectation: { kind: "mismatch", differences: ["unknown"] },
			}),
			rotationWith({ timing: { ...TIMING, samplesMs: new Array(1) } }),
			...[[2], Int8Array.of(2)].map((solution) => ({
				...RESPONSES.search,
				report: { ...SEARCH, result: { ...SEARCH.result, solution } },
			})),
			{ ...RESPONSES.failed, reason: "unknown" },
		];
		expect(responses.filter(isBenchResponse)).toEqual([]);
	});

	it("応答ではない値と、依頼は受け入れない", () => {
		expect(
			[...NOT_MESSAGES, ...Object.values(REQUESTS)].filter(isBenchResponse),
		).toEqual([]);
	});
});
