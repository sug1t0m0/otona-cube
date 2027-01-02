// 表示の文言と、面と色の対応。

import type {
	Cell,
	CheckId,
	CheckStatus,
	Conflict,
	PieceColors,
} from "../../domain/cube-input/model.ts";
import type {
	Face,
	FaceName,
	MoveId,
	MoveName,
	Turn,
} from "../../domain/move.ts";
import {
	FACE_NAMES,
	FACES,
	faceOf,
	moveNameOf,
	turnOf,
} from "../../domain/move.ts";
import type { SolveOutcome } from "./solve.ts";

/** 色の名前と、Tailwind CSS のクラス。ink は、その色の上に載せる文字の色。 */
type ColorStyle = {
	readonly name: string;
	readonly fill: string;
	readonly ink: string;
	readonly swatch: string;
};

export const COLORS = {
	U: {
		name: "白",
		fill: "fill-white",
		ink: "fill-slate-900",
		swatch: "bg-white text-slate-900",
	},
	R: {
		name: "赤",
		fill: "fill-red-600",
		ink: "fill-white",
		swatch: "bg-red-600 text-white",
	},
	F: {
		name: "緑",
		fill: "fill-green-700",
		ink: "fill-white",
		swatch: "bg-green-700 text-white",
	},
	D: {
		name: "黄",
		fill: "fill-yellow-300",
		ink: "fill-slate-900",
		swatch: "bg-yellow-300 text-slate-900",
	},
	L: {
		name: "橙",
		fill: "fill-orange-400",
		ink: "fill-slate-900",
		swatch: "bg-orange-400 text-slate-900",
	},
	B: {
		name: "青",
		fill: "fill-blue-700",
		ink: "fill-white",
		swatch: "bg-blue-700 text-white",
	},
} satisfies Readonly<Record<FaceName, ColorStyle>>;

/** 面の文字と番号（U1〜B9）。 */
export const cellName = (cell: Cell): string =>
	`${FACE_NAMES[Math.floor(cell / 9)]}${(cell % 9) + 1}`;

export const cellNames = (cells: readonly Cell[]): string =>
	cells.map(cellName).join("・");

/** マスに入っている色の名前。 */
export const colorName = (color: FaceName | null): string =>
	color === null ? "未選択" : COLORS[color].name;

export const CHECK_LABELS = {
	"color-count": "各色の枚数",
	pieces: "パーツの色の組み合わせと重複",
	"edge-orientation": "エッジの向き",
	"corner-orientation": "コーナーの向き",
	"permutation-parity": "パーツの並び",
} satisfies Readonly<Record<CheckId, string>>;

export const STATUS_LABELS = {
	satisfied: "問題なし",
	violated: "矛盾あり",
	undetermined: "未確定",
} satisfies Readonly<Record<CheckStatus, string>>;

/** コーナーは 3 色、エッジは 2 色のパーツである。 */
const pieceName = (colors: PieceColors): string =>
	`${colors.length === 3 ? "コーナー" : "エッジ"}（${colors
		.map((color) => COLORS[color].name)
		.join("・")}）`;

/** 矛盾の理由。該当するマスは含めない。 */
export const describeConflict = (conflict: Conflict): string => {
	switch (conflict.kind) {
		case "color-excess":
			return `${COLORS[conflict.color].name}が ${conflict.cells.length} 枚ある。1 つの色は 9 枚までである。`;
		case "unknown-piece":
			return conflict.mismatch === "order"
				? "色の組み合わせは合うが、並ぶ順が逆である。この並びのパーツは存在しない。"
				: "この色の組み合わせのパーツは存在しない。";
		case "piece-shortage": {
			const pieces = conflict.pieces.map(pieceName).join("、");
			return conflict.pieces.length === 1
				? `${pieces}は 1 個しかないのに、2 つ以上の位置に要る。`
				: `該当する位置に入るパーツは${pieces}の ${conflict.pieces.length} 個だけで、位置の数に足りない。`;
		}
		case "edge-orientation":
			return "エッジの向きの合計が合わない。エッジが 1 個だけ裏返ったような状態で、正しいキューブを回しても作れない。";
		case "corner-orientation":
			return "コーナーの向きの合計が合わない。コーナーが 1 個だけねじれたような状態で、正しいキューブを回しても作れない。";
		case "permutation-parity":
			return "コーナーとエッジの並びの偶奇が合わない。2 個のパーツだけが入れ替わったような状態で、正しいキューブを回しても作れない。";
	}
};

const FACE_NAME_OF = {
	[FACES.U]: "U",
	[FACES.R]: "R",
	[FACES.F]: "F",
	[FACES.D]: "D",
	[FACES.L]: "L",
	[FACES.B]: "B",
} satisfies Readonly<Record<Face, FaceName>>;

/** 回す面を外側から正面に見たときの、向きと角度。 */
const TURN_LABELS = {
	1: "時計回りに 90°",
	2: "180°",
	3: "反時計回りに 90°",
} satisfies Readonly<Record<Turn, string>>;

type MoveLabels = {
	/** 回転記号。 */
	readonly name: MoveName;
	/** 回す面。 */
	readonly face: FaceName;
	/** 向きと角度。 */
	readonly turn: string;
};

export const describeMove = (move: MoveId): MoveLabels => ({
	name: moveNameOf(move),
	face: FACE_NAME_OF[faceOf(move)],
	turn: TURN_LABELS[turnOf(move)],
});

/** 実行の終わり方。失敗のメッセージは含めない。 */
export const describeOutcome = (
	outcome: SolveOutcome,
	maxDepth: number,
): string => {
	switch (outcome.kind) {
		case "solved":
			return outcome.solution.length === 0
				? "すでに完成していて、回す手がない。"
				: `${outcome.solution.length} 手で解けた。`;
		case "not-found":
			return `手数上限の ${maxDepth} 手までに、解が見つからなかった。`;
		case "invalid-input":
			return "入力が不正である。正しいキューブを回しても作れない状態だと、解法ソルバーが判定した。";
		case "solver-failed":
			return "解法ソルバーが例外を投げた。";
		case "failed":
			return "解法を実行できなかった。";
		case "aborted":
			return "中止した。";
	}
};
