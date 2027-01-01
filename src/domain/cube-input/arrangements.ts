// すべての位置にパーツを 1 個ずつ置く方法を、入力済みの色の範囲で調べる。
// コーナーとエッジは別々に調べられる。両者を結ぶ条件は、置換の偶奇の一致だけである（ARCHITECTURE.md 4.4）。

import type { PieceGroup, Placement } from "./pieces.ts";
import { EDGES } from "./pieces.ts";

/** 位置ごとの、置き方の候補。添字が位置の番号。 */
export type Candidates = readonly (readonly Placement[])[];

/** すべての位置に置いた結果のうち、正当性条件に関わる値。 */
export type Outcome = {
	/** 向きの総和を、向きの数で割った余り。 */
	readonly orientation: number;
	/** 置換の偶奇。偶置換は 0、奇置換は 1。 */
	readonly parity: number;
};

/** 位置の番号順に、途中まで置いた状態。この 3 つが同じなら、残りの置き方も結果も同じになる。 */
type Progress = Outcome & {
	/** 使ったパーツの集合。パーツ 1 個を 1 bit で表す。 */
	readonly used: number;
};

const START: Progress = { used: 0, orientation: 0, parity: 0 };

/** 状態ごとに異なる番号。orientation は 0..2、parity は 0..1 なので、下の 3 bit に収まる。 */
const keyOf = ({ used, orientation, parity }: Progress): number =>
	(used << 3) | (orientation << 1) | parity;

const pieceBit = (piece: number): number => 1 << piece;

/** 集合に含まれるパーツの個数。 */
const sizeOf = (pieces: number): number =>
	pieces === 0 ? 0 : 1 + sizeOf(pieces & (pieces - 1));

/** パーツの集合のすべてを、個数の少ない順に並べる。個数の多いエッジ（12 個）に合わせて作る。 */
const PIECE_SETS: readonly number[] = [
	...Array(pieceBit(EDGES.places.length)).keys(),
].toSorted((a, b) => sizeOf(a) - sizeOf(b));

const place = (
	{ used, orientation, parity }: Progress,
	placement: Placement,
	orientationCount: number,
): Progress => ({
	used: used | pieceBit(placement.piece),
	orientation: (orientation + placement.orientation) % orientationCount,
	// 前の位置に置いた、番号の大きいパーツの個数だけ、転倒数が増える。
	parity: (parity + sizeOf(used >>> (placement.piece + 1))) % 2,
});

/** 次の位置に置けるすべての状態。同じ状態は 1 つにまとめる。 */
const advance = (
	group: PieceGroup,
	states: readonly Progress[],
	placements: readonly Placement[],
): readonly Progress[] => {
	const next = states.flatMap((state) =>
		placements
			.filter(({ piece }) => (state.used & pieceBit(piece)) === 0)
			.map((placement) => place(state, placement, group.orientationCount)),
	);
	return [...new Map(next.map((state) => [keyOf(state), state])).values()];
};

const allOutcomes = (group: PieceGroup): readonly Outcome[] =>
	Array.from({ length: group.orientationCount }, (_, orientation) => [
		{ orientation, parity: 0 },
		{ orientation, parity: 1 },
	]).flat();

/**
 * すべての位置に異なるパーツを置いたときに、作れる結果のすべて。
 * 置く方法が 1 つもなければ空になる。
 */
export const outcomesOf = (
	group: PieceGroup,
	candidates: Candidates,
): readonly Outcome[] => {
	const restricted = candidates.filter(
		(placements) => placements.length < group.placements.length,
	);
	// 色が 1 つも入っていない位置が 2 つ以上あれば、向きも、2 つの位置のパーツの入れ替えも自由に選べる。
	// ほかの位置に置けさえすれば、どの結果も作れる。
	const isFree = candidates.length - restricted.length >= 2;
	const last = (isFree ? restricted : candidates).reduce<readonly Progress[]>(
		(states, placements) => advance(group, states, placements),
		[START],
	);
	if (isFree) {
		return last.length > 0 ? allOutcomes(group) : [];
	}
	return last.map(({ orientation, parity }) => ({ orientation, parity }));
};

/** positions の位置に入りうるパーツが pieces だけで、位置の数に足りないこと。 */
export type Shortage = {
	readonly pieces: readonly number[];
	readonly positions: readonly number[];
};

/**
 * パーツが足りない位置の組のうち、pieces がほかの組を含まないもの。
 * 候補がない位置は除いて調べる。1 つもなければ、残りの位置には異なるパーツを置ける（Hall の結婚定理）。
 */
export const shortagesOf = (
	group: PieceGroup,
	candidates: Candidates,
): readonly Shortage[] => {
	const places = candidates
		.map((placements, position) => ({
			position,
			pieces: placements.reduce((set, { piece }) => set | pieceBit(piece), 0),
		}))
		.filter(({ pieces }) => pieces !== 0);
	const within = (set: number) =>
		places.filter(({ pieces }) => (pieces & set) === pieces);
	return PIECE_SETS.filter((set) => set < pieceBit(group.places.length))
		.reduce<readonly number[]>(
			(found, set) =>
				found.some((smaller) => (smaller & set) === smaller) ||
				within(set).length <= sizeOf(set)
					? found
					: found.concat(set),
			[],
		)
		.map((set) => ({
			pieces: [...group.places.keys()].filter(
				(piece) => (set & pieceBit(piece)) !== 0,
			),
			positions: within(set).map(({ position }) => position),
		}));
};
