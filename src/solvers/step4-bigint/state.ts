// 状態の表現（ARCHITECTURE.md 4.5 のビットレイアウト）と、1 手の適用、完成判定。
// ワードと一緒に計算する値は、すべて bigint で持つ。ホットループの中では、number との間で変換しない。

/**
 * 2 つのワード。位置 i の番号と向きは、bit 5i から始まる 5 bit のスロットに入る。
 * 値は常に正準である。各スロットに 0..31 の値を重ならないように書くだけなので、64bit に切り詰める処理は要らない。
 */
export type State = {
	/** コーナー 8 個。スロットの下位 3 bit が番号、上位 2 bit が向き。 */
	readonly corners: bigint;
	/** エッジ 12 個。スロットの下位 4 bit が番号、上位 1 bit が向き。 */
	readonly edges: bigint;
};

/** 1 手の表。添字は、手を適用した後の位置。ビットパックはせず、配列のまま持つ。 */
export type MoveTable = {
	/** 長さ 8。移動元の位置のスロットの先頭ビット。 */
	readonly cornerFrom: readonly bigint[];
	/** 長さ 8。移動で加わる向き（0..2）。 */
	readonly cornerTwist: readonly bigint[];
	/** 長さ 12。移動元の位置のスロットの先頭ビット。 */
	readonly edgeFrom: readonly bigint[];
	/** 長さ 12。移動で加わる向き（0..1）。 */
	readonly edgeTwist: readonly bigint[];
};

/** 位置ごとの、スロットの先頭ビット。コーナーは、先頭の 8 個を使う。 */
export const SLOT_SHIFTS: readonly bigint[] = [
	0n,
	5n,
	10n,
	15n,
	20n,
	25n,
	30n,
	35n,
	40n,
	45n,
	50n,
	55n,
];

/** 位置の順に並べたスロットの値を、上の位置から詰める。32 を掛けるのは、5 bit の左シフトに当たる。 */
export const pack = (slots: readonly bigint[]): bigint =>
	slots.reduceRight((word, slot) => word * 32n + slot, 0n);

/** 完成状態。向きがすべて 0 なので、スロットの値は位置の番号と等しい。 */
export const SOLVED_STATE: State = {
	corners: pack([0n, 1n, 2n, 3n, 4n, 5n, 6n, 7n]),
	edges: pack([0n, 1n, 2n, 3n, 4n, 5n, 6n, 7n, 8n, 9n, 10n, 11n]),
};

/** state に 1 手の表を適用した、新しい状態を返す。2 つのワードは、0 から作り直す。 */
export const applyTable = (state: State, table: MoveTable): State => {
	let corners = 0n;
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
		const slot = (state.corners >> from) & 31n;
		corners |= (((((slot >> 3n) + twist) % 3n) << 3n) | (slot & 7n)) << to;
	}
	let edges = 0n;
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
		const slot = (state.edges >> from) & 31n;
		edges |= (((((slot >> 4n) + twist) % 2n) << 4n) | (slot & 15n)) << to;
	}
	return { corners, edges };
};

/** corners、edges の順に比べ、最初の不一致で終える。正準なので、ワードが等しければ状態も等しい。 */
export const isSolved = (state: State): boolean =>
	state.corners === SOLVED_STATE.corners && state.edges === SOLVED_STATE.edges;
