// 実行する内容を選ぶ欄。

import type { SolverRole } from "../../domain/contract.ts";
import { BENCH_SEARCH_VECTORS } from "../../domain/vectors.ts";
import type { SolverInfo } from "../../workers/protocol.ts";
import { formatCount } from "./format.ts";
import type { Selection } from "./plan.ts";
import type { LabAction } from "./state.ts";

const ROLE_LABELS = {
	target: "対象",
	"negative-control": "負の対照",
} satisfies Readonly<Record<SolverRole, string>>;

const FIELDSET = "rounded-lg border border-slate-300 p-3";
const LEGEND = "px-1 font-bold text-sm";
const OPTION = "flex min-h-11 items-center gap-3";

type ControlsProps = {
	readonly solvers: readonly SolverInfo[];
	readonly selection: Selection;
	readonly disabled: boolean;
	readonly dispatch: (action: LabAction) => void;
};

export function Controls({
	solvers,
	selection,
	disabled,
	dispatch,
}: ControlsProps) {
	return (
		<div className="grid gap-4 md:grid-cols-2">
			<fieldset disabled={disabled} className={FIELDSET}>
				<legend className={LEGEND}>ソルバー</legend>
				{solvers.map(({ id, role, hasWords }) => (
					<label key={id} className={OPTION}>
						<input
							type="checkbox"
							className="size-5 shrink-0"
							checked={selection.solverIds.includes(id)}
							onChange={() =>
								dispatch({ kind: "solver-toggled", solverId: id })
							}
						/>
						<span className="break-all font-mono text-sm">{id}</span>
						<span className="text-slate-500 text-xs">
							{ROLE_LABELS[role]}
							{hasWords ? "・64bit × 2 出力あり" : ""}
						</span>
					</label>
				))}
			</fieldset>

			<fieldset disabled={disabled} className={FIELDSET}>
				<legend className={LEGEND}>種目</legend>
				<label className={OPTION}>
					<input
						type="checkbox"
						className="size-5 shrink-0"
						checked={selection.rotation}
						onChange={() => dispatch({ kind: "rotation-toggled" })}
					/>
					<span className="text-sm">種目 A: 連続回転（1,000 万手）</span>
				</label>
				{BENCH_SEARCH_VECTORS.map(({ scramble, maxDepth, expected }) => (
					<label key={scramble} className={OPTION}>
						<input
							type="checkbox"
							className="size-5 shrink-0"
							checked={selection.scrambles.includes(scramble)}
							onChange={() => dispatch({ kind: "scramble-toggled", scramble })}
						/>
						<span className="text-sm">
							種目 B: {maxDepth} 手
							<span className="block break-all font-mono text-slate-500 text-xs">
								{scramble}（{formatCount(expected.visitedNodes)} ノード）
							</span>
						</span>
					</label>
				))}
				<label className={`${OPTION} mt-2 border-slate-200 border-t pt-2`}>
					<span className="text-sm">繰り返しの回数</span>
					<input
						type="number"
						inputMode="numeric"
						required
						min={1}
						step={1}
						className="min-h-11 w-24 rounded-md border border-slate-300 px-2 invalid:border-red-700"
						value={Number.isNaN(selection.repeat) ? "" : selection.repeat}
						onChange={(event) =>
							dispatch({
								kind: "repeat-changed",
								repeat: event.target.valueAsNumber,
							})
						}
					/>
				</label>
			</fieldset>
		</div>
	);
}
