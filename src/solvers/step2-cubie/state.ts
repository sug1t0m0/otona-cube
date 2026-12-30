// 状態の表現と合成則（ARCHITECTURE.md 4.4）。コーナー 8 個とエッジ 12 個の位置と向きを、4 本の配列で持つ。

/** 添字は位置、値はその位置にあるパーツの番号か向き。1 手の表も、同じ形で持つ。 */
export type State = {
	/** 長さ 8。コーナーの番号（0..7）。 */
	readonly cp: readonly number[];
	/** 長さ 8。コーナーの向き（0..2）。 */
	readonly co: readonly number[];
	/** 長さ 12。エッジの番号（0..11）。 */
	readonly ep: readonly number[];
	/** 長さ 12。エッジの向き（0..1）。 */
	readonly eo: readonly number[];
};

/** first から続く 4 つの番号。 */
const fourFrom = (first: number): readonly number[] => [
	first,
	first + 1,
	first + 2,
	first + 3,
];
const FOUR_ZEROS: readonly number[] = [0, 0, 0, 0];

/**
 * 完成状態。すべての状態は、ここから slice を重ねて作る。
 * slice は要素の種別を引き継ぐので、PACKED_SMI_ELEMENTS になる配列リテラルで作る。
 * 定数だけを並べたリテラルにはしない。V8 では、書き込むまで要素の領域を共有する配列（copy-on-write）
 * になり、compose の書き込みに、共有を解く処理が加わるためである。
 */
export const SOLVED_STATE: State = {
	cp: [...fourFrom(0), ...fourFrom(4)],
	co: [...FOUR_ZEROS, ...FOUR_ZEROS],
	ep: [...fourFrom(0), ...fourFrom(4), ...fourFrom(8)],
	eo: [...FOUR_ZEROS, ...FOUR_ZEROS, ...FOUR_ZEROS],
};

/**
 * state に、4 本の配列で表した 1 手 move を合成した、新しい状態を返す。
 * slice で複製するのは、要素の種別が PACKED_SMI_ELEMENTS の配列を、1 回の確保で得るためである。
 */
export const compose = (state: State, move: State): State => {
	const cp = state.cp.slice();
	const co = state.co.slice();
	const ep = state.ep.slice();
	const eo = state.eo.slice();
	for (let i = 0; i < cp.length; i += 1) {
		const source = move.cp[i];
		if (source === undefined) {
			continue;
		}
		const corner = state.cp[source];
		if (corner === undefined) {
			continue;
		}
		const orientation = state.co[source];
		if (orientation === undefined) {
			continue;
		}
		const twist = move.co[i];
		if (twist === undefined) {
			continue;
		}
		cp[i] = corner;
		co[i] = (orientation + twist) % 3;
	}
	for (let i = 0; i < ep.length; i += 1) {
		const source = move.ep[i];
		if (source === undefined) {
			continue;
		}
		const edge = state.ep[source];
		if (edge === undefined) {
			continue;
		}
		const orientation = state.eo[source];
		if (orientation === undefined) {
			continue;
		}
		const flip = move.eo[i];
		if (flip === undefined) {
			continue;
		}
		ep[i] = edge;
		eo[i] = (orientation + flip) % 2;
	}
	return { cp, co, ep, eo };
};

const sameElements = (
	actual: readonly number[],
	expected: readonly number[],
): boolean => {
	for (let i = 0; i < actual.length; i += 1) {
		if (actual[i] !== expected[i]) {
			return false;
		}
	}
	return true;
};

/** cp、co、ep、eo の順に比べ、最初の不一致で終える。 */
export const isSolved = (state: State): boolean =>
	sameElements(state.cp, SOLVED_STATE.cp) &&
	sameElements(state.co, SOLVED_STATE.co) &&
	sameElements(state.ep, SOLVED_STATE.ep) &&
	sameElements(state.eo, SOLVED_STATE.eo);
