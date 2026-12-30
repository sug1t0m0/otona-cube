import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import type {
	RotationReport,
	RotationResponse,
	SearchReport,
	SearchResponse,
	SolverFailedResponse,
} from "../../workers/protocol.ts";
import { Results } from "./results.tsx";
import type { LabState, SearchEntry } from "./state.ts";
import { INITIAL_STATE } from "./state.ts";

const TIMING = { samplesMs: [30, 10, 20], medianMs: 20, minMs: 10 };
const ENVIRONMENT = { crossOriginIsolated: true, userAgent: "ブラウザ名" };
const SIX = "R U2 F' L D2 B";
const SEVEN = "R U2 F' L D2 B U'";

const EXPECTED = {
	facelets: SOLVED_FACELETS,
	words: { corners: 1n, edges: 2n },
};
const TARGET: RotationReport & { readonly role: "target" } = {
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
	expected: EXPECTED,
	expectation: { kind: "match" },
	reading: "as-expected",
};
const rotation = (change: Partial<typeof TARGET> = {}): RotationResponse => ({
	kind: "rotation",
	report: { ...TARGET, ...change },
	environment: ENVIRONMENT,
});
/** 負の対照の、破綻した出力の結果。 */
const CONTROL: RotationResponse = {
	kind: "rotation",
	report: {
		...TARGET,
		solverId: "control",
		role: "negative-control",
		facelets: "?".repeat(54),
		words: { corners: -1, edges: 0.5 },
		expectation: {
			kind: "mismatch",
			differences: ["facelets", "corners", "edges"],
		},
		reading: "as-expected",
	},
	environment: ENVIRONMENT,
};
const failure = (
	change: Partial<SolverFailedResponse> = {},
): SolverFailedResponse => ({
	kind: "solver-failed",
	solverId: "a",
	role: "target",
	message: "計算できません",
	...change,
});
const searchResponse = (
	change: Partial<SearchReport> = {},
): SearchResponse => ({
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
		reading: "as-expected",
		...change,
	},
	environment: ENVIRONMENT,
});
const search = (change: Partial<SearchReport> = {}): SearchEntry => ({
	scramble: change.scramble ?? SIX,
	outcome: searchResponse(change),
});

const htmlOf = (change: Partial<LabState>, buildMode = "production"): string =>
	renderToStaticMarkup(
		<Results state={{ ...INITIAL_STATE, ...change }} buildMode={buildMode} />,
	);

/** 画面に出る文字だけを、要素ごとに区切って取り出す。 */
const textOf = (change: Partial<LabState>, buildMode = "production"): string =>
	htmlOf(change, buildMode)
		.replaceAll("&#x27;", "'")
		.replace(/(<[^>]*>)+/g, "|");

describe("Results", () => {
	it("計測していなければ、何も出さない", () => {
		expect(textOf({})).toBe("|");
	});

	it("種目 A の計測値と判定の結果を、受け取ったとおりに出す", () => {
		expect(textOf({ rotations: [rotation()] })).toContain(
			"|a|中央値|20.0 ms|最小値|10.0 ms|各回|30.0 / 10.0 / 20.0 ms|1 Move|2.00 ns/Move|照合|期待値と一致|読み方|期待どおり|出力|繰り返しで変わらない|",
		);
	});

	it("種目 A の不一致と、出力の変化を出す", () => {
		expect(
			textOf({
				rotations: [
					rotation({
						stable: false,
						expectation: { kind: "mismatch", differences: ["edges"] },
						reading: "contrary",
					}),
				],
			}),
		).toContain(
			"|照合|期待値と不一致（edges）|読み方|期待に反する|出力|繰り返しで変わった|",
		);
	});

	it("種目 A の出力と期待値を、上下に並べて出す", () => {
		const facelets =
			"UUUUUUUUU RRRRRRRRR FFFFFFFFF DDDDDDDDD LLLLLLLLL BBBBBBBBB";
		expect(
			textOf({ rotations: [rotation({ words: { corners: 3n, edges: 4n } })] }),
		).toContain(
			`|フェイスレット|出力|${facelets}|期待値|${facelets}` +
				"|corners|出力|0x0000_0000_0000_0003|期待値|0x0000_0000_0000_0001" +
				"|edges|出力|0x0000_0000_0000_0004|期待値|0x0000_0000_0000_0002|",
		);
		expect(textOf({ rotations: [rotation()] })).toContain(
			"|corners|出力|なし|期待値|0x0000_0000_0000_0001|",
		);
	});

	it("負の対照の破綻した出力を、受け取ったまま、期待値と並べて出す", () => {
		expect(textOf({ rotations: [CONTROL] })).toContain(
			"|フェイスレット|出力|????????? ????????? ????????? ????????? ????????? ?????????" +
				"|期待値|UUUUUUUUU RRRRRRRRR FFFFFFFFF DDDDDDDDD LLLLLLLLL BBBBBBBBB" +
				"|corners|出力（10 進）|-1|出力（16 進）|0xFFFF_FFFF_FFFF_FFFF|期待値|0x0000_0000_0000_0001" +
				"|edges|出力（10 進）|0.5|期待値|0x0000_0000_0000_0002|",
		);
	});

	it("種目 A を、結果が持つ役割で 2 つの枠に分け、相互の比較は対象ソルバーの枠に出す", () => {
		const text = textOf({
			// 届いた順は、枠の分け方に影響しない。
			rotations: [
				CONTROL,
				rotation(),
				failure({ solverId: "broken-control", role: "negative-control" }),
				failure({ solverId: "b" }),
			],
			rotationAgreement: {
				facelets: { kind: "not-comparable" },
				words: { kind: "not-comparable" },
			},
		});
		const [, target = "", control = ""] = text.split("種目 A: 連続回転");
		expect(target).toMatch(/^（対象ソルバー）\|a\|.*\|b\|結果\|/);
		expect(target).toContain("|相互一致|比較不能|ビット単位比較|比較不能|");
		expect(target).not.toContain("control");
		expect(control).toMatch(
			/^（負の対照）\|[^|]*性能比較に使わない。\|control\|中央値\|20\.0 ms\|.*\|broken-control\|結果\|/,
		);
		expect(control).not.toContain("相互一致");
	});

	it("片方の役割の結果しかなければ、その枠だけを出す", () => {
		expect(textOf({ rotations: [rotation()] })).not.toContain("負の対照");
		expect(textOf({ rotations: [CONTROL] })).not.toContain("対象ソルバー");
	});

	it("例外で終わった計測は、例外のメッセージだけを出し、計測値と出力を出さない", () => {
		expect(textOf({ rotations: [failure()] })).toMatch(
			/\|a\|結果\|例外で終わった\|例外\|計算できません\|$/,
		);
		expect(
			textOf({ searches: [{ scramble: SIX, outcome: failure() }] }),
		).toMatch(
			/\|R U2 F' L D2 B\|a\|結果\|例外で終わった\|例外\|計算できません\|$/,
		);
	});

	it("照合の色は、読み方に合わせる", () => {
		const mismatch = { kind: "mismatch", differences: ["edges"] } as const;
		const OK = "text-emerald-700";
		const NG = "text-red-700";
		/** 照合の文言に付いたクラス。 */
		const toneOf = (html: string): string | undefined =>
			/<span class="([^"]*)">期待値と/.exec(html)?.[1];
		expect(toneOf(htmlOf({ rotations: [CONTROL] }))).toContain(OK);
		expect(
			toneOf(
				htmlOf({
					rotations: [rotation({ expectation: mismatch, reading: "contrary" })],
				}),
			),
		).toContain(NG);
		expect(
			toneOf(
				htmlOf({
					rotations: [
						{
							...CONTROL,
							report: {
								...CONTROL.report,
								expectation: { kind: "match" },
								reading: "contrary",
							},
						},
					],
				}),
			),
		).toContain(NG);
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
			`|${SIX}|a|中央値|20.0 ms|最小値|10.0 ms|各回|30.0 / 10.0 / 20.0 ms|探索速度|5.00 M nodes/s|訪問ノード数|1,234|解|R' U'|照合|期待値と一致|読み方|期待どおり|解の妥当性|妥当|出力|繰り返しで変わらない|`,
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

	it.each<[SearchReport["expectation"], SearchReport["reading"], string]>([
		[
			{ kind: "mismatch", differences: ["visitedNodes"] },
			"contrary",
			"期待値と不一致（訪問ノード数）|読み方|期待に反する",
		],
		[
			{ kind: "no-expectation" },
			"undetermined",
			"期待値なし|読み方|判断しない",
		],
	])(
		"種目 B の照合の結果と読み方を、受け取ったとおりに出す: $kind",
		(expectation, reading, text) => {
			expect(
				textOf({ searches: [search({ expectation, reading })] }),
			).toContain(`|照合|${text}|解の妥当性|妥当|出力|繰り返しで変わらない|`);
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
		const outcome = {
			...searchResponse(),
			environment: { crossOriginIsolated: false, userAgent: "別のブラウザ" },
		};
		expect(
			textOf({ searches: [{ scramble: SIX, outcome }] }, "development"),
		).toContain(
			"|計測条件|繰り返しの回数|3|ビルド|development|crossOriginIsolated|false|ブラウザ|別のブラウザ|",
		);
	});
});
