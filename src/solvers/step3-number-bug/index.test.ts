// 負の対照のテスト。一致しないことと、壊れ方が事前仮説のとおりであることを確かめる。
// 一致するようになったら失敗する。壊れた値を直して通してはならない（docs/experiments/README.md 2.2）。

import { beforeAll, describe, expect, it } from "vitest";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import { IDENTITY_VECTORS, ROTATION_VECTORS } from "../../domain/vectors.ts";
import { step3NumberBug } from "./index.ts";

const { applyMoves, applyMovesToWords } = step3NumberBug;

/** 拡張操作の出力を、64bit のビット列として読む。負の値は 2 の補数になる。number のままでは比べない。 */
const wordBits = (moves: Uint8Array, iterations: number) => {
	const words = applyMovesToWords?.(moves, iterations);
	if (words === undefined) {
		throw new Error("拡張操作がありません");
	}
	return {
		corners: BigInt.asUintN(64, BigInt(words.corners)),
		edges: BigInt.asUintN(64, BigInt(words.edges)),
	};
};

/**
 * 規範のテストベクタの列での、壊れた出力。事前仮説（docs/experiments/step3-number-bug/README.md 1 章）の予測である。
 * 壊れる 3 つの理由だけを規則にして、桁の制限がない整数で計算した。実装の出力を写した値ではない。
 */
const BROKEN_OUTPUTS = [
	{
		scramble: "",
		corners: 0x0000_0039_8a41_8820n,
		edges: 0x05a9_2839_8a41_8800n,
		facelets: "UUUUUUUUURRRRRDRRFFRF?FFFFFDDD?DD?UDLLLUL???LBBBRBRRR?",
		unknowns: 7,
	},
	{
		scramble: "U",
		corners: 0xffff_ffff_8a41_0423n,
		edges: 0xffff_ffff_8a41_8803n,
		facelets: "UUUUUUUUUBBBRRDRRFFRR?FFFFFDDD?DD?UDFLLUL???LLBLRBRRR?",
		unknowns: 7,
	},
	{
		scramble: "R",
		corners: 0xffff_ffff_8ac4_08bcn,
		edges: 0xffff_ffff_8b41_8c08n,
		facelets: "UUFUUFDU??RR?RDFDBLR??F?FFDDDR?DR?URLBFUL???LUBBLBRDF?",
		unknowns: 12,
	},
	{
		scramble: "F",
		corners: 0xffff_ffff_9901_8aa9n,
		edges: 0xffff_ffff_ba43_bb80n,
		facelets: "UDU?UUL?LURRBRDURFF?F?FRF?FR?R?DD?RLL?DUL???DBBBRBRDU?",
		unknowns: 13,
	},
	{
		scramble: "D",
		corners: 0x0000_0000_0c51_8820n,
		edges: 0x0000_0000_3e51_8820n,
		facelets: "UUUUUUUUURRRRR?FFFFFF?FFL?LD?DUDDUDDLLLDL?FRBBBB?BRRRR",
		unknowns: 6,
	},
	{
		scramble: "L",
		corners: 0x0000_0000_6241_d960n,
		edges: 0x0000_0000_0a79_c800n,
		facelets: "BBULUURUURRRRRDRBDURF?FFUFFFDDUDDUURLUB?L?LRLBUDRB?FRF",
		unknowns: 4,
	},
	{
		scramble: "B",
		corners: 0xffff_ffff_8a4a_2c70n,
		edges: 0xffff_ffff_8a4f_8800n,
		facelets: "R?FUUUUURFRDRRDRRDBRU?FFFFFDDD?DD?ULULRUL???LR?BRBBBR?",
		unknowns: 9,
	},
	{
		scramble: "R U R' U'",
		corners: 0xffff_ffff_8a89_1cb5n,
		edges: 0xffff_ffff_8adf_8f78n,
		facelets: "D?LUURDRLFFU?RDR?LLBD?F?FFUDDF?D???BRBFDL???LB?BFBBD??",
		unknowns: 15,
	},
	{
		scramble: "U R F D L B",
		corners: 0xffff_ffff_df4a_4d75n,
		edges: 0x0000_0000_7fff_ffe8n,
		facelets: "B?F?UFR?LFRD?R?D?DU?D?F?R?RB?FUD???LR?B?L??FDR?U?B?B??",
		unknowns: 23,
	},
	{
		scramble: "U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2",
		corners: 0xffff_ffff_de13_b9bfn,
		edges: 0xffff_ffff_ffff_ffffn,
		facelets: "L?D?U?F????B?R?L?BD???F?R?FB?U?D???RD?L?L???DR?B?B?D??",
		unknowns: 30,
	},
];

const countUnknowns = (facelets: string): number =>
	facelets.split("?").length - 1;

beforeAll(() => step3NumberBug.prepare());

it("ディレクトリ名と同じ ID の負の対照で、拡張操作を持ち、IDDFS は持たない", () => {
	expect(step3NumberBug.id).toBe("step3-number-bug");
	expect(step3NumberBug.role).toBe("negative-control");
	expect(applyMovesToWords).toBeDefined();
	expect(step3NumberBug).not.toHaveProperty("solveIddfs");
});

describe("期待値と一致しない", () => {
	it.each([...ROTATION_VECTORS, ...IDENTITY_VECTORS])(
		"「$scramble」× $iterations は、文字列も edges も期待値と異なる",
		({ moves, iterations, facelets, words }) => {
			expect(applyMoves(moves, iterations)).not.toBe(facelets);
			expect(wordBits(moves, iterations).edges).not.toBe(words.edges);
		},
	);

	it("corners が一致するのは、手を 1 つも適用しないときだけである", () => {
		const matched = [...ROTATION_VECTORS, ...IDENTITY_VECTORS].filter(
			({ moves, iterations, words }) =>
				wordBits(moves, iterations).corners === words.corners,
		);
		expect(matched.map(({ scramble }) => scramble)).toEqual([""]);
	});
});

describe("壊れ方が事前仮説と一致する", () => {
	it("規範のテストベクタの 10 件すべてで、予測した値になる", () => {
		expect(
			ROTATION_VECTORS.map(({ scramble, moves, iterations }) => {
				const facelets = applyMoves(moves, iterations);
				return {
					scramble,
					...wordBits(moves, iterations),
					facelets,
					unknowns: countUnknowns(facelets),
				};
			}),
		).toEqual(BROKEN_OUTPUTS);
	});

	it("2 つのワードは、内部の number のまま出る。負の値も、丸められた値も直さない", () => {
		expect(applyMovesToWords?.(Uint8Array.of(0), 1)).toEqual({
			corners: -1_975_450_589,
			edges: -1_975_416_829,
		});
		const solved = applyMovesToWords?.(new Uint8Array(0), 1);
		expect(solved?.corners).toBe(247_132_686_368);
		// 2^53 を超えるので、10 進表記は末尾が丸められる。正確な値は 407901468851537920。
		expect(String(solved?.edges)).toBe("407901468851537900");
	});
});

describe("契約の規則", () => {
	it("どの入力でも例外を投げず、面の文字か ? を 54 文字並べる", () => {
		const outputs = [...ROTATION_VECTORS, ...IDENTITY_VECTORS].map(
			({ moves, iterations }) => applyMoves(moves, iterations),
		);
		expect(outputs.filter((text) => !/^[URFDLB?]{54}$/.test(text))).toEqual([]);
	});

	it("反復は、列をその回数だけつないだものと等しい", () => {
		const moves = Uint8Array.of(0, 4, 8);
		const joined = Uint8Array.of(...moves, ...moves, ...moves);
		expect(applyMoves(moves, 3)).toBe(applyMoves(joined, 1));
		expect(applyMovesToWords?.(moves, 3)).toEqual(
			applyMovesToWords?.(joined, 1),
		);
	});

	it("入力列を書き換えず、保持もしない", () => {
		const moves = Uint8Array.of(3, 0);
		const facelets = applyMoves(moves, 2);
		const words = applyMovesToWords?.(moves, 2);
		expect(moves).toEqual(Uint8Array.of(3, 0));
		moves.fill(17);
		expect(applyMoves(Uint8Array.of(3, 0), 2)).toBe(facelets);
		expect(applyMovesToWords?.(Uint8Array.of(3, 0), 2)).toEqual(words);
	});

	it("2 ワードは、手がない列でも、呼び出しごとに新しい値である", () => {
		const first = applyMovesToWords?.(new Uint8Array(0), 1);
		const second = applyMovesToWords?.(new Uint8Array(0), 1);
		expect(second).toEqual(first);
		expect(second).not.toBe(first);
	});

	it("呼び出しの間で状態を持ち越さず、準備は何度呼んでもよい", async () => {
		const before = applyMoves(new Uint8Array(0), 1);
		applyMoves(Uint8Array.of(0, 3, 6), 5);
		await step3NumberBug.prepare();
		await step3NumberBug.prepare();
		expect(applyMoves(new Uint8Array(0), 1)).toBe(before);
		expect(before).not.toBe(SOLVED_FACELETS);
	});
});
