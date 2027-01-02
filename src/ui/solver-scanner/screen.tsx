// 3D Solver & Scanner の画面の全体。入力状態と判定の結果は受け取り、操作は親へ伝える。
// 自身が持つ状態は、対角ビューの表示のしかただけである（ARCHITECTURE.md 2.3）。

import { useReducer } from "react";
import type {
	EditableCell,
	Inspection,
} from "../../domain/cube-input/model.ts";
import type { FaceletString } from "../../domain/facelet.ts";
import { CubeViews, CubeViewsHeader } from "./cube-views.tsx";
import type { Display } from "./display.ts";
import { INITIAL_DISPLAY, reduceDisplay } from "./display.ts";
import { InspectionResult } from "./inspection-result.tsx";
import type { PaletteProps } from "./palette.tsx";
import { BlockedColorNotes, Palette } from "./palette.tsx";
import type { SolveProps } from "./solve-panel.tsx";
import { SolvePanel } from "./solve-panel.tsx";

export type SolverScannerScreenProps = PaletteProps & {
	readonly inspection: Inspection;
	/** 確定したフェイスレット文字列。入力が終わっていないか、矛盾があれば null。 */
	readonly facelets: FaceletString | null;
	readonly onSelect: (cell: EditableCell) => void;
	/** 解法の状態と操作。 */
	readonly solve: SolveProps;
	readonly initialDisplay?: Display;
};

export function SolverScannerScreen({
	inspection,
	facelets,
	onSelect,
	solve,
	initialDisplay = INITIAL_DISPLAY,
	...palette
}: SolverScannerScreenProps) {
	const [display, dispatch] = useReducer(reduceDisplay, initialDisplay);
	const { input, selected } = palette;
	const conflictCells = inspection.checks
		.flatMap(({ conflicts }) => conflicts)
		.flatMap(({ cells }) => cells);
	return (
		<section aria-labelledby="solver-scanner-title">
			<h2 id="solver-scanner-title" className="font-bold text-xl">
				3D Solver & Scanner
			</h2>
			<p className="mt-2 text-slate-600 text-sm">
				キューブの色を手で入力し、正しい状態かどうかを検査して、完成までの手順を求める。図のマスを選び、色を入れる。各面の中央の色は変えられない。
			</p>
			<div className="mt-4">
				<CubeViewsHeader display={display} dispatch={dispatch} />
			</div>
			{/* 図と色の入力は、スクロールせずに交互に使えるよう、狭い画面でも左右に並べる。文章は、この並びの外に出す。 */}
			<div className="mt-2 grid grid-cols-[minmax(0,1fr)_7rem] gap-3 md:grid-cols-2 md:gap-8">
				<CubeViews
					display={display}
					dispatch={dispatch}
					input={input}
					selected={selected}
					conflictCells={conflictCells}
					onSelect={onSelect}
				/>
				<Palette {...palette} locked={solve.run.kind === "running"} />
			</div>
			<BlockedColorNotes {...palette} />
			<div className="mt-8 grid gap-8">
				<InspectionResult
					inspection={inspection}
					facelets={facelets}
					selected={selected}
					onSelect={(cell) => {
						dispatch({ kind: "cell-located", cell });
						onSelect(cell);
					}}
				/>
			</div>
			<SolvePanel {...solve} confirmed={facelets !== null} />
		</section>
	);
}
