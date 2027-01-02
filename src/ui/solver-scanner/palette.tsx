// 選択中のマスに色を入れる欄と、色を選べないときの説明。入力を直す操作も、色を入れる欄にまとめる。

import type {
	ColorChoice,
	Conflict,
	CubeInput,
	EditableCell,
} from "../../domain/cube-input/model.ts";
import type { FaceName } from "../../domain/move.ts";
import { FACE_NAMES } from "../../domain/move.ts";
import { Button } from "./button.tsx";
import {
	COLORS,
	cellName,
	cellNames,
	colorName,
	describeConflict,
} from "./labels.ts";

export type PaletteProps = {
	readonly input: CubeInput;
	readonly selected: EditableCell | null;
	/** 絞り込みが有効か。解除中は、choices に関わらず 6 色すべてを選べる。 */
	readonly narrowingEnabled: boolean;
	/** 選択中のマスに入れる色の判定。マスを選んでいなければ、空でよい。 */
	readonly choices: readonly ColorChoice[];
	readonly canUndo: boolean;
	readonly onSetColor: (color: FaceName) => void;
	readonly onClearColor: () => void;
	readonly onUndo: () => void;
	readonly onReset: () => void;
	readonly onNarrowingChange: (enabled: boolean) => void;
};

/** 選べない色。絞り込みが働くのは、マスを選んでいて、解除していない間だけである。 */
const blockedChoices = ({
	selected,
	narrowingEnabled,
	choices,
}: Pick<PaletteProps, "selected" | "narrowingEnabled" | "choices">) =>
	selected !== null && narrowingEnabled
		? choices.filter(({ selectable }) => !selectable)
		: [];

const reasonText = (reason: Conflict): string =>
	reason.cells.length === 0
		? describeConflict(reason)
		: `${describeConflict(reason)}（該当するマス: ${cellNames(reason.cells)}）`;

/** 選べない色ごとの理由。触れて開く操作なしに読めるよう、いつも表示する。 */
function Reasons({ choices }: { readonly choices: readonly ColorChoice[] }) {
	return (
		<div className="rounded-lg border border-slate-300 p-3 text-sm">
			<h4 className="font-bold">選べない色の理由</h4>
			<p className="mt-1 text-slate-600 text-xs">
				その色を入れたときに残る矛盾を示す。
			</p>
			<dl className="mt-2 grid gap-2">
				{choices.map((choice) =>
					choice.selectable ? null : (
						<div key={choice.color} className="flex gap-3">
							<dt className="shrink-0 font-bold">
								{COLORS[choice.color].name}
							</dt>
							<dd className="min-w-0">
								<ul className="grid gap-1">
									{choice.reasons.map(reasonText).map((text) => (
										<li key={text}>{text}</li>
									))}
								</ul>
							</dd>
						</div>
					),
				)}
			</dl>
		</div>
	);
}

/** どの色も選べないときの案内。ほかのマスの入力だけで、すでに矛盾している。 */
function RecoveryGuide() {
	return (
		<div className="rounded-lg border-2 border-red-700 p-3 text-sm">
			<p className="font-bold">
				どの色も選べない。ほかのマスの入力が、すでに矛盾している。
			</p>
			<p className="mt-2">次のどれかで直せる。</p>
			<ul className="mt-1 list-disc pl-5">
				<li>
					図か検査結果で、色の違うマスを選んで直す。矛盾に該当するマスがあれば、図に「!」が付く。そこでもどの色も選べなければ、色の違うマスをすべて未選択に戻してから入れ直す。
				</li>
				<li>直前の操作を取り消す。</li>
				<li>絞り込みを解除して、色を入れる。</li>
			</ul>
		</div>
	);
}

/** 色を選べないときの説明。文章が長いので、色のボタンの狭い列には入れず、画面の幅で出す。 */
export function BlockedColorNotes(
	props: Pick<PaletteProps, "selected" | "narrowingEnabled" | "choices">,
) {
	const blocked = blockedChoices(props);
	return (
		blocked.length > 0 && (
			<div className="mt-4 grid gap-4">
				{blocked.length === FACE_NAMES.length && <RecoveryGuide />}
				<Reasons choices={blocked} />
			</div>
		)
	);
}

const guideText = ({
	input,
	selected,
	locked,
}: Pick<PaletteProps, "input" | "selected"> & {
	readonly locked: boolean;
}): string => {
	if (locked) {
		return "解法の実行中は、色の入力を変えられない。";
	}
	return selected === null
		? "図のマスを選ぶと、色を入れられる。"
		: `選択中のマス: ${cellName(selected)}（${colorName(input[selected])}）`;
};

export function Palette({
	locked,
	input,
	selected,
	narrowingEnabled,
	choices,
	canUndo,
	onSetColor,
	onClearColor,
	onUndo,
	onReset,
	onNarrowingChange,
}: PaletteProps & {
	/** 入力を変える操作を、すべて受け付けないか。 */
	readonly locked: boolean;
}) {
	const currentColor = selected === null ? null : input[selected];
	const blocked = blockedChoices({ selected, narrowingEnabled, choices });
	const isSelectable = (color: FaceName): boolean =>
		selected !== null && !blocked.some((choice) => choice.color === color);
	return (
		<section aria-labelledby="palette-title">
			<h3 id="palette-title" className="font-bold">
				色の入力
			</h3>
			<div className="mt-1 grid grid-cols-2 gap-2 md:grid-cols-6">
				{FACE_NAMES.map((color) => (
					<button
						key={color}
						type="button"
						disabled={locked || !isSelectable(color)}
						aria-pressed={currentColor === color}
						onClick={() => onSetColor(color)}
						className={`min-h-14 rounded-md border-2 border-slate-900 font-bold disabled:border-slate-400 disabled:border-dashed disabled:opacity-40 aria-pressed:ring-4 aria-pressed:ring-slate-400 ${COLORS[color].swatch}`}
					>
						{COLORS[color].name}
					</button>
				))}
			</div>
			{/* 列が狭いと行数が変わる。色のボタンの位置が動かないよう、ボタンの下に置く。 */}
			<p className="mt-2 text-sm">{guideText({ input, selected, locked })}</p>
			<div className="mt-3 grid gap-2 text-balance md:flex md:flex-wrap">
				<Button
					disabled={locked || currentColor === null}
					onClick={onClearColor}
				>
					未選択に戻す
				</Button>
				<Button disabled={locked || !canUndo} onClick={onUndo}>
					取り消し（Undo）
				</Button>
				<Button disabled={locked} onClick={onReset}>
					初期状態に戻す
				</Button>
			</div>
			<label className="mt-2 flex min-h-11 items-center gap-2 text-sm">
				<input
					type="checkbox"
					className="size-5 shrink-0"
					disabled={locked}
					checked={narrowingEnabled}
					onChange={() => onNarrowingChange(!narrowingEnabled)}
				/>
				矛盾する色を選べないようにする（絞り込み）
			</label>
		</section>
	);
}
