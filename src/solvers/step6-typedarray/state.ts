// 状態の表現（docs/experiments/README.md 2.1 の「Step 6 のバイト配置」）と、1 手の適用、完成判定。

/**
 * 長さ 40。1 バイトに値を 1 つだけ置く。添字 i は位置を表す。
 * i: コーナーの番号、8 + i: コーナーの向き、16 + i: エッジの番号、28 + i: エッジの向き。
 */
export type State = Readonly<Uint8Array>;

/** 1 手の表。添字は、手を適用した後の位置。読むだけの定数なので、通常の配列のまま持つ。 */
export type MoveTable = {
	/** 長さ 8。コーナーの移動元の位置。 */
	readonly cp: readonly number[];
	/** 長さ 8。移動で加わるコーナーの向き（0..2）。 */
	readonly co: readonly number[];
	/** 長さ 12。エッジの移動元の位置。 */
	readonly ep: readonly number[];
	/** 長さ 12。移動で加わるエッジの向き（0..1）。 */
	readonly eo: readonly number[];
};

/** 完成状態。読むだけで、書き換えない。 */
export const SOLVED_STATE: State = Uint8Array.from(
	[
		[0, 1, 2, 3, 4, 5, 6, 7],
		[0, 0, 0, 0, 0, 0, 0, 0],
		[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
		[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
	].flat(),
);

/**
 * state に 1 手の表を適用した結果で、next の 40 バイトをすべて上書きする。
 * next は、state とは別の領域にする。同じ領域に書くと、まだ読んでいない移動元が消える。
 * 表の合成には使わない。通常の配列も受け取ると、読み書きのコードが 2 種類の配列に対応したものになるためである。
 */
export const applyTable = (
	state: State,
	table: MoveTable,
	next: Uint8Array,
): void => {
	for (let i = 0; i < table.cp.length; i += 1) {
		const from = table.cp[i];
		if (from === undefined) {
			continue;
		}
		const corner = state[from];
		if (corner === undefined) {
			continue;
		}
		const orientation = state[8 + from];
		if (orientation === undefined) {
			continue;
		}
		const twist = table.co[i];
		if (twist === undefined) {
			continue;
		}
		next[i] = corner;
		next[8 + i] = (orientation + twist) % 3;
	}
	for (let i = 0; i < table.ep.length; i += 1) {
		const from = table.ep[i];
		if (from === undefined) {
			continue;
		}
		const edge = state[16 + from];
		if (edge === undefined) {
			continue;
		}
		const orientation = state[28 + from];
		if (orientation === undefined) {
			continue;
		}
		const flip = table.eo[i];
		if (flip === undefined) {
			continue;
		}
		next[16 + i] = edge;
		next[28 + i] = (orientation + flip) % 2;
	}
};

/** 先頭から比べ、最初の不一致で終える。並びは、コーナーの番号、向き、エッジの番号、向きの順である。 */
export const isSolved = (state: State): boolean => {
	for (let i = 0; i < state.length; i += 1) {
		if (state[i] !== SOLVED_STATE[i]) {
			return false;
		}
	}
	return true;
};
