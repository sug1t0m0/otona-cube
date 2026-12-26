import { describe, expect, it } from "vitest";
import { SOLVED_FACELETS } from "../domain/facelet.ts";
import {
	generateMoves,
	ROTATION_BENCH,
	ROTATION_EXPECTED,
	randomAt,
	rotationBenchInputs,
	VERIFICATION_COUNT,
	verificationInputs,
} from "./input.ts";

const { seed, length } = ROTATION_BENCH;
const moves = generateMoves(seed, length);

const uint32 = (value: bigint): bigint => BigInt.asUintN(32, value);

/** 生成の手順（docs/experiments/README.md 4.2）を、Math.imul を使わず BigInt で書き下したもの。 */
const steps = (seed: number, index: number) => {
	const a = uint32(BigInt(seed) + BigInt(index + 1) * 0x6d2b_79f5n);
	const t = uint32((a ^ (a >> 15n)) * (a | 1n));
	const u = t ^ uint32(t + uint32((t ^ (t >> 7n)) * (t | 61n)));
	const z = u ^ (u >> 14n);
	return { a, t, u, z };
};

const fnv1a64 = (bytes: Uint8Array): bigint =>
	bytes.reduce(
		(hash, byte) =>
			BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x0000_0100_0000_01b3n),
		0xcbf2_9ce4_8422_2325n,
	);

describe("ROTATION_BENCH", () => {
	it("シードは ASCII の CUBE、長さは 100,000、反復は 100 回", () => {
		expect(ROTATION_BENCH).toEqual({
			seed: 0x4355_4245,
			length: 100_000,
			iterations: 100,
		});
		const ascii = [..."CUBE"].map((char) =>
			char.charCodeAt(0).toString(16).padStart(2, "0"),
		);
		expect(seed.toString(16)).toBe(ascii.join(""));
	});
});

describe("randomAt", () => {
	it("i = 0 の a、t、u、z が文書の値になる", () => {
		expect(steps(seed, 0)).toEqual({
			a: 0xb080_bc3an,
			t: 0x39e5_5099n,
			u: 0x03bb_fb68n,
			z: 0x03bb_f587n,
		});
		expect(randomAt(seed, 0)).toBe(0x03bb_f587);
	});

	it("z の先頭 4 個が文書の値になる", () => {
		expect([0, 1, 2, 3].map((index) => randomAt(seed, index))).toEqual([
			0x03bb_f587, 0x3454_136f, 0xb348_e755, 0x9993_b9c6,
		]);
	});

	it.each([
		["計測入力のシード", seed],
		["0", 0],
		["32bit の最大値", 0xffff_ffff],
	])("シードが %s のとき、BigInt で求めた値と一致する", (_, value) => {
		// 10,000,000 番目では (i + 1) × 0x6D2B79F5 が 2^53 を超え、number の乗算では誤差が出る。
		const indices = [
			...Array.from({ length: 1000 }, (_, i) => i),
			99_999,
			9_999_999,
		];
		expect(indices.map((index) => randomAt(value, index))).toEqual(
			indices.map((index) => Number(steps(value, index).z)),
		);
	});
});

describe("計測入力の列", () => {
	it("長さは 100,000 で、各要素は 0..17", () => {
		expect(moves).toHaveLength(100_000);
		expect(new Set(moves)).toEqual(
			new Set(Array.from({ length: 18 }, (_, id) => id)),
		);
	});

	it("先頭 20 個と末尾 5 個が文書の値になる", () => {
		expect([...moves.slice(0, 20)]).toEqual([
			15, 17, 9, 14, 8, 3, 2, 8, 5, 8, 3, 14, 2, 14, 13, 8, 7, 6, 12, 12,
		]);
		expect([...moves.slice(-5)]).toEqual([7, 8, 12, 2, 17]);
	});

	it("総和は 849,409", () => {
		expect(moves.reduce((total, move) => total + move, 0)).toBe(849_409);
	});

	it("FNV-1a（64bit）は 0x3AFF_CD95_F6C4_9E94", () => {
		expect(fnv1a64(moves)).toBe(0x3aff_cd95_f6c4_9e94n);
	});
});

describe("rotationBenchInputs", () => {
	const { once, bench } = rotationBenchInputs();

	it("反復 1 回と 100 回が、同じ列と、それぞれの期待値を持つ", () => {
		expect(once).toEqual({
			seed,
			moves,
			iterations: 1,
			expected: ROTATION_EXPECTED.once,
		});
		expect(bench).toEqual({
			seed,
			moves,
			iterations: 100,
			expected: ROTATION_EXPECTED.bench,
		});
	});
});

describe("ROTATION_EXPECTED", () => {
	it("文書の「終状態の期待値」の表と同じ値を持つ", () => {
		expect(ROTATION_EXPECTED).toEqual({
			once: {
				facelets: "RDURUFBFULRLBRUFUFRDBRFLDRLBBDFDBRLRBDUDLUFLLFBDFBLUUD",
				words: {
					corners: 0x0000_0083_2c50_de62n,
					edges: 0x08da_1a92_5733_d2a8n,
				},
			},
			bench: {
				facelets: "RBRLUULFULRBRRUFDFUDBFFFDRLBBDDDRRBRBUFLLLFLLUUDFBBUDD",
				words: {
					corners: 0x0000_0083_2c55_dd22n,
					edges: 0x08a9_28b9_9749_caa0n,
				},
			},
		});
	});

	// 完成状態に戻る入力では、何もしない実装が照合を通ってしまう。
	it("どちらも完成状態ではない", () => {
		expect(ROTATION_EXPECTED.once.facelets).not.toBe(SOLVED_FACELETS);
		expect(ROTATION_EXPECTED.bench.facelets).not.toBe(SOLVED_FACELETS);
	});
});

describe("verificationInputs", () => {
	const inputs = verificationInputs();

	it("256 本で、k 本目はシードが seed + 1 + k、長さが k", () => {
		expect(VERIFICATION_COUNT).toBe(256);
		expect(inputs.map((input) => [input.seed, input.moves.length])).toEqual(
			Array.from({ length: 256 }, (_, k) => [0x4355_4245 + 1 + k, k]),
		);
	});

	it("反復は 1 回で、期待値はない", () => {
		expect(
			inputs.every(
				({ iterations, expected }) => iterations === 1 && expected === null,
			),
		).toBe(true);
	});

	it("k = 8 の列が文書の値になる", () => {
		expect(inputs[8]).toEqual({
			seed: 0x4355_424e,
			moves: Uint8Array.of(0, 7, 16, 14, 2, 4, 13, 1),
			iterations: 1,
			expected: null,
		});
	});
});
