// 正当性条件の検査と、フェイスレット文字列への確定（ARCHITECTURE.md 4.4）。

import type { FaceletString } from "../facelet.ts";
import { toFaceletString } from "../facelet.ts";
import { FACE_NAMES } from "../move.ts";
import type { Outcome } from "./arrangements.ts";
import { outcomesOf, shortagesOf } from "./arrangements.ts";
import type {
	Cell,
	Check,
	CheckId,
	CheckStatus,
	Conflict,
	CubeInput,
	Inspection,
} from "./model.ts";
import { CELLS } from "./model.ts";
import type { PieceGroup } from "./pieces.ts";
import { CORNERS, EDGES, placementsMatching } from "./pieces.ts";

const CELLS_PER_COLOR = 9;

const isFilled = (input: CubeInput, cell: Cell): boolean =>
	input[cell] !== null;

const colorExcesses = (input: CubeInput): readonly Conflict[] =>
	FACE_NAMES.map((color) => ({
		color,
		cells: CELLS.filter((cell) => input[cell] === color),
	}))
		.filter(({ cells }) => cells.length > CELLS_PER_COLOR)
		.map(({ color, cells }) => ({ kind: "color-excess", color, cells }));

/** コーナーとエッジの一方を読み取った結果。conflicts があれば、outcomes は空になる。 */
type GroupReading = {
	readonly conflicts: readonly Conflict[];
	readonly outcomes: readonly Outcome[];
};

const readGroup = (group: PieceGroup, input: CubeInput): GroupReading => {
	const places = group.places.map(({ cells }) => {
		const entry = cells.map((cell) => input[cell]);
		return {
			entry,
			filled: cells.filter((cell) => isFilled(input, cell)),
			candidates: placementsMatching(group, entry),
		};
	});
	const candidates = places.map((place) => place.candidates);
	const outcomes = outcomesOf(group, candidates);
	if (outcomes.length > 0) {
		return { conflicts: [], outcomes };
	}
	const unknownPieces = places
		.filter((place) => place.candidates.length === 0)
		.map(
			({ entry, filled }): Conflict => ({
				kind: "unknown-piece",
				// 並びを逆にして合うなら、色の組は実在し、並ぶ順だけが違う。
				mismatch:
					placementsMatching(group, entry.toReversed()).length > 0
						? "order"
						: "colors",
				cells: filled,
			}),
		);
	const shortages = shortagesOf(group, candidates).map(
		({ pieces, positions }): Conflict => ({
			kind: "piece-shortage",
			pieces: group.places
				.filter((_, piece) => pieces.includes(piece))
				.map(({ colors }) => colors),
			cells: places
				.filter((_, position) => positions.includes(position))
				.flatMap(({ filled }) => filled),
		}),
	);
	return { conflicts: [...unknownPieces, ...shortages], outcomes: [] };
};

/** 理由から結果が決まる項目。理由がなく、48 マスが埋まっていれば満たす。 */
const checkByConflicts = (
	id: CheckId,
	conflicts: readonly Conflict[],
	complete: boolean,
): Check => {
	if (conflicts.length > 0) {
		return { id, status: "violated", conflicts };
	}
	return { id, status: complete ? "satisfied" : "undetermined", conflicts };
};

/** 特定のマスに帰せない項目。理由は、項目の名前だけである。 */
const checkByStatus = (
	kind: "edge-orientation" | "corner-orientation" | "permutation-parity",
	status: CheckStatus,
): Check => ({
	id: kind,
	status,
	conflicts: status === "violated" ? [{ kind, cells: [] }] : [],
});

/** 作れる結果のうち、条件を満たすものの割合から決める。結果がなければ、読み取れていない。 */
const statusOf = (satisfied: readonly boolean[]): CheckStatus => {
	if (satisfied.length === 0) {
		return "undetermined";
	}
	if (satisfied.every((value) => value)) {
		return "satisfied";
	}
	return satisfied.includes(true) ? "undetermined" : "violated";
};

const orientationStatus = (outcomes: readonly Outcome[]): CheckStatus =>
	statusOf(outcomes.map(({ orientation }) => orientation === 0));

/**
 * 取りうる置換の偶奇。向きの総和の条件を満たせるなら、満たす結果だけから求める。
 * 満たせないなら、その矛盾は向きの項目で報告するので、すべての結果から求める。
 */
const paritiesOf = (outcomes: readonly Outcome[]): readonly number[] => {
	const oriented = outcomes.filter(({ orientation }) => orientation === 0);
	return (oriented.length > 0 ? oriented : outcomes).map(
		({ parity }) => parity,
	);
};

const parityStatus = (
	corners: readonly Outcome[],
	edges: readonly Outcome[],
): CheckStatus =>
	statusOf(
		paritiesOf(corners).flatMap((corner) =>
			paritiesOf(edges).map((edge) => corner === edge),
		),
	);

/** 入力状態を 5 項目で検査する。未選択のマスが残っていてもよい。 */
export const inspectInput = (input: CubeInput): Inspection => {
	const complete = CELLS.every((cell) => isFilled(input, cell));
	const corners = readGroup(CORNERS, input);
	const edges = readGroup(EDGES, input);
	return {
		complete,
		checks: [
			checkByConflicts("color-count", colorExcesses(input), complete),
			checkByConflicts(
				"pieces",
				[...corners.conflicts, ...edges.conflicts],
				complete,
			),
			checkByStatus("edge-orientation", orientationStatus(edges.outcomes)),
			checkByStatus("corner-orientation", orientationStatus(corners.outcomes)),
			checkByStatus(
				"permutation-parity",
				parityStatus(corners.outcomes, edges.outcomes),
			),
		],
	};
};

/**
 * フェイスレット文字列に確定する。未選択のマスか矛盾があれば null を返す。
 * 枚数とパーツの項目は 48 マスが埋まるまで satisfied にならないので、全項目の status だけで決まる。
 */
export const confirmInput = (input: CubeInput): FaceletString | null =>
	inspectInput(input).checks.every(({ status }) => status === "satisfied")
		? toFaceletString(CELLS.map((cell) => input[cell]).join(""))
		: null;
