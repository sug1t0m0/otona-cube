import { describe, expect, it } from "vitest";
import { SOLVED_FACELETS } from "./facelet.ts";
import { FACE_NAMES, invertMoves, MOVES } from "./move.ts";
import { parseScramble } from "./scramble.ts";
import {
	BENCH_SEARCH_VECTORS,
	FAILED_BOUND_NODES,
	IDENTITY_VECTORS,
	INVALID_STATE_VECTORS,
	ROTATION_VECTORS,
	SEARCH_VECTORS,
	SOLVED_WORDS,
} from "./vectors.ts";

// 値そのものの正しさは、各 step と cube-input/ のテストが、実装の出力と照合して確かめる。
// ここでは、状態遷移を使わずに分かる範囲で、転記の誤りを検出する。

const sum = (values: readonly number[]): number =>
	values.reduce((total, value) => total + value, 0);

describe("表記と Move ID 列", () => {
	const vectors = [
		...ROTATION_VECTORS,
		...IDENTITY_VECTORS,
		...SEARCH_VECTORS,
		...BENCH_SEARCH_VECTORS,
	];

	it.each(vectors)("$scramble をパースすると moves になる", (vector) => {
		expect(parseScramble(vector.scramble)).toEqual({
			ok: true,
			moves: vector.moves,
		});
	});
});

describe("連続回転のベクタ", () => {
	const vectors = [...ROTATION_VECTORS, ...IDENTITY_VECTORS];

	it.each(vectors)(
		"$scramble × $iterations のフェイスレット文字列は、6 色が 9 枚ずつで、センターが動かない",
		({ facelets }) => {
			expect(facelets).toMatch(/^[URFDLB]{54}$/);
			expect(FACE_NAMES.map((name) => facelets.split(name).length - 1)).toEqual(
				[9, 9, 9, 9, 9, 9],
			);
			expect(FACE_NAMES.map((_, face) => facelets[9 * face + 4])).toEqual(
				FACE_NAMES,
			);
		},
	);

	it.each(vectors)(
		"$scramble × $iterations の 2 ワードは、未使用ビット（40 以上、60 以上）が 0",
		({ words }) => {
			expect(BigInt.asUintN(40, words.corners)).toBe(words.corners);
			expect(BigInt.asUintN(60, words.edges)).toBe(words.edges);
		},
	);
});

describe("ROTATION_VECTORS", () => {
	it("ARCHITECTURE.md 4.5 の Move ID 列と同じ順に 10 行ある", () => {
		expect(ROTATION_VECTORS.map(({ moves }) => [...moves])).toEqual([
			[],
			[0],
			[3],
			[6],
			[9],
			[12],
			[15],
			[3, 0, 5, 2],
			[0, 3, 6, 9, 12, 15],
			[0, 4, 6, 15, 3, 16, 3, 1, 12, 16, 3, 2, 11, 4, 6, 5, 12, 16, 1, 7],
		]);
	});

	it("どれも列を 1 回だけ適用する", () => {
		expect(ROTATION_VECTORS.every(({ iterations }) => iterations === 1)).toBe(
			true,
		);
	});

	it("空の列は完成状態のまま", () => {
		expect(ROTATION_VECTORS[0]).toMatchObject({
			facelets: SOLVED_FACELETS,
			words: SOLVED_WORDS,
		});
	});

	it("出力は 10 行とも異なる", () => {
		expect(new Set(ROTATION_VECTORS.map(({ facelets }) => facelets)).size).toBe(
			10,
		);
		expect(new Set(ROTATION_VECTORS.map(({ words }) => words.edges)).size).toBe(
			10,
		);
	});

	it("superflip のコーナーは完成状態と同じ", () => {
		expect(ROTATION_VECTORS.at(-1)?.words.corners).toBe(SOLVED_WORDS.corners);
	});
});

describe("INVALID_STATE_VECTORS", () => {
	/** 完成状態と色が違うフェイスレットの名前と、その色。 */
	const changesOf = (facelets: string): Readonly<Record<string, string>> =>
		Object.fromEntries(
			[...SOLVED_FACELETS].flatMap((face, position) => {
				const color = facelets.charAt(position);
				return color === face ? [] : [[`${face}${(position % 9) + 1}`, color]];
			}),
		);

	// 変わる色は、内容の欄から、ARCHITECTURE.md 4.4 の「フェイスレット文字列への変換」に従って求めた。
	it("ARCHITECTURE.md 4.4 の表と同じ順に 9 行あり、内容に当たるステッカーだけが完成状態と違う", () => {
		expect(
			INVALID_STATE_VECTORS.map(
				({ description, violates, hasUnknownPiece, facelets }) => ({
					description,
					violates,
					hasUnknownPiece,
					changes: changesOf(facelets),
				}),
			),
		).toEqual([
			{
				description: "コーナー 1 個をねじる（URF の向きを 1 にする）",
				violates: 3,
				hasUnknownPiece: false,
				changes: { U9: "F", R1: "U", F3: "R" },
			},
			{
				description: "エッジ 1 個を反転する（UF の向きを 1 にする）",
				violates: 4,
				hasUnknownPiece: false,
				changes: { U8: "F", F2: "U" },
			},
			{
				description: "コーナー 2 個を入れ替える（URF と UFL）",
				violates: 5,
				hasUnknownPiece: false,
				changes: { R1: "F", F3: "L", F1: "R", L3: "F" },
			},
			{
				description: "エッジ 2 個を入れ替える（UR と UF）",
				violates: 5,
				hasUnknownPiece: false,
				changes: { R2: "F", F2: "R" },
			},
			{
				description: "同じコーナーが 2 つある（UFL の位置にも URF を置く）",
				violates: 1,
				hasUnknownPiece: false,
				changes: { F1: "R", L3: "F" },
			},
			{
				description: "同じエッジが 2 つある（UF の位置にも UR を置く）",
				violates: 2,
				hasUnknownPiece: false,
				changes: { F2: "R" },
			},
			{
				description:
					"コーナーの配色の順が逆である（R1 と F3 のステッカーを貼り替える）",
				violates: 1,
				hasUnknownPiece: true,
				changes: { R1: "F", F3: "R" },
			},
			{
				description:
					"実在しない色の組のエッジがある（F2 と D2 のステッカーを貼り替える）",
				violates: 2,
				hasUnknownPiece: true,
				changes: { F2: "D", D2: "F" },
			},
			{
				description:
					"センターが面の文字と違う（U5 と D5 のステッカーを貼り替える）",
				violates: "center",
				hasUnknownPiece: false,
				changes: { U5: "D", D5: "U" },
			},
		]);
	});
});

describe("IDENTITY_VECTORS", () => {
	it("期待値はすべて完成状態", () => {
		expect(
			IDENTITY_VECTORS.every(
				({ facelets, words }) =>
					facelets === SOLVED_FACELETS && words === SOLVED_WORDS,
			),
		).toBe(true);
	});

	it("32 本の列と反復回数が、重複なくそろっている", () => {
		expect(IDENTITY_VECTORS).toHaveLength(32);
		expect(
			new Set(
				IDENTITY_VECTORS.map(
					({ scramble, iterations }) => `${scramble} × ${iterations}`,
				),
			).size,
		).toBe(32);
	});

	it("先頭の 18 本は、各手とその逆手", () => {
		const pairs = IDENTITY_VECTORS.slice(0, 18);
		expect(pairs.map(({ moves }) => moves[0])).toEqual(Object.values(MOVES));
		expect(
			pairs.every(
				({ moves, iterations }) => moves.length === 2 && iterations === 1,
			),
		).toBe(true);
		expect(pairs.map(({ moves }) => invertMoves(moves))).toEqual(
			pairs.map(({ moves }) => moves),
		);
	});

	it("次の 12 本は 90° の手を 4 回、最後の 2 本は複数の手の繰り返し", () => {
		expect(
			IDENTITY_VECTORS.slice(18).map(({ scramble, iterations }) => [
				scramble,
				iterations,
			]),
		).toEqual([
			["U", 4],
			["U'", 4],
			["R", 4],
			["R'", 4],
			["F", 4],
			["F'", 4],
			["D", 4],
			["D'", 4],
			["L", 4],
			["L'", 4],
			["B", 4],
			["B'", 4],
			["R U R' U'", 6],
			["R U", 105],
		]);
	});
});

describe("種目 B のベクタ", () => {
	const vectors = [...SEARCH_VECTORS, ...BENCH_SEARCH_VECTORS];
	const solved = vectors.filter(({ expected }) => expected.found);
	const unsolved = vectors.filter(({ expected }) => !expected.found);

	it("検証用は、解が見つかる 9 行と見つからない 2 行", () => {
		expect(SEARCH_VECTORS.map(({ expected }) => expected.found)).toEqual([
			...Array.from({ length: 9 }, () => true),
			false,
			false,
		]);
	});

	it("計測用は 6 手、7 手、8 手の 3 行", () => {
		expect(BENCH_SEARCH_VECTORS.map(({ moves }) => moves.length)).toEqual([
			6, 7, 8,
		]);
	});

	it("入力（スクランブルと maxDepth）は重複しない", () => {
		expect(
			new Set(
				vectors.map(({ scramble, maxDepth }) => `${scramble}/${maxDepth}`),
			).size,
		).toBe(14);
	});

	it.each(vectors)(
		"$scramble（上限 $maxDepth 手）の visitedNodes は、反復ごとの内訳の和",
		({ maxDepth, expected, visitedNodesByBound }) => {
			expect(visitedNodesByBound).toHaveLength(maxDepth + 1);
			expect(sum(visitedNodesByBound)).toBe(expected.visitedNodes);
		},
	);

	// この集合では、辞書順で最小の最短解が、どれもスクランブルの逆手順になる。
	it.each(solved)(
		"$scramble の解はスクランブルの逆手順で、手数は maxDepth",
		({ moves, maxDepth, expected }) => {
			expect(expected.solution).toEqual(invertMoves(moves));
			expect(expected.solution).toHaveLength(maxDepth);
		},
	);

	it.each(solved)(
		"$scramble の内訳は、最後の反復だけが途中で終わる",
		({ maxDepth, visitedNodesByBound }) => {
			expect(visitedNodesByBound.slice(0, -1)).toEqual(
				FAILED_BOUND_NODES.slice(0, maxDepth),
			);
			// 表にない bound は NaN と比べることになり、必ず失敗する。
			expect(visitedNodesByBound[maxDepth]).toBeLessThanOrEqual(
				FAILED_BOUND_NODES[maxDepth] ?? Number.NaN,
			);
		},
	);

	it.each(unsolved)(
		"$scramble（上限 $maxDepth 手）は、上限が足りず全反復を調べ尽くす",
		({ moves, maxDepth, expected, visitedNodesByBound }) => {
			expect(maxDepth).toBeLessThan(moves.length);
			expect(expected.solution).toHaveLength(0);
			expect(visitedNodesByBound).toEqual(
				FAILED_BOUND_NODES.slice(0, maxDepth + 1),
			);
		},
	);
});

describe("FAILED_BOUND_NODES", () => {
	it("bound = 0..8 の 9 個で、累積は 1,604,664,504", () => {
		expect(FAILED_BOUND_NODES).toHaveLength(9);
		expect(sum(FAILED_BOUND_NODES)).toBe(1_604_664_504);
	});
});
