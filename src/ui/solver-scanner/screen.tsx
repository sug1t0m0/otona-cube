// 3D Solver & Scanner の画面の全体。入力状態と判定の結果は受け取り、操作は親へ伝える。
// 自身が持つ状態は、対角ビューの表示のしかただけである（ARCHITECTURE.md 2.3）。

import { useReducer } from "react";
import type {
	EditableCell,
	Inspection,
} from "../../domain/cube-input/model.ts";
import type { FaceletString } from "../../domain/facelet.ts";
import { CubeViews } from "./cube-views.tsx";
import type { Display } from "./display.ts";
import { INITIAL_DISPLAY, reduceDisplay } from "./display.ts";
import { InspectionResult } from "./inspection-result.tsx";
import type { PaletteProps } from "./palette.tsx";
import { Palette } from "./palette.tsx";
import type { SolveProps } from "./solve-panel.tsx";
import { SolvePanel } from "./solve-panel.tsx";

export type SolverScannerScreenProps = PaletteProps & {
	readonly inspection: Inspection;
	/** 確定したフェイスレット文字列。入力が終わっていないか、矛盾があれば null。 */
	readonly facelets: FaceletString | null;
	readonly onSelect: (cell: EditableCell) => void;
	/** 解法の状態と操作。app が結線するまでは省略でき、省略すると解法の欄を出さない。 */
	readonly solve?: SolveProps;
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
				キューブの色を手で入力し、正しい状態かどうかを検査する。図のマスを選び、色を入れる。各面の中央の色は変えられない。
			</p>
			<div className="mt-4 grid gap-8 md:grid-cols-2">
				<CubeViews
					display={display}
					dispatch={dispatch}
					input={input}
					selected={selected}
					conflictCells={conflictCells}
					onSelect={onSelect}
				/>
				<div className="grid min-w-0 content-start gap-8">
					<Palette {...palette} locked={solve?.run.kind === "running"} />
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
			</div>
			{solve !== undefined && (
				<SolvePanel {...solve} confirmed={facelets !== null} />
			)}
		</section>
	);
}
