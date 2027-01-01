// 5 項目の検査の結果と、確定したフェイスレット文字列の表示。判定はせず、受け取った結果をそのまま出す。

import type {
	Cell,
	CheckStatus,
	Conflict,
	EditableCell,
	Inspection,
} from "../../domain/cube-input/model.ts";
import { isEditableCell } from "../../domain/cube-input/model.ts";
import type { FaceletString } from "../../domain/facelet.ts";
import { Button } from "./button.tsx";
import {
	CHECK_LABELS,
	cellName,
	cellNames,
	describeConflict,
	STATUS_LABELS,
} from "./labels.ts";

const STATUS_TONES = {
	satisfied: "text-emerald-700",
	violated: "font-bold text-red-700",
	undetermined: "text-slate-500",
} satisfies Readonly<Record<CheckStatus, string>>;

type CellPicker = {
	readonly selected: EditableCell | null;
	readonly onSelect: (cell: EditableCell) => void;
};

/** 該当するマス。編集できるマスは、ここからも選べる。 */
function ConflictCells({
	cells,
	selected,
	onSelect,
}: CellPicker & { readonly cells: readonly Cell[] }) {
	return (
		<div className="mt-1 flex flex-wrap items-center gap-2">
			<span>該当するマス:</span>
			{cells.map((cell) =>
				isEditableCell(cell) ? (
					<Button
						key={cell}
						pressed={cell === selected}
						onClick={() => onSelect(cell)}
					>
						{cellName(cell)}
					</Button>
				) : (
					<span key={cell}>{cellName(cell)}（中央）</span>
				),
			)}
		</div>
	);
}

const conflictKey = (conflict: Conflict): string =>
	`${describeConflict(conflict)}${cellNames(conflict.cells)}`;

type InspectionResultProps = CellPicker & {
	readonly inspection: Inspection;
	/** 確定したフェイスレット文字列。入力が終わっていないか、矛盾があれば null。 */
	readonly facelets: FaceletString | null;
};

export function InspectionResult({
	inspection,
	facelets,
	selected,
	onSelect,
}: InspectionResultProps) {
	return (
		<>
			<section aria-labelledby="inspection-title">
				<h3 id="inspection-title" className="font-bold">
					検査結果
				</h3>
				<ul className="mt-2 grid gap-2 text-sm">
					{inspection.checks.map(({ id, status, conflicts }) => (
						<li key={id} className="rounded-lg border border-slate-300 p-3">
							<p className="flex flex-wrap justify-between gap-2">
								<span>{CHECK_LABELS[id]}</span>
								<span className={STATUS_TONES[status]}>
									{STATUS_LABELS[status]}
								</span>
							</p>
							{conflicts.map((conflict) => (
								<div key={conflictKey(conflict)} className="mt-2">
									<p>{describeConflict(conflict)}</p>
									{conflict.cells.length > 0 && (
										<ConflictCells
											cells={conflict.cells}
											selected={selected}
											onSelect={onSelect}
										/>
									)}
								</div>
							))}
						</li>
					))}
				</ul>
			</section>
			<section aria-labelledby="facelets-title">
				<h3 id="facelets-title" className="font-bold">
					フェイスレット文字列
				</h3>
				{facelets === null ? (
					<p className="mt-2 text-slate-600 text-sm">
						{inspection.complete
							? "矛盾があるので、確定できない。"
							: "48 マスがすべて埋まり、矛盾がなければ、ここに出力する。"}
					</p>
				) : (
					<output className="mt-2 block select-all break-all rounded-lg border border-emerald-700 p-3 font-mono text-sm">
						{facelets}
					</output>
				)}
			</section>
		</>
	);
}
