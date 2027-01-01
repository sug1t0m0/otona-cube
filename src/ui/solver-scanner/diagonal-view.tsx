// 1 つの対角ビュー。27 マスを SVG のひし形で描き、編集できるマスに同じ形のボタンを重ねる。

import type { CSSProperties } from "react";
import type {
	Cell,
	CubeInput,
	EditableCell,
} from "../../domain/cube-input/model.ts";
import { isEditableCell } from "../../domain/cube-input/model.ts";
import type { FaceName } from "../../domain/move.ts";
import { COLORS, cellName, colorName } from "./labels.ts";
import type { Point, Rhombus, Side, ViewTurn } from "./projection.ts";
import { HALF_HEIGHT, HALF_WIDTH, rhombiOf } from "./projection.ts";

/** マスの辺の長さ 2 を、SVG の 40 にする。 */
const SCALE = 20;
/** 外周の線が欠けないための余白。 */
const MARGIN = 3;
const RIGHT = HALF_WIDTH * SCALE + MARGIN;
const BOTTOM = HALF_HEIGHT * SCALE + MARGIN;
const WIDTH = 2 * RIGHT;
const HEIGHT = 2 * BOTTOM;

/** 選択中の印にする内側のひし形の、マスに対する大きさ。 */
const SELECTION_RATIO = 0.78;

const scale = ([x, y]: Point): Point => [x * SCALE, y * SCALE];
const pointText = ([x, y]: Point): string => `${x.toFixed(2)},${y.toFixed(2)}`;
const percent = (value: number): string => `${(value * 100).toFixed(2)}%`;

/** ボタンを置く範囲と、ひし形に切り抜く形。図の大きさに対する割合で表す。 */
const buttonArea = (corners: readonly Point[]): CSSProperties => {
	const xs = corners.map(([x]) => x);
	const ys = corners.map(([, y]) => y);
	const left = Math.min(...xs);
	const top = Math.min(...ys);
	const width = Math.max(...xs) - left;
	const height = Math.max(...ys) - top;
	const shape = corners
		.map(
			([x, y]) =>
				`${percent((x - left) / width)} ${percent((y - top) / height)}`,
		)
		.join(", ");
	return {
		left: percent((left + RIGHT) / WIDTH),
		top: percent((top + BOTTOM) / HEIGHT),
		width: percent(width / WIDTH),
		height: percent(height / HEIGHT),
		clipPath: `polygon(${shape})`,
	};
};

/** マスに載せる文字。中央には面の文字、色の入ったマスには色の名前、未選択のマスには番号を出す。 */
const cellText = (cell: Cell, color: FaceName | null): string => {
	if (color === null) {
		return cellName(cell);
	}
	return isEditableCell(cell) ? colorName(color) : color;
};

type CellShapeProps = {
	readonly rhombus: Rhombus;
	readonly color: FaceName | null;
	readonly selected: boolean;
	readonly conflicted: boolean;
};

function CellShape({ rhombus, color, selected, conflicted }: CellShapeProps) {
	const { cell } = rhombus;
	const corners = rhombus.corners.map(scale);
	const [x, y] = scale(rhombus.center);
	const fixed = !isEditableCell(cell);
	const inner = corners.map(
		([cornerX, cornerY]): Point => [
			x + (cornerX - x) * SELECTION_RATIO,
			y + (cornerY - y) * SELECTION_RATIO,
		],
	);
	const outline = `M${inner.map(pointText).join("L")}Z`;
	return (
		<g
			data-cell={cellName(cell)}
			data-color={color ?? "none"}
			data-fixed={fixed}
			data-selected={selected}
			data-conflict={conflicted}
		>
			<polygon
				points={corners.map(pointText).join(" ")}
				strokeWidth={2}
				strokeLinejoin="round"
				className={`stroke-slate-900 ${color === null ? "fill-slate-200" : COLORS[color].fill}`}
			/>
			{selected && (
				<>
					<path
						d={outline}
						strokeWidth={6}
						className="fill-none stroke-white"
					/>
					<path
						d={outline}
						strokeWidth={3}
						className="fill-none stroke-slate-900"
					/>
				</>
			)}
			{conflicted && (
				<>
					<circle
						cx={x}
						cy={y - 9}
						r={6}
						strokeWidth={1.5}
						className="fill-red-700 stroke-white"
					/>
					<path
						d={`M${pointText([x, y - 12.5])}v4m0 2v1`}
						strokeWidth={1.8}
						className="fill-none stroke-white"
					/>
				</>
			)}
			<text
				x={x}
				y={conflicted ? y + 6 : y}
				textAnchor="middle"
				dominantBaseline="central"
				fontSize={fixed ? 16 : 11}
				fontWeight={fixed ? 700 : 400}
				className={color === null ? "fill-slate-600" : COLORS[color].ink}
			>
				{cellText(cell, color)}
			</text>
		</g>
	);
}

export type DiagonalViewProps = {
	readonly input: CubeInput;
	readonly selected: EditableCell | null;
	/** 矛盾に該当するマス。中央のマスを含むことがある。 */
	readonly conflictCells: readonly Cell[];
	readonly onSelect: (cell: EditableCell) => void;
};

export function DiagonalView({
	side,
	turn,
	input,
	selected,
	conflictCells,
	onSelect,
}: DiagonalViewProps & { readonly side: Side; readonly turn: ViewTurn }) {
	const rhombi = rhombiOf(side, turn);
	return (
		<div className="relative mx-auto w-full max-w-md">
			<svg
				viewBox={`${-RIGHT} ${-BOTTOM} ${WIDTH} ${HEIGHT}`}
				aria-hidden="true"
				className="block w-full"
			>
				{rhombi.map((rhombus) => (
					<CellShape
						key={rhombus.cell}
						rhombus={rhombus}
						color={input[rhombus.cell]}
						selected={rhombus.cell === selected}
						conflicted={conflictCells.includes(rhombus.cell)}
					/>
				))}
			</svg>
			{rhombi.map(({ cell, corners }) =>
				isEditableCell(cell) ? (
					<button
						key={cell}
						type="button"
						aria-label={`${cellName(cell)} ${colorName(input[cell])}${
							conflictCells.includes(cell) ? " 矛盾に該当" : ""
						}`}
						aria-pressed={cell === selected}
						onClick={() => onSelect(cell)}
						style={buttonArea(corners.map(scale))}
						className="absolute cursor-pointer focus-visible:bg-sky-500/50 focus-visible:outline-none"
					/>
				) : null,
			)}
		</div>
	);
}
