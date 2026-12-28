// 種目 A の入力の生成と、終状態の期待値（docs/experiments/README.md 4.2）。

import { toFaceletString } from "../domain/facelet.ts";
import type { MoveSequence } from "../domain/move.ts";
import { MOVE_COUNT } from "../domain/move.ts";
import type { RotationVector } from "../domain/vectors.ts";

/** 連続回転の期待値。domain の RotationVector も、この形を満たす。 */
export type RotationExpectation = Pick<RotationVector, "facelets" | "words">;

/** 生成した列と、その期待値。 */
export type RotationInput = {
	readonly seed: number;
	readonly moves: MoveSequence;
	readonly iterations: number;
	/** 文書に期待値のない入力（検証用の列）では null。 */
	readonly expected: RotationExpectation | null;
};

/** 種目 A の計測入力。 */
export const ROTATION_BENCH = {
	seed: 0x4355_4245,
	length: 100_000,
	iterations: 100,
} as const;

/** 検証用の列の本数。k 本目は、シードが ROTATION_BENCH.seed + 1 + k、長さが k。 */
export const VERIFICATION_COUNT = 256;

/** シード seed で初期化した Mulberry32 の index 番目の出力（32bit の符号なし整数）。 */
export const randomAt = (seed: number, index: number): number => {
	const a = (seed + Math.imul(index + 1, 0x6d2b_79f5)) >>> 0;
	const t = Math.imul(a ^ (a >>> 15), a | 1) >>> 0;
	const u = (t ^ ((t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0)) >>> 0;
	return (u ^ (u >>> 14)) >>> 0;
};

export const generateMoves = (seed: number, length: number): Uint8Array =>
	Uint8Array.from({ length }, (_, index) => randomAt(seed, index) % MOVE_COUNT);

/** 計測入力の列を繰り返して適用した終状態。 */
export const ROTATION_EXPECTED = {
	/** 反復回数 1。列 1 本ぶん。 */
	once: {
		facelets: toFaceletString(
			"RDURUFBFULRLBRUFUFRDBRFLDRLBBDFDBRLRBDUDLUFLLFBDFBLUUD",
		),
		words: { corners: 0x0000_0083_2c50_de62n, edges: 0x08da_1a92_5733_d2a8n },
	},
	/** 反復回数 100。種目 A の計測の期待値。 */
	bench: {
		facelets: toFaceletString(
			"RBRLUULFULRBRRUFDFUDBFFFDRLBBDDDRRBRBUFLLLFLLUUDFBBUDD",
		),
		words: { corners: 0x0000_0083_2c55_dd22n, edges: 0x08a9_28b9_9749_caa0n },
	},
} satisfies Readonly<Record<string, RotationExpectation>>;

/** 種目 A の計測入力を生成する。once と bench は同じ列を共有する。 */
export const rotationBenchInputs = (): {
	readonly once: RotationInput;
	readonly bench: RotationInput;
} => {
	const { seed, length, iterations } = ROTATION_BENCH;
	const moves = generateMoves(seed, length);
	return {
		once: { seed, moves, iterations: 1, expected: ROTATION_EXPECTED.once },
		bench: { seed, moves, iterations, expected: ROTATION_EXPECTED.bench },
	};
};

/** 検証用の列（256 本）を生成する。期待値はなく、実装どうしの比較に使う。 */
export const verificationInputs = (): readonly RotationInput[] =>
	Array.from({ length: VERIFICATION_COUNT }, (_, k) => {
		const seed = ROTATION_BENCH.seed + 1 + k;
		return {
			seed,
			moves: generateMoves(seed, k),
			iterations: 1,
			expected: null,
		};
	});
