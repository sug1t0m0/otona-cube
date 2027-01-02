// 1 手ごとに上書きする領域。モジュールの評価時に確保し、操作の間で使い回す。
// 使い回すのは領域だけである。どの操作も中身を書き直してから読み、領域を操作の外に出さない。

import { SOLVED_STATE } from "./state.ts";

const createRegion = (): Uint8Array => new Uint8Array(SOLVED_STATE.length);

/** 連続回転用の 2 本。1 手ごとに、読む側と書く側を入れ替える。 */
export const ROTATION_REGIONS = [createRegion(), createRegion()] as const;

/** 評価時に用意しておく深さ。公式の計測入力で最も深い 8 手に足りる。 */
const INITIAL_MAX_DEPTH = 8;

const searchRegions: [Uint8Array, ...Uint8Array[]] = [createRegion()];

/** 探索用の領域。添字は深さで、深さ d の状態を d 番目に置く。 */
export const SEARCH_REGIONS: readonly [Uint8Array, ...Uint8Array[]] =
	searchRegions;

/** 深さ 0 から maxDepth までの領域をそろえる。足りない分だけを加え、減らすことはない。 */
export const reserveSearchRegions = (maxDepth: number): void => {
	while (searchRegions.length <= maxDepth) {
		searchRegions.push(createRegion());
	}
};

reserveSearchRegions(INITIAL_MAX_DEPTH);
