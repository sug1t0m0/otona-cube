// 表側と裏側の対角ビューと、その表示の切り替え。

import { Button } from "./button.tsx";
import type { DiagonalViewProps } from "./diagonal-view.tsx";
import { DiagonalView } from "./diagonal-view.tsx";
import type { Display, DisplayAction, Layout } from "./display.ts";
import { visibleSides } from "./display.ts";
import { COLORS } from "./labels.ts";
import type { Side, ViewTurn } from "./projection.ts";
import { visibleFaces } from "./projection.ts";

const LAYOUTS = [
	{ layout: "front", label: "表側" },
	{ layout: "back", label: "裏側" },
	{ layout: "both", label: "両方" },
] as const satisfies readonly {
	readonly layout: Layout;
	readonly label: string;
}[];

const SIDE_LABELS = {
	front: "表側（U・R・F）",
	back: "裏側（D・L・B）",
} satisfies Readonly<Record<Side, string>>;

/** 中央の 3 色で、実物の持ち方を示す。 */
const describeHold = (side: Side, turn: ViewTurn): string => {
	const [top, right, left] = visibleFaces(side, turn).map(
		(face) => `${COLORS[face].name}（${face}）`,
	);
	return `中央の色が、上は${top}、右下は${right}、左下は${left}に見える向きで持つ。`;
};

type CubeViewsProps = DiagonalViewProps & {
	readonly display: Display;
	readonly dispatch: (action: DisplayAction) => void;
};

export function CubeViews({ display, dispatch, ...viewProps }: CubeViewsProps) {
	const { layout, turns } = display;
	return (
		<section aria-labelledby="cube-views-title">
			<h3 id="cube-views-title" className="font-bold">
				キューブの図
			</h3>
			<div className="mt-2 flex flex-wrap gap-2">
				{LAYOUTS.map((choice) => (
					<Button
						key={choice.layout}
						pressed={choice.layout === layout}
						onClick={() =>
							dispatch({ kind: "layout-chosen", layout: choice.layout })
						}
					>
						{choice.label}
					</Button>
				))}
			</div>
			<div
				className={`mt-3 grid gap-6 ${
					layout === "both"
						? "sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2"
						: ""
				}`}
			>
				{visibleSides(layout).map((side) => (
					<section key={side} aria-labelledby={`cube-view-${side}`}>
						<h4 id={`cube-view-${side}`} className="font-bold text-sm">
							{SIDE_LABELS[side]}
						</h4>
						<p className="mt-1 mb-2 text-slate-600 text-xs">
							{describeHold(side, turns[side])}
						</p>
						<DiagonalView side={side} turn={turns[side]} {...viewProps} />
						<div className="mt-2 flex flex-wrap justify-center gap-2">
							<Button
								onClick={() =>
									dispatch({
										kind: "view-turned",
										side,
										direction: "counterclockwise",
									})
								}
							>
								左回りに 120°
							</Button>
							<Button
								onClick={() =>
									dispatch({
										kind: "view-turned",
										side,
										direction: "clockwise",
									})
								}
							>
								右回りに 120°
							</Button>
						</div>
					</section>
				))}
			</div>
		</section>
	);
}
