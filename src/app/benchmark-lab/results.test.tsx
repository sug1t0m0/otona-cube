import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import type {
	RotationReport,
	RotationResponse,
	SearchReport,
	SearchResponse,
} from "../../workers/protocol.ts";
import { Results } from "./results.tsx";
import type { LabState } from "./state.ts";
import { INITIAL_STATE } from "./state.ts";

const TIMING = { samplesMs: [30, 10, 20], medianMs: 20, minMs: 10 };
const ENVIRONMENT = { crossOriginIsolated: true, userAgent: "ブラウザ名" };
const SIX = "R U2 F' L D2 B";
const SEVEN = "R U2 F' L D2 B U'";

const rotation = (change: Partial<RotationReport> = {}): RotationResponse => ({
	kind: "rotation",
	report: {
		solverId: "a",
		role: "target",
		seed: 1,
		length: 10,
		iterations: 2,
		timing: TIMING,
		nsPerMove: 2,
		facelets: SOLVED_FACELETS,
		words: null,
		stable: true,
		expectation: { kind: "match" },
		...change,
	},
	environment: ENVIRONMENT,
});
const search = (change: Partial<SearchReport> = {}): SearchResponse => ({
	kind: "search",
	report: {
		solverId: "a",
		scramble: SIX,
		maxDepth: 6,
		timing: TIMING,
		nodesPerSecond: 5e6,
		result: { found: true, solution: Uint8Array.of(5, 2), visitedNodes: 1234 },
		stable: true,
		solutionValid: true,
		expectation: { kind: "match" },
		...change,
	},
	environment: ENVIRONMENT,
});

/** 画面に出る文字だけを、要素ごとに区切って取り出す。 */
const textOf = (change: Partial<LabState>, buildMode = "production"): string =>
	renderToStaticMarkup(
		<Results state={{ ...INITIAL_STATE, ...change }} buildMode={buildMode} />,
	)
		.replaceAll("&#x27;", "'")
		.replace(/(<[^>]*>)+/g, "|");

describe("Results", () => {
	it("計測していなければ、何も出さない", () => {
		expect(textOf({})).toBe("|");
	});

	it("種目 A の計測値と判定の結果を、受け取ったとおりに出す", () => {
		expect(textOf({ rotations: [rotation()] })).toContain(
			"|a|中央値|20.0 ms|最小値|10.0 ms|各回|30.0 / 10.0 / 20.0 ms|1 Move|2.00 ns/Move|照合|期待値と一致|出力|繰り返しで変わらない|64bit × 2|なし|",
		);
	});

	it("種目 A の不一致、出力の変化、2 ワードの有無を出す", () => {
		expect(
			textOf({
				rotations: [
					rotation({
						words: { corners: 1n, edges: 2n },
						stable: false,
						expectation: { kind: "mismatch", differences: ["edges"] },
					}),
				],
			}),
		).toContain(
			"|照合|期待値と不一致（edges）|出力|繰り返しで変わった|64bit × 2|あり|",
		);
	});

	it("種目 A で、ソルバーごとの結果を、それぞれの ID の欄に出す", () => {
		const text = textOf({
			rotations: [rotation(), rotation({ solverId: "b", nsPerMove: 3 })],
		});
		expect(text).toMatch(
			/\|a\|中央値\|.*\|2\.00 ns\/Move\|.*\|b\|中央値\|.*\|3\.00 ns\/Move\|/,
		);
	});

	it("種目 A の相互一致とビット単位比較を、分けて出す", () => {
		expect(
			textOf({
				rotations: [rotation(), rotation({ solverId: "b" })],
				rotationAgreement: {
					facelets: { kind: "agree", solverIds: ["a", "b"] },
					words: { kind: "not-comparable" },
				},
			}),
		).toContain("|相互一致|一致（a = b）|ビット単位比較|比較不能|");
	});

	it("種目 B の計測値と判定の結果を、受け取ったとおりに出す", () => {
		expect(textOf({ searches: [search()] })).toContain(
			`|${SIX}|a|中央値|20.0 ms|最小値|10.0 ms|各回|30.0 / 10.0 / 20.0 ms|探索速度|5.00 M nodes/s|訪問ノード数|1,234|解|R' U'|照合|期待値と一致|解の妥当性|妥当|出力|繰り返しで変わらない|`,
		);
	});

	it("種目 B で、ソルバーごとの結果を、それぞれの ID の欄に出す", () => {
		const text = textOf({
			searches: [search(), search({ solverId: "b", nodesPerSecond: 6e6 })],
		});
		expect(text).toMatch(
			/\|a\|中央値\|.*\|5\.00 M nodes\/s\|.*\|b\|中央値\|.*\|6\.00 M nodes\/s\|/,
		);
	});

	it.each<[SearchReport["expectation"], string]>([
		[
			{ kind: "mismatch", differences: ["visitedNodes"] },
			"期待値と不一致（訪問ノード数）",
		],
		[{ kind: "no-expectation" }, "期待値なし"],
	])(
		"種目 B の照合の結果を、受け取ったとおりに出す: $kind",
		(expectation, text) => {
			expect(textOf({ searches: [search({ expectation })] })).toContain(
				`|照合|${text}|解の妥当性|妥当|出力|繰り返しで変わらない|`,
			);
		},
	);

	it("種目 B の解の妥当性と出力の変化を、取り違えずに出す", () => {
		expect(textOf({ searches: [search({ solutionValid: false })] })).toContain(
			"|解の妥当性|不当|出力|繰り返しで変わらない|",
		);
		expect(textOf({ searches: [search({ stable: false })] })).toContain(
			"|解の妥当性|妥当|出力|繰り返しで変わった|",
		);
	});

	it("種目 B の結果を入力ごとに分け、相互一致をその入力の欄に出す", () => {
		const text = textOf({
			searches: [search(), search({ scramble: SEVEN, solverId: "b" })],
			searchAgreements: [
				{ scramble: SEVEN, agreement: { kind: "not-comparable" } },
				{
					scramble: SIX,
					agreement: { kind: "disagree", groups: [["a"], ["b"]] },
				},
			],
		});
		const [, six, seven] = text.split("種目 B: IDDFS");
		expect(six).toContain(`|${SIX}|a|`);
		expect(six).toContain("|相互一致|不一致（a ≠ b）|");
		expect(seven).toContain(`|${SEVEN}|b|`);
		expect(seven).toContain("|相互一致|比較不能|");
	});

	it("種目 A の計測から、計測条件を出す", () => {
		expect(textOf({ rotations: [rotation()] })).toContain(
			"|計測条件|繰り返しの回数|3|ビルド|production|crossOriginIsolated|true|ブラウザ|ブラウザ名|",
		);
	});

	it("種目 B だけの計測でも、計測条件を、受け取ったとおりに出す", () => {
		const response = {
			...search(),
			environment: { crossOriginIsolated: false, userAgent: "別のブラウザ" },
		};
		expect(textOf({ searches: [response] }, "development")).toContain(
			"|計測条件|繰り返しの回数|3|ビルド|development|crossOriginIsolated|false|ブラウザ|別のブラウザ|",
		);
	});
});
