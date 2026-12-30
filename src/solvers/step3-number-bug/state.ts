// 状態の表現（ARCHITECTURE.md 4.5 のビットレイアウト）と、1 手の適用。
// 正しく動かないことを示す負の対照である。壊れた値を直す処理は入れない（docs/experiments/README.md 2.2）。

/**
 * 2 つのワード。位置 i の番号と向きは、bit 5i から始まる 5 bit のスロットに入る。
 * number とビット演算子では、bit 32 以上を扱えない。1 手でも適用すると、期待値とは異なる値になる。
 */
export type State = {
	/** コーナー 8 個。スロットの下位 3 bit が番号、上位 2 bit が向き。 */
	readonly corners: number;
	/** エッジ 12 個。スロットの下位 4 bit が番号、上位 1 bit が向き。 */
	readonly edges: number;
};

/**
 * 1 手の表。添字は、手を適用した後の位置。
 * ビットパックはしない。表まで壊れると、状態の壊れ方の原因を追えなくなるためである。
 */
export type MoveTable = {
	/** 長さ 8。移動元の位置のスロットの先頭ビット。 */
	readonly cornerFrom: readonly number[];
	/** 長さ 8。移動で加わる向き（0..2）。 */
	readonly cornerTwist: readonly number[];
	/** 長さ 12。移動元の位置のスロットの先頭ビット。 */
	readonly edgeFrom: readonly number[];
	/** 長さ 12。移動で加わる向き（0..1）。 */
	readonly edgeTwist: readonly number[];
};

/** 位置ごとの、スロットの先頭ビット。コーナーは、先頭の 8 個を使う。 */
export const SLOT_SHIFTS: readonly number[] = [
	0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55,
];

/**
 * 位置の順に並べたスロットの値を、上の位置から詰める。32 を掛けるのは、5 bit の左シフトに当たる。
 * ビット演算子を使うと結果が 32bit の整数になり、53bit の精度限界による破綻を、分けて観察できない。
 */
const pack = (slots: readonly number[]): number =>
	slots.reduceRight((word, slot) => word * 32 + slot, 0);

/** 完成状態。向きがすべて 0 なので、スロットの値は位置の番号と等しい。edges は、この時点で正確でない。 */
export const SOLVED_STATE: State = {
	corners: pack([0, 1, 2, 3, 4, 5, 6, 7]),
	edges: pack([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
};

/** state に 1 手の表を適用した、新しい状態を返す。2 つのワードは、0 から作り直す。 */
export const applyTable = (state: State, table: MoveTable): State => {
	let corners = 0;
	for (let i = 0; i < table.cornerFrom.length; i += 1) {
		const from = table.cornerFrom[i];
		if (from === undefined) {
			continue;
		}
		const twist = table.cornerTwist[i];
		if (twist === undefined) {
			continue;
		}
		const to = SLOT_SHIFTS[i];
		if (to === undefined) {
			continue;
		}
		const slot = (state.corners >> from) & 31;
		corners |= (((((slot >> 3) + twist) % 3) << 3) | (slot & 7)) << to;
	}
	let edges = 0;
	for (let i = 0; i < table.edgeFrom.length; i += 1) {
		const from = table.edgeFrom[i];
		if (from === undefined) {
			continue;
		}
		const twist = table.edgeTwist[i];
		if (twist === undefined) {
			continue;
		}
		const to = SLOT_SHIFTS[i];
		if (to === undefined) {
			continue;
		}
		const slot = (state.edges >> from) & 31;
		edges |= (((((slot >> 4) + twist) % 2) << 4) | (slot & 15)) << to;
	}
	return { corners, edges };
};
