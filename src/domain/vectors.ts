// テスト用の固定スクランブルと期待値、正当性のテストベクタ。
// 値の規範は ARCHITECTURE.md（4.3、4.4、4.5）と docs/experiments/README.md（3.2、4.3、4.4）にある。

import type { CubeWords, SearchResult } from "./contract.ts";
import type { FaceletString } from "./facelet.ts";
import { SOLVED_FACELETS, toFaceletString } from "./facelet.ts";
import type { MoveName, MoveSequence } from "./move.ts";
import { inverseMove, MOVE_NAMES, MOVES, moveNameOf, turnOf } from "./move.ts";

/** 完成状態に、列を iterations 回繰り返して適用した結果。 */
export type RotationVector = {
	readonly scramble: string;
	readonly moves: MoveSequence;
	readonly iterations: number;
	readonly facelets: FaceletString;
	readonly words: CubeWords;
};

/** 正当性条件の番号（ARCHITECTURE.md 4.4）。 */
export type ValidityCondition = 1 | 2 | 3 | 4 | 5;

/** 完成状態の 1 か所だけを変えて、条件を 1 つだけ破ったフェイスレット文字列。 */
export type InvalidStateVector = {
	/** 変えた内容。 */
	readonly description: string;
	/** 破る条件。center は、各面の 5 番がその面の文字であるという前提を破ることを表す。 */
	readonly violates: ValidityCondition | "center";
	/** 色の組を、どのパーツとしても読めない位置がある。 */
	readonly hasUnknownPiece: boolean;
	readonly facelets: FaceletString;
};

/** スクランブルを適用した状態を、手数上限 maxDepth で解いた結果。 */
export type SearchVector = {
	readonly scramble: string;
	readonly moves: MoveSequence;
	readonly maxDepth: number;
	readonly expected: SearchResult;
	/** 反復ごとの訪問ノード数（bound = 0, 1, …, maxDepth）。 */
	readonly visitedNodesByBound: readonly number[];
};

const toMoves = (names: readonly MoveName[]): MoveSequence =>
	Uint8Array.from(names, (name) => MOVES[name]);

const rotation = (
	names: readonly MoveName[],
	iterations: number,
	facelets: string,
	words: CubeWords,
): RotationVector => ({
	scramble: names.join(" "),
	moves: toMoves(names),
	iterations,
	facelets: toFaceletString(facelets),
	words,
});

/** 完成状態の 2 ワード。 */
export const SOLVED_WORDS: CubeWords = {
	corners: 0x0000_0039_8a41_8820n,
	edges: 0x05a9_2839_8a41_8820n,
};

/** ARCHITECTURE.md 4.3 と 4.5 のテストベクタ。 */
export const ROTATION_VECTORS: readonly RotationVector[] = [
	rotation([], 1, SOLVED_FACELETS, SOLVED_WORDS),
	rotation(["U"], 1, "UUUUUUUUUBBBRRRRRRRRRFFFFFFDDDDDDDDDFFFLLLLLLLLLBBBBBB", {
		corners: 0x0000_0039_8a41_0403n,
		edges: 0x05a9_2839_8a41_0403n,
	}),
	rotation(["R"], 1, "UUFUUFUUFRRRRRRRRRFFDFFDFFDDDBDDBDDBLLLLLLLLLUBBUBBUBB", {
		corners: 0x0000_0099_8af4_0834n,
		edges: 0x0029_2439_8ab1_8828n,
	}),
	rotation(["F"], 1, "UUUUUULLLURRURRURRFFFFFFFFFRRRDDDDDDLLDLLDLLDBBBBBBBBB", {
		corners: 0x0000_0039_9901_8aa9n,
		edges: 0x05aa_b139_b041_8b20n,
	}),
	rotation(["D"], 1, "UUUUUUUUURRRRRRFFFFFFFFFLLLDDDDDDDDDLLLLLLBBBBBBBBBRRR", {
		corners: 0x0000_0021_cc51_8820n,
		edges: 0x05a9_2821_cc51_8820n,
	}),
	rotation(["L"], 1, "BUUBUUBUURRRRRRRRRUFFUFFUFFFDDFDDFDDLLLLLLLLLBBDBBDBBD", {
		corners: 0x0000_003b_6241_d940n,
		edges: 0x0598_483a_4a41_a820n,
	}),
	rotation(["B"], 1, "RRRUUUUUURRDRRDRRDFFFFFFFFFDDDDDDLLLULLULLULLBBBBBBBBB", {
		corners: 0x0000_0074_8a4b_ac20n,
		edges: 0x0bcd_28d1_8a4d_8820n,
	}),
	rotation(
		["R", "U", "R'", "U'"],
		1,
		"UULUUFUUFRRUBRRURRFFDFFUFFFDDRDDDDDDBLLLLLLLLBRRBBBBBB",
		{ corners: 0x0000_0039_8b09_0c34n, edges: 0x05a9_2339_8a40_0828n },
	),
	rotation(
		["U", "R", "F", "D", "L", "B"],
		1,
		"BBDBUFLLFURRURBDDLUFRUFRLLBFDRFDRUBBRLFULFBDDFUURBLDDL",
		{ corners: 0x0000_00b0_9b72_4d28n, edges: 0x0dc8_30bd_4d49_ab28n },
	),
	// 全エッジが反転した状態（superflip）。
	rotation(
		[
			"U",
			"R2",
			"F",
			"B",
			"R",
			"B2",
			"R",
			"U2",
			"L",
			"B2",
			"R",
			"U'",
			"D'",
			"R2",
			"F",
			"R'",
			"L",
			"B2",
			"U2",
			"F2",
		],
		1,
		"UBULURUFURURFRBRDRFUFLFRFDFDFDLDRDBDLULBLFLDLBUBRBLBDB",
		{ corners: 0x0000_0039_8a41_8820n, edges: 0x0deb_38bd_ab49_ca30n },
	),
];

/**
 * 不正な状態のテストベクタ（ARCHITECTURE.md 4.4）。どれも形式は満たす。
 * 正当な状態のテストベクタは、ROTATION_VECTORS の 10 本である。
 */
export const INVALID_STATE_VECTORS: readonly InvalidStateVector[] = [
	{
		description: "コーナー 1 個をねじる（URF の向きを 1 にする）",
		violates: 3,
		hasUnknownPiece: false,
		facelets: toFaceletString(
			"UUUUUUUUFURRRRRRRRFFRFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB",
		),
	},
	{
		description: "エッジ 1 個を反転する（UF の向きを 1 にする）",
		violates: 4,
		hasUnknownPiece: false,
		facelets: toFaceletString(
			"UUUUUUUFURRRRRRRRRFUFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB",
		),
	},
	{
		description: "コーナー 2 個を入れ替える（URF と UFL）",
		violates: 5,
		hasUnknownPiece: false,
		facelets: toFaceletString(
			"UUUUUUUUUFRRRRRRRRRFLFFFFFFDDDDDDDDDLLFLLLLLLBBBBBBBBB",
		),
	},
	{
		description: "エッジ 2 個を入れ替える（UR と UF）",
		violates: 5,
		hasUnknownPiece: false,
		facelets: toFaceletString(
			"UUUUUUUUURFRRRRRRRFRFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB",
		),
	},
	{
		description: "同じコーナーが 2 つある（UFL の位置にも URF を置く）",
		violates: 1,
		hasUnknownPiece: false,
		facelets: toFaceletString(
			"UUUUUUUUURRRRRRRRRRFFFFFFFFDDDDDDDDDLLFLLLLLLBBBBBBBBB",
		),
	},
	{
		description: "同じエッジが 2 つある（UF の位置にも UR を置く）",
		violates: 2,
		hasUnknownPiece: false,
		facelets: toFaceletString(
			"UUUUUUUUURRRRRRRRRFRFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB",
		),
	},
	{
		description:
			"コーナーの配色の順が逆である（R1 と F3 のステッカーを貼り替える）",
		violates: 1,
		hasUnknownPiece: true,
		facelets: toFaceletString(
			"UUUUUUUUUFRRRRRRRRFFRFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB",
		),
	},
	{
		description:
			"実在しない色の組のエッジがある（F2 と D2 のステッカーを貼り替える）",
		violates: 2,
		hasUnknownPiece: true,
		facelets: toFaceletString(
			"UUUUUUUUURRRRRRRRRFDFFFFFFFDFDDDDDDDLLLLLLLLLBBBBBBBBB",
		),
	},
	{
		description:
			"センターが面の文字と違う（U5 と D5 のステッカーを貼り替える）",
		violates: "center",
		hasUnknownPiece: false,
		facelets: toFaceletString(
			"UUUUDUUUURRRRRRRRRFFFFFFFFFDDDDUDDDDLLLLLLLLLBBBBBBBBB",
		),
	},
];

const identity = (
	names: readonly MoveName[],
	iterations: number,
): RotationVector => rotation(names, iterations, SOLVED_FACELETS, SOLVED_WORDS);

/** 完成状態に戻る列と反復回数の組（docs/experiments/README.md 3.2）。 */
export const IDENTITY_VECTORS: readonly RotationVector[] = [
	// 各手と、その逆手。
	...MOVE_NAMES.map((name) =>
		identity([name, moveNameOf(inverseMove(MOVES[name]))], 1),
	),
	// 90° の手を 4 回。
	...MOVE_NAMES.filter((name) => turnOf(MOVES[name]) !== 2).map((name) =>
		identity([name], 4),
	),
	identity(["R", "U", "R'", "U'"], 6),
	identity(["R", "U"], 105),
];

const search = (
	names: readonly MoveName[],
	maxDepth: number,
	/** 解。見つからない例では null。 */
	solution: readonly MoveName[] | null,
	visitedNodes: number,
	visitedNodesByBound: readonly number[],
): SearchVector => ({
	scramble: names.join(" "),
	moves: toMoves(names),
	maxDepth,
	expected: {
		found: solution !== null,
		solution: toMoves(solution ?? []),
		visitedNodes,
	},
	visitedNodesByBound,
});

/** 種目 B の検証用の入力集合（docs/experiments/README.md 4.3）。 */
export const SEARCH_VECTORS: readonly SearchVector[] = [
	search([], 0, [], 1, [1]),
	search(["U"], 1, ["U'"], 5, [1, 4]),
	search(["R"], 1, ["R'"], 8, [1, 7]),
	search(["B'"], 1, ["B"], 18, [1, 17]),
	search(["U", "R"], 2, ["R'", "U'"], 105, [1, 19, 85]),
	search(["D", "U"], 2, ["U'", "D'"], 63, [1, 19, 43]),
	search(["F", "R", "U"], 3, ["U'", "R'", "F'"], 751, [1, 19, 262, 469]),
	search(
		["R", "U", "R'", "U'"],
		4,
		["U", "R", "U'", "R'"],
		3_823,
		[1, 19, 262, 3_502, 39],
	),
	search(
		["R", "U", "R'", "U'", "F"],
		5,
		["F'", "U", "R", "U'", "R'"],
		355_988,
		[1, 19, 262, 3_502, 46_756, 305_448],
	),
	// 解が見つからない例。
	search(["R", "U"], 1, null, 20, [1, 19]),
	search(["R", "U", "R'", "U'"], 3, null, 3_784, [1, 19, 262, 3_502]),
];

/** 種目 B の計測用の入力集合（docs/experiments/README.md 4.3）。 */
export const BENCH_SEARCH_VECTORS: readonly SearchVector[] = [
	search(
		["R", "U2", "F'", "L", "D2", "B"],
		6,
		["B'", "D2", "L'", "F", "U2", "R'"],
		8_872_416,
		[1, 19, 262, 3_502, 46_756, 624_124, 8_197_752],
	),
	search(
		["R", "U2", "F'", "L", "D2", "B", "U'"],
		7,
		["U", "B'", "D2", "L'", "F", "U2", "R'"],
		15_674_741,
		[1, 19, 262, 3_502, 46_756, 624_124, 8_331_112, 6_668_965],
	),
	search(
		["R", "U2", "F'", "L", "D2", "B", "U'", "R2"],
		8,
		["R2", "U", "B'", "D2", "L'", "F", "U2", "R'"],
		490_084_814,
		[1, 19, 262, 3_502, 46_756, 624_124, 8_331_112, 111_207_592, 369_871_446],
	),
];

/** 解が見つからない反復の訪問ノード数。添字が bound（docs/experiments/README.md 4.4）。 */
export const FAILED_BOUND_NODES: readonly number[] = [
	1, 19, 262, 3_502, 46_756, 624_124, 8_331_112, 111_207_592, 1_484_451_136,
];
