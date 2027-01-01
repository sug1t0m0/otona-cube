// 手動入力の入力状態と、判定の結果の型（ARCHITECTURE.md 2.3）。
// 画面部品（ui/solver-scanner/）が使う型と定数は、このファイルにそろえる。
// 関数は、定数の表を引いてマスの種類を見分ける型ガードだけを置く。入力の正しさの判定は置かない。

import type { FaceName } from "../move.ts";

/** マスの番号。フェイスレット文字列での位置と同じで、面ごとに 9 個ずつ並ぶ（ARCHITECTURE.md 4.3）。 */
export const CELLS = [
	0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21,
	22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40,
	41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53,
] as const;
export type Cell = (typeof CELLS)[number];

/** 各面の中央のマスと、その色。色はその面の文字に固定する。 */
export const CENTER_COLORS = {
	4: "U",
	13: "R",
	22: "F",
	31: "D",
	40: "L",
	49: "B",
} as const satisfies Readonly<Partial<Record<Cell, FaceName>>>;
export type CenterCell = keyof typeof CENTER_COLORS;

/** 中央以外の、色を入力できるマス。 */
export type EditableCell = Exclude<Cell, CenterCell>;
export const isEditableCell = (cell: Cell): cell is EditableCell =>
	!Object.hasOwn(CENTER_COLORS, cell);
export const EDITABLE_CELLS: readonly EditableCell[] =
	CELLS.filter(isEditableCell);

/** 入力状態。マスの番号から色を引く。未選択のマスは null。中央の 6 マスの色は変わらない。 */
export type CubeInput = Readonly<Record<EditableCell, FaceName | null>> &
	typeof CENTER_COLORS;

/**
 * 検査の項目。前提になる項目が先に来るように、枚数、パーツ、向き、置換の順に並べる。
 * エッジとコーナーの向きは互いに独立で、どちらが先でも意味は変わらない。
 */
export const CHECK_IDS = [
	/** 各色の枚数が合っている。 */
	"color-count",
	/** 各位置の色の組が実在するパーツで、同じパーツが重複していない。 */
	"pieces",
	/** エッジの向きの総和 mod 2 = 0。 */
	"edge-orientation",
	/** コーナーの向きの総和 mod 3 = 0。 */
	"corner-orientation",
	/** コーナーの置換とエッジの置換の偶奇が一致する。 */
	"permutation-parity",
] as const;
export type CheckId = (typeof CHECK_IDS)[number];

/**
 * 検査の結果。未選択のマスが残っていても、入力済みのマスだけで決まることは判定する。
 * - satisfied: 満たすことが決まっている。枚数とパーツの項目は、48 マスが埋まるまでこの値にしない。
 * - violated: 未選択のマスをどう埋めても満たせない。
 * - undetermined: まだ決まらない。パーツに矛盾があって、向きや置換を読み取れない場合も含む。
 *
 * 向きと置換の項目は、各位置に実在するパーツが重複なく入る埋め方の範囲で判定する。
 * 置換の項目は、さらに、コーナーとエッジのそれぞれで、向きの条件を満たせる限り、それを満たす埋め方の範囲で判定する。
 */
export type CheckStatus = "satisfied" | "violated" | "undetermined";

/** パーツを表す色の組。並びは、パーツの名前の文字の順（ARCHITECTURE.md 4.4）。 */
export type PieceColors = readonly FaceName[];

/** 矛盾の理由。cells は該当するマスで、特定のマスに帰せない矛盾では空になる。 */
export type Conflict = { readonly cells: readonly Cell[] } & (
	| {
			/** color のマスが 9 枚を超えている。cells は、中央を含む color のマス。 */
			readonly kind: "color-excess";
			readonly color: FaceName;
	  }
	| {
			/** 1 つの位置に入力した色の組が、どのパーツにもない。cells は、その位置の入力済みのマス。 */
			readonly kind: "unknown-piece";
			/** colors は色の組み合わせがないこと、order は色は合うが並ぶ順が逆であることを表す。 */
			readonly mismatch: "colors" | "order";
	  }
	| {
			/**
			 * いくつかの位置に入りうるパーツが pieces だけで、位置の数に足りない。
			 * pieces が 1 個なら、同じパーツの重複である。cells は、それらの位置の入力済みのマス。
			 */
			readonly kind: "piece-shortage";
			readonly pieces: readonly PieceColors[];
	  }
	| {
			/** 向きの総和か、置換の偶奇が合わない。意味は、同じ名前の検査の項目と同じ。 */
			readonly kind:
				| "edge-orientation"
				| "corner-orientation"
				| "permutation-parity";
	  }
);

/** 1 つの項目の検査の結果。status が violated のときに限り、conflicts に 1 件以上の理由がある。 */
export type Check = {
	readonly id: CheckId;
	readonly status: CheckStatus;
	readonly conflicts: readonly Conflict[];
};

export type Inspection = {
	/** 48 マスがすべて埋まっている。 */
	readonly complete: boolean;
	/** CHECK_IDS の順に並ぶ。violated が 1 つもないことと、到達可能な状態が残ることは同じである。 */
	readonly checks: readonly Check[];
};

/** 選んだマスに color を入れられるか。選べないときは、その色を入れると生じる矛盾が reasons に 1 件以上ある。 */
export type ColorChoice =
	| { readonly color: FaceName; readonly selectable: true }
	| {
			readonly color: FaceName;
			readonly selectable: false;
			readonly reasons: readonly Conflict[];
	  };
