import type { ReactNode } from "react";
import { Children, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type {
	Cell,
	Check,
	CheckId,
	CheckStatus,
	ColorChoice,
	Conflict,
	CubeInput,
	Inspection,
} from "../../domain/cube-input/model.ts";
import {
	CELLS,
	CENTER_COLORS,
	CHECK_IDS,
	EDITABLE_CELLS,
	isEditableCell,
} from "../../domain/cube-input/model.ts";
import { SOLVED_FACELETS } from "../../domain/facelet.ts";
import type { FaceName } from "../../domain/move.ts";
import { FACE_NAMES, MOVE_NAMES } from "../../domain/move.ts";
import type { StateSolverInfo } from "../../domain/state-solver.ts";
import type { Display, Layout } from "./display.ts";
import { cellName } from "./labels.ts";
import type { Side, ViewTurn } from "./projection.ts";
import { rhombiOf, SIDES } from "./projection.ts";
import type { SolverScannerScreenProps } from "./screen.tsx";
import { SolverScannerScreen } from "./screen.tsx";
import type { SolveOutcome, SolveRun, SolverSelection } from "./solve.ts";
import type { SolveProps } from "./solve-panel.tsx";

// 判定は呼ばず、親から渡される結果を手で作る。

const isCubeInput = (
	table: Readonly<Record<string, FaceName | null>>,
): table is CubeInput =>
	CELLS.every((cell) =>
		isEditableCell(cell)
			? Object.hasOwn(table, cell)
			: table[cell] === CENTER_COLORS[cell],
	);

/** 中央のほかは未選択で、colors のマスだけに色がある入力状態。 */
const inputOf = (
	colors: Readonly<Partial<Record<Cell, FaceName>>> = {},
): CubeInput => {
	const table = {
		...Object.fromEntries(EDITABLE_CELLS.map((cell) => [cell, null])),
		...colors,
		...CENTER_COLORS,
	};
	if (!isCubeInput(table)) {
		throw new Error("入力状態を作れない");
	}
	return table;
};

const inspectionOf = (
	changes: Readonly<Partial<Record<CheckId, Omit<Check, "id">>>> = {},
	complete = false,
): Inspection => ({
	complete,
	checks: CHECK_IDS.map((id) => ({
		id,
		status: "undetermined",
		conflicts: [],
		...changes[id],
	})),
});
const violated = (...conflicts: readonly Conflict[]): Omit<Check, "id"> => ({
	status: "violated",
	conflicts,
});

const SELECTABLE: readonly ColorChoice[] = FACE_NAMES.map((color) => ({
	color,
	selectable: true,
}));
const UNKNOWN_PIECE: Conflict = {
	kind: "unknown-piece",
	mismatch: "colors",
	cells: [8, 9],
};
/** ほかのマス（U9 と R1）の矛盾のために、どの色も選べない。 */
const ALL_BLOCKED: readonly ColorChoice[] = FACE_NAMES.map((color) => ({
	color,
	selectable: false,
	reasons: [UNKNOWN_PIECE],
}));

/** 何も指定しなければ、一覧を取得する前の解法の欄にする。 */
const solveOf = (change: Partial<SolveProps> = {}): SolveProps => ({
	selection: { kind: "loading" },
	run: { kind: "idle" },
	onChooseSolver: () => {},
	onChooseMaxDepth: () => {},
	onRun: () => {},
	onAbort: () => {},
	...change,
});

const propsOf = (
	change: Partial<SolverScannerScreenProps> = {},
): SolverScannerScreenProps => ({
	input: inputOf(),
	selected: null,
	narrowingEnabled: true,
	choices: [],
	canUndo: false,
	inspection: inspectionOf(),
	facelets: null,
	onSelect: () => {},
	onSetColor: () => {},
	onClearColor: () => {},
	onUndo: () => {},
	onReset: () => {},
	onNarrowingChange: () => {},
	solve: solveOf(),
	...change,
});

const htmlOf = (change: Partial<SolverScannerScreenProps> = {}): string =>
	renderToStaticMarkup(<SolverScannerScreen {...propsOf(change)} />);

/** 画面に出る文字だけを、要素ごとに区切って取り出す。 */
const textOf = (html: string): string => html.replace(/(<[^>]*>)+/g, "|");

const displayOf = (
	layout: Layout,
	front: ViewTurn = 0,
	back: ViewTurn = 0,
): Display => ({ layout, turns: { front, back } });

type DrawnCell = {
	readonly name: string;
	readonly color: string;
	readonly fixed: boolean;
	readonly selected: boolean;
	readonly conflicted: boolean;
	/** <g> の中身。 */
	readonly content: string;
};

/** 図に描いたマスを、描いた順に取り出す。 */
const drawnCells = (html: string): readonly DrawnCell[] =>
	[
		...html.matchAll(
			/<g data-cell="(.*?)" data-color="(.*?)" data-fixed="(.*?)" data-selected="(.*?)" data-conflict="(.*?)">(.*?)<\/g>/g,
		),
	].map(
		([, name = "", color = "", fixed, selected, conflicted, content = ""]) => ({
			name,
			color,
			fixed: fixed === "true",
			selected: selected === "true",
			conflicted: conflicted === "true",
			content,
		}),
	);

const namesOf = (cells: readonly DrawnCell[]): readonly string[] =>
	cells.map(({ name }) => name).toSorted();
const ALL_NAMES = CELLS.map(cellName).toSorted();
const CENTER_NAMES = ["U5", "R5", "F5", "D5", "L5", "B5"];

type Props = Readonly<Record<string, unknown>> & {
	readonly children?: ReactNode;
};
type Element = { readonly type: string; readonly props: Props };

/** 部品は関数だけで書くので、class の部品でないことだけを確かめる。 */
const isFunctionComponent = (
	type: unknown,
): type is (props: Props) => ReactNode => {
	if (typeof type !== "function") {
		return false;
	}
	const prototype: unknown = type.prototype;
	return !(
		typeof prototype === "object" &&
		prototype !== null &&
		"isReactComponent" in prototype
	);
};

/** 部品を呼び出して、HTML の要素だけを取り出す。 */
const elementsOf = (node: ReactNode): readonly Element[] =>
	Children.toArray(node).flatMap((child) => {
		if (!isValidElement<Props>(child)) {
			return [];
		}
		const { type, props } = child;
		if (isFunctionComponent(type)) {
			return elementsOf(type(props));
		}
		const inner = elementsOf(props.children);
		return typeof type === "string" ? [{ type, props }, ...inner] : inner;
	});

const textIn = (node: ReactNode): string =>
	textOf(renderToStaticMarkup(node)).replaceAll("|", "");

/** ボタンか、ラベルの付いたチェックボックスを、名前で選んで押す。 */
const press = (tree: ReactNode, name: string): void => {
	const elements = elementsOf(tree);
	const handlers = [
		...elements
			.filter(({ type }) => type === "button")
			.filter(
				({ props }) => (props["aria-label"] ?? textIn(props.children)) === name,
			)
			.filter(({ props }) => props.disabled !== true)
			.map(({ props }) => props.onClick),
		...elements
			.filter(
				({ type, props }) =>
					type === "label" && textIn(props.children) === name,
			)
			.flatMap(({ props }) => elementsOf(props.children))
			.filter(({ type, props }) => type === "input" && props.disabled !== true)
			.map(({ props }) => props.onChange),
	];
	const [handler] = handlers;
	if (handlers.length !== 1 || typeof handler !== "function") {
		throw new Error(`押せるものが 1 つではない: ${name}（${handlers.length}）`);
	}
	handler();
};

/** ラベルの付いた選択欄を、名前で選んで、値を変える。 */
const choose = (tree: ReactNode, name: string, value: string): void => {
	const handlers = elementsOf(tree)
		.filter(({ type }) => type === "label")
		.filter(({ props }) => textIn(props.children).startsWith(name))
		.flatMap(({ props }) => elementsOf(props.children))
		.filter(({ type, props }) => type === "select" && props.disabled !== true)
		.map(({ props }) => props.onChange);
	const [handler] = handlers;
	if (handlers.length !== 1 || typeof handler !== "function") {
		throw new Error(`選べる欄が 1 つではない: ${name}（${handlers.length}）`);
	}
	handler({ target: { value } });
};

/** 押すものの名前か、選択欄の名前とそこで選ぶ値。 */
type Operation = string | readonly [name: string, value: string];

/**
 * 画面を描画し、operations を順に行った後の HTML を返す。
 * 描画の途中で状態を更新すると、React はその場で描画し直す。これを使い、DOM なしで操作を確かめる。
 */
const htmlAfter = (
	operations: readonly Operation[],
	change: Partial<SolverScannerScreenProps> = {},
): string => {
	const pending = [...operations];
	function Operated() {
		const tree = SolverScannerScreen(propsOf(change));
		const operation = pending.shift();
		if (typeof operation === "string") {
			press(tree, operation);
		} else if (operation !== undefined) {
			choose(tree, ...operation);
		}
		return tree;
	}
	const html = renderToStaticMarkup(<Operated />);
	expect(pending).toStrictEqual([]);
	return html;
};

describe("対角ビュー", () => {
	it("並べて表示すると、54 マスを 1 回ずつ、1 つのひし形で描く", () => {
		const html = htmlOf({ initialDisplay: displayOf("both") });
		const cells = drawnCells(html);
		expect(cells).toHaveLength(54);
		expect(namesOf(cells)).toStrictEqual(ALL_NAMES);
		expect(
			cells.every(({ content }) => content.split("<polygon").length === 2),
		).toBe(true);
		expect(html.split("<polygon")).toHaveLength(55);
	});

	it("表側だけと裏側だけの表示は、27 マスずつで、合わせて 54 マスになる", () => {
		const front = drawnCells(htmlOf({ initialDisplay: displayOf("front") }));
		const back = drawnCells(htmlOf({ initialDisplay: displayOf("back") }));
		expect(front.every(({ name }) => /^[URF]/.test(name))).toBe(true);
		expect(back.every(({ name }) => /^[DLB]/.test(name))).toBe(true);
		expect([front.length, back.length]).toStrictEqual([27, 27]);
		expect(namesOf([...front, ...back])).toStrictEqual(ALL_NAMES);
	});

	it.each([0, 1, 2] as const)(
		"%i 回回しても、描くマスは変わらず、投影した位置に、同じ形のボタンと重ねて描く",
		(turn) => {
			const html = htmlOf({ initialDisplay: displayOf("both", turn, turn) });
			expect(namesOf(drawnCells(html))).toStrictEqual(ALL_NAMES);
			const [originX = 0, originY = 0, width = 0, height = 0] = (
				/viewBox="([^"]*)"/.exec(html)?.[1] ?? ""
			)
				.split(" ")
				.map(Number);
			for (const { cell, corners } of SIDES.flatMap((side: Side) =>
				rhombiOf(side, turn),
			)) {
				const name = cellName(cell);
				const points = (
					new RegExp(`data-cell="${name}".*?points="(.*?)"`).exec(html)?.[1] ??
					""
				)
					.split(" ")
					.map((point) => point.split(",").map(Number));
				corners.forEach(([x, y], index) => {
					expect(points[index]?.[0]).toBeCloseTo(x * 20, 1);
					expect(points[index]?.[1]).toBeCloseTo(y * 20, 1);
				});
				if (!isEditableCell(cell)) {
					continue;
				}
				const style =
					new RegExp(`aria-label="${name} [^>]*style="(.*?)"`).exec(
						html,
					)?.[1] ?? "";
				const [left = 0, top = 0, boxWidth = 0, boxHeight = 0, ...shape] = [
					...style.matchAll(/(-?[\d.]+)%/g),
				].map(([, value]) => Number(value) / 100);
				expect(shape).toHaveLength(8);
				points.forEach(([x = 0, y = 0], index) => {
					const shapeX = shape[2 * index] ?? 0;
					const shapeY = shape[2 * index + 1] ?? 0;
					expect(originX + (left + boxWidth * shapeX) * width).toBeCloseTo(
						x,
						0,
					);
					expect(originY + (top + boxHeight * shapeY) * height).toBeCloseTo(
						y,
						0,
					);
				});
			}
		},
	);

	it("最初は、中央の 6 マスに固定の色と面の文字があり、残りの 48 マスは未選択で、番号を載せる", () => {
		const cells = drawnCells(htmlOf({ initialDisplay: displayOf("both") }));
		const centers = cells.filter(({ fixed }) => fixed);
		expect(
			centers.map(({ name, color, content }) => [
				name,
				color,
				textOf(content),
				/<polygon[^>]*class="[^"]*(fill-[^ "]*)"/.exec(content)?.[1],
				/<text[^>]*class="([^"]*)"/.exec(content)?.[1],
			]),
		).toStrictEqual([
			["U5", "U", "|U|", "fill-white", "fill-slate-900"],
			["R5", "R", "|R|", "fill-red-600", "fill-white"],
			["F5", "F", "|F|", "fill-green-700", "fill-white"],
			["D5", "D", "|D|", "fill-yellow-300", "fill-slate-900"],
			["L5", "L", "|L|", "fill-orange-400", "fill-slate-900"],
			["B5", "B", "|B|", "fill-blue-700", "fill-white"],
		]);
		const others = cells.filter(({ fixed }) => !fixed);
		expect(others).toHaveLength(48);
		expect(
			others.every(
				({ name, color, content }) =>
					color === "none" &&
					textOf(content) === `|${name}|` &&
					content.includes("fill-slate-200"),
			),
		).toBe(true);
	});

	it("中央を除く 48 マスだけが、押せるボタンになる", () => {
		const html = htmlOf({ initialDisplay: displayOf("both") });
		const names = [...html.matchAll(/aria-label="(\w\d) 未選択"/g)].map(
			([, name]) => name,
		);
		expect(names.toSorted()).toStrictEqual(
			ALL_NAMES.filter((name) => !CENTER_NAMES.includes(name)),
		);
	});

	it("色の入ったマスを、その色と色の名前で描く", () => {
		const html = htmlOf({ input: inputOf({ 8: "D", 9: "L" }) });
		const [u9, r1] = ["U9", "R1"].map((name) =>
			drawnCells(html).find((cell) => cell.name === name),
		);
		expect(u9?.color).toBe("D");
		expect(u9?.content).toContain("fill-yellow-300");
		expect(textOf(u9?.content ?? "")).toBe("|黄|");
		expect(r1?.color).toBe("L");
		expect(html).toContain('aria-label="U9 黄"');
		expect(html).toContain('aria-label="R1 橙"');
	});

	it("選択中のマスと、矛盾に該当するマスを、それぞれ別の印と属性で区別する", () => {
		const html = htmlOf({
			selected: 0,
			inspection: inspectionOf({
				"color-count": violated({
					kind: "color-excess",
					color: "U",
					cells: [4, 8],
				}),
				pieces: violated(UNKNOWN_PIECE),
			}),
		});
		const cells = drawnCells(html);
		const pick = (test: (cell: DrawnCell) => boolean) =>
			cells.filter(test).map(({ name }) => name);
		expect(pick(({ selected }) => selected)).toStrictEqual(["U1"]);
		// 選択中の印は、マスの内側に沿う閉じた線である。
		expect(
			pick(({ content }) => /<path d="[^"]*Z"/.test(content)),
		).toStrictEqual(["U1"]);
		expect(pick(({ conflicted }) => conflicted)).toStrictEqual([
			"U5",
			"U9",
			"R1",
		]);
		expect(pick(({ content }) => content.includes("<circle"))).toStrictEqual([
			"U5",
			"U9",
			"R1",
		]);
		expect(html).toContain('aria-label="U1 未選択" aria-pressed="true"');
		expect(html).toContain(
			'aria-label="U9 未選択 矛盾に該当" aria-pressed="false"',
		);
	});

	it("表側、裏側、両方の表示を切り替えられる", () => {
		const lettersAfter = (names: readonly string[]): string =>
			[
				...new Set(
					drawnCells(htmlAfter(names)).map(({ name }) => name.charAt(0)),
				),
			].join("");
		expect(lettersAfter([])).toBe("URF");
		expect(lettersAfter(["裏側"])).toBe("DLB");
		expect(lettersAfter(["裏側", "両方"])).toBe("URFDLB");
		expect(lettersAfter(["両方", "表側"])).toBe("URF");
		expect(htmlAfter(["裏側"])).toMatch(
			/aria-pressed="false"[^>]*>表側<.*aria-pressed="true"[^>]*>裏側<.*aria-pressed="false"[^>]*>両方</,
		);
	});

	it("対角ビューごとに、見えている面を見出しに出す", () => {
		const titledFaces = (names: readonly string[]) =>
			[...htmlAfter(names).matchAll(/<h4[^>]*>(.*?)<\/h4>(.*?)<\/svg>/g)].map(
				([, title, body = ""]) => [
					title,
					[...new Set(drawnCells(body).map(({ name }) => name.charAt(0)))].join(
						"",
					),
				],
			);
		const front = ["表側（U・R・F）", "URF"];
		const back = ["裏側（D・L・B）", "DLB"];
		expect(titledFaces([])).toStrictEqual([front]);
		expect(titledFaces(["裏側"])).toStrictEqual([back]);
		expect(titledFaces(["両方"])).toStrictEqual([front, back]);
	});

	it("表示中の対角ビューを左右に 120° 回せて、持ち方の説明も合わせて変わる", () => {
		const holdAfter = (names: readonly string[]): string | undefined =>
			/中央の色が、(.*?)に見える/.exec(textOf(htmlAfter(names)))?.[1];
		const right = "右回りに 120°";
		const left = "左回りに 120°";
		expect(holdAfter([])).toBe("上は白（U）、右下は赤（R）、左下は緑（F）");
		expect(holdAfter([right])).toBe(
			"上は緑（F）、右下は白（U）、左下は赤（R）",
		);
		expect(holdAfter([left])).toBe("上は赤（R）、右下は緑（F）、左下は白（U）");
		expect(holdAfter([right, left])).toBe(holdAfter([]));
		expect(holdAfter(["裏側"])).toBe(
			"上は黄（D）、右下は青（B）、左下は橙（L）",
		);
		expect(holdAfter(["裏側", right])).toBe(
			"上は橙（L）、右下は黄（D）、左下は青（B）",
		);
		expect(holdAfter(["裏側", left])).toBe(
			"上は青（B）、右下は橙（L）、左下は黄（D）",
		);
		// 裏側を回しても、表側の向きは変わらない。
		expect(holdAfter(["裏側", right, "表側"])).toBe(holdAfter([]));
		expect(holdAfter(["裏側", left, "表側"])).toBe(holdAfter([]));
	});

	it("並べて表示していても、回した側だけが、その向きで描かれる", () => {
		const pointsOf = (html: string, name: string): string | undefined =>
			new RegExp(`data-cell="${name}".*?points="(.*?)"`).exec(html)?.[1];
		const both = (front: ViewTurn, back: ViewTurn): string =>
			htmlOf({ initialDisplay: displayOf("both", front, back) });
		const still = both(0, 0);
		const backTurned = both(0, 1);
		expect(pointsOf(backTurned, "U1")).toBe(pointsOf(still, "U1"));
		expect(pointsOf(backTurned, "D1")).not.toBe(pointsOf(still, "D1"));
		const frontTurned = both(1, 0);
		expect(pointsOf(frontTurned, "U1")).not.toBe(pointsOf(still, "U1"));
		expect(pointsOf(frontTurned, "D1")).toBe(pointsOf(still, "D1"));
		expect(pointsOf(htmlAfter(["右回りに 120°"]), "U1")).toBe(
			pointsOf(frontTurned, "U1"),
		);
	});
});

describe("色の入力", () => {
	/** パレットの 6 つのボタンを、色の名前と、押せるかどうかで表す。 */
	const paletteOf = (html: string): readonly string[] =>
		[...html.matchAll(/<button[^>]*>([白赤緑黄橙青])<\/button>/g)].map(
			([button, name]) => `${name}${button.includes("disabled=") ? "×" : "○"}`,
		);

	it("6 つのボタンを、それぞれの色で塗る", () => {
		const swatches = [
			...htmlOf().matchAll(/ (bg-\S+ text-\S+)">([白赤緑黄橙青])<\/button>/g),
		].map(([, swatch, name]) => [name, swatch]);
		expect(swatches).toStrictEqual([
			["白", "bg-white text-slate-900"],
			["赤", "bg-red-600 text-white"],
			["緑", "bg-green-700 text-white"],
			["黄", "bg-yellow-300 text-slate-900"],
			["橙", "bg-orange-400 text-slate-900"],
			["青", "bg-blue-700 text-white"],
		]);
	});

	it("マスを選ぶまでは、どの色も選べず、理由も出さない", () => {
		const html = htmlOf();
		expect(paletteOf(html)).toStrictEqual([
			"白×",
			"赤×",
			"緑×",
			"黄×",
			"橙×",
			"青×",
		]);
		expect(html).toContain("図のマスを選ぶと、色を入れられる。");
		expect(html).not.toContain("選べない色の理由");
		expect(html).not.toContain("どの色も選べない");
	});

	it("マスを選んでいなければ、判定を受け取っていても、理由を出さない", () => {
		const html = htmlOf({ selected: null, choices: ALL_BLOCKED });
		expect(html).not.toContain("選べない色の理由");
		expect(html).not.toContain("どの色も選べない");
	});

	it("絞り込みの間は、選べない色だけを押せなくし、色ごとの理由をすべて表示する", () => {
		const choices = FACE_NAMES.map((color): ColorChoice => {
			if (color === "U") {
				return {
					color,
					selectable: false,
					reasons: [
						{ kind: "color-excess", color, cells: [0, 1, 4] },
						UNKNOWN_PIECE,
					],
				};
			}
			return color === "B"
				? {
						color,
						selectable: false,
						reasons: [{ kind: "permutation-parity", cells: [] }],
					}
				: { color, selectable: true };
		});
		const html = htmlOf({ selected: 0, choices });
		expect(paletteOf(html)).toStrictEqual([
			"白×",
			"赤○",
			"緑○",
			"黄○",
			"橙○",
			"青×",
		]);
		expect(textOf(html)).toContain(
			"|白|白が 3 枚ある。1 つの色は 9 枚までである。（該当するマス: U1・U2・U5）" +
				"|この色の組み合わせのパーツは存在しない。（該当するマス: U9・R1）" +
				"|青|コーナーとエッジの並びの偶奇が合わない。2 個のパーツだけが入れ替わったような状態で、正しいキューブを回しても作れない。|",
		);
		expect(html).not.toContain("どの色も選べない");
	});

	it("絞り込みを解除している間は、6 色すべてを選べて、理由を出さない", () => {
		const html = htmlOf({
			selected: 0,
			choices: ALL_BLOCKED,
			narrowingEnabled: false,
		});
		expect(paletteOf(html)).toStrictEqual([
			"白○",
			"赤○",
			"緑○",
			"黄○",
			"橙○",
			"青○",
		]);
		expect(html).not.toContain("選べない色の理由");
		expect(html).not.toContain("どの色も選べない");
		expect(html).not.toMatch(/<input[^>]*checked/);
		expect(htmlOf()).toMatch(/<input[^>]*checked/);
	});

	it("選択中のマスの番号と色を示し、今の色のボタンを選ばれた状態にする", () => {
		const html = htmlOf({
			input: inputOf({ 20: "R" }),
			selected: 20,
			choices: SELECTABLE,
		});
		expect(html).toContain("選択中のマス: F3（赤）");
		expect(html).toMatch(/aria-pressed="true"[^>]*>赤<\/button>/);
		expect(html.match(/aria-pressed="true"[^>]*>[白緑黄橙青]</)).toBeNull();
		expect(htmlOf({ selected: 20, choices: SELECTABLE })).toContain(
			"選択中のマス: F3（未選択）",
		);
	});

	it("押した色を、親へ伝える", () => {
		const onSetColor = vi.fn<SolverScannerScreenProps["onSetColor"]>();
		const names = ["白", "赤", "緑", "黄", "橙", "青"];
		for (const name of names) {
			htmlAfter([name], { selected: 0, choices: SELECTABLE, onSetColor });
		}
		expect(onSetColor.mock.calls).toStrictEqual(
			FACE_NAMES.map((color) => [color]),
		);
	});

	it("取り消しは、取り消せる操作があるときに押せる", () => {
		const isDisabled = (html: string) =>
			/<button[^>]*disabled=""[^>]*>取り消し（Undo）</.test(html);
		expect(isDisabled(htmlOf({ canUndo: false }))).toBe(true);
		expect(isDisabled(htmlOf({ canUndo: true }))).toBe(false);
	});

	it("未選択に戻すボタンは、選択中のマスに色があるときに押せる", () => {
		const isDisabled = (html: string) =>
			/<button[^>]*disabled=""[^>]*>未選択に戻す</.test(html);
		const input = inputOf({ 0: "R" });
		expect(isDisabled(htmlOf({ input }))).toBe(true);
		expect(isDisabled(htmlOf({ input, selected: 1 }))).toBe(true);
		expect(isDisabled(htmlOf({ input, selected: 0 }))).toBe(false);
	});
});

describe("6 色すべてを選べないとき", () => {
	const stuck = {
		input: inputOf({ 8: "U", 9: "D", 20: "R" }),
		selected: 20,
		choices: ALL_BLOCKED,
		canUndo: true,
		inspection: inspectionOf({ pieces: violated(UNKNOWN_PIECE) }),
	} satisfies Partial<SolverScannerScreenProps>;

	it("直し方の案内と、色ごとの理由を表示する", () => {
		const html = htmlOf(stuck);
		expect(html).toContain(
			"どの色も選べない。ほかのマスの入力が、すでに矛盾している。",
		);
		expect(textOf(html)).toContain(
			"|次のどれかで直せる。|図か検査結果で、色の違うマスを選んで直す。矛盾に該当するマスがあれば、図に「!」が付く。そこでもどの色も選べなければ、色の違うマスをすべて未選択に戻してから入れ直す。|直前の操作を取り消す。|絞り込みを解除して、色を入れる。|",
		);
		expect(
			textOf(html).split(
				"この色の組み合わせのパーツは存在しない。（該当するマス: U9・R1）",
			),
		).toHaveLength(7);
	});

	it("色と、解法の実行と中止のほかは、どの操作も押せなくならない", () => {
		const disabled = [
			...htmlOf(stuck).matchAll(
				/<(button|input)[^>]*disabled=""[^>]*>([^<]*)/g,
			),
		].map(([, , name]) => name);
		expect(disabled).toStrictEqual([
			...["白", "赤", "緑", "黄", "橙", "青"],
			...["実行", "中止"],
		]);
	});

	it("図のどのマスも選び直せる", () => {
		const onSelect = vi.fn<SolverScannerScreenProps["onSelect"]>();
		const initialDisplay = displayOf("both");
		const names = [
			...htmlOf({ ...stuck, initialDisplay }).matchAll(
				/aria-label="(\w\d [^"]*)"/g,
			),
		].map(([, name = ""]) => name);
		for (const name of names) {
			htmlAfter([name], { ...stuck, initialDisplay, onSelect });
		}
		expect(
			onSelect.mock.calls.map(([cell]) => cell).toSorted((a, b) => a - b),
		).toStrictEqual([...EDITABLE_CELLS]);
	});

	it("検査結果の該当するマスも選べる", () => {
		const onSelect = vi.fn<SolverScannerScreenProps["onSelect"]>();
		htmlAfter(["U9"], { ...stuck, onSelect });
		htmlAfter(["R1"], { ...stuck, onSelect });
		expect(onSelect.mock.calls).toStrictEqual([[8], [9]]);
	});

	it("未選択に戻す、取り消す、初期状態に戻す、絞り込みを切り替える操作を、それぞれ親へ伝える", () => {
		const handlers = {
			onClearColor: vi.fn<SolverScannerScreenProps["onClearColor"]>(),
			onUndo: vi.fn<SolverScannerScreenProps["onUndo"]>(),
			onReset: vi.fn<SolverScannerScreenProps["onReset"]>(),
			onNarrowingChange: vi.fn<SolverScannerScreenProps["onNarrowingChange"]>(),
			onSetColor: vi.fn<SolverScannerScreenProps["onSetColor"]>(),
		};
		const callsAfter = (name: string, narrowingEnabled = true) => {
			vi.clearAllMocks();
			htmlAfter([name], { ...stuck, ...handlers, narrowingEnabled });
			return Object.entries(handlers).flatMap(([key, { mock }]) =>
				mock.calls.map((args) => [key, ...args]),
			);
		};
		const toggle = "矛盾する色を選べないようにする（絞り込み）";
		expect(callsAfter("未選択に戻す")).toStrictEqual([["onClearColor"]]);
		expect(callsAfter("取り消し（Undo）")).toStrictEqual([["onUndo"]]);
		expect(callsAfter("初期状態に戻す")).toStrictEqual([["onReset"]]);
		expect(callsAfter(toggle)).toStrictEqual([["onNarrowingChange", false]]);
		expect(callsAfter(toggle, false)).toStrictEqual([
			["onNarrowingChange", true],
		]);
		expect(callsAfter("赤", false)).toStrictEqual([["onSetColor", "R"]]);
	});
});

describe("図と色の入力の配置", () => {
	/** 図と色の入力の並びを、並びの class、図の欄、色の入力の欄、並びより後に分ける。 */
	const rowOf = (html: string) => {
		const [, className = "", views = "", palette = "", rest = ""] =
			/<div class="([^"]*)"><section aria-labelledby="cube-views-title">(.*)<\/section><section aria-labelledby="palette-title">(.*?)<\/section><\/div>(.*)$/.exec(
				html,
			) ?? [];
		return { classNames: className.split(" "), views, palette, rest };
	};
	const stuck = {
		input: inputOf({ 8: "U", 9: "D", 20: "R" }),
		selected: 20,
		choices: ALL_BLOCKED,
		inspection: inspectionOf({ pieces: violated(UNKNOWN_PIECE) }),
	} satisfies Partial<SolverScannerScreenProps>;

	it.each(["front", "back", "both"] as const)(
		"図の表示が %s のとき、図と色の入力を、画面の幅によらず左右に並べる",
		(layout) => {
			const { classNames, views, palette } = rowOf(
				htmlOf({ initialDisplay: displayOf(layout) }),
			);
			expect(classNames).toContain("grid");
			// 幅の条件（md: など）の付かない列の指定があるので、狭い幅でも縦に積まれない。
			expect(
				classNames.filter((name) => name.startsWith("grid-cols-")),
			).toHaveLength(1);
			expect(drawnCells(views)).toHaveLength(layout === "both" ? 54 : 27);
			expect(drawnCells(palette)).toHaveLength(0);
		},
	);

	it("色の入力の欄には、ボタンと短い案内だけを入れる", () => {
		expect(textOf(rowOf(htmlOf(stuck)).palette)).toBe(
			"|色の入力|白|赤|緑|黄|橙|青|選択中のマス: F3（赤）" +
				"|未選択に戻す|取り消し（Undo）|初期状態に戻す|矛盾する色を選べないようにする（絞り込み）|",
		);
	});

	it("選べないときの案内と理由、検査結果、フェイスレット文字列は、並びの外に、この順で出す", () => {
		const { rest } = rowOf(htmlOf(stuck));
		const positions = [
			"どの色も選べない。",
			"選べない色の理由",
			"検査結果</h3>",
			"フェイスレット文字列</h3>",
		].map((text) => rest.indexOf(text));
		expect(positions).not.toContain(-1);
		expect(positions).toStrictEqual(positions.toSorted((a, b) => a - b));
	});
});

describe("検査結果", () => {
	const resultOf = (html: string): string =>
		/\|検査結果\|(.*)\|フェイスレット文字列\|/.exec(textOf(html))?.[1] ?? "";

	it("5 項目の状態を、受け取ったとおりに、項目の順に出す", () => {
		const status = (value: CheckStatus) => ({ status: value, conflicts: [] });
		expect(
			resultOf(
				htmlOf({
					inspection: inspectionOf({
						"edge-orientation": status("satisfied"),
						"permutation-parity": violated({
							kind: "permutation-parity",
							cells: [],
						}),
					}),
				}),
			),
		).toBe(
			"各色の枚数|未確定|パーツの色の組み合わせと重複|未確定|エッジの向き|問題なし|コーナーの向き|未確定" +
				"|パーツの並び|矛盾あり|コーナーとエッジの並びの偶奇が合わない。2 個のパーツだけが入れ替わったような状態で、正しいキューブを回しても作れない。",
		);
	});

	it("特定のマスに帰せない矛盾は、理由だけを出す", () => {
		const text = resultOf(
			htmlOf({
				inspection: inspectionOf({
					"edge-orientation": violated({ kind: "edge-orientation", cells: [] }),
					"corner-orientation": violated({
						kind: "corner-orientation",
						cells: [],
					}),
				}),
			}),
		);
		expect(text).toContain("|エッジの向き|矛盾あり|エッジの向きの合計が");
		expect(text).toContain("|コーナーの向き|矛盾あり|コーナーの向きの合計が");
		expect(text).not.toContain("該当するマス");
	});

	it("該当するマスがある矛盾は、理由ごとにマスを並べ、中央のマスは選べないものとして出す", () => {
		const html = htmlOf({
			selected: 9,
			inspection: inspectionOf({
				"color-count": violated({
					kind: "color-excess",
					color: "B",
					cells: [45, 49],
				}),
				pieces: violated(UNKNOWN_PIECE, {
					kind: "piece-shortage",
					pieces: [["U", "R"]],
					cells: [5, 10],
				}),
			}),
		});
		expect(resultOf(html)).toContain(
			"各色の枚数|矛盾あり|青が 2 枚ある。1 つの色は 9 枚までである。|該当するマス:|B1|B5（中央）" +
				"|パーツの色の組み合わせと重複|矛盾あり|この色の組み合わせのパーツは存在しない。|該当するマス:|U9|R1" +
				"|エッジ（白・赤）は 1 個しかないのに、2 つ以上の位置に要る。|該当するマス:|U6|R2|",
		);
		expect(html).toMatch(/<button[^>]*aria-pressed="true"[^>]*>R1</);
		expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*>U9</);
		expect(html).not.toMatch(/<button[^>]*>B5/);
	});

	it("該当するマスを選ぶと、そのマスが見える側を表示する", () => {
		const inspection = inspectionOf({
			pieces: violated({
				kind: "unknown-piece",
				mismatch: "order",
				cells: [0, 36, 47],
			}),
		});
		const after = (names: readonly string[]): number =>
			drawnCells(htmlAfter(names, { inspection })).filter(({ name }) =>
				/^[DLB]/.test(name),
			).length;
		expect(after(["L1"])).toBe(27);
		expect(after(["B3"])).toBe(27);
		expect(after(["L1", "U1"])).toBe(0);
	});
});

describe("フェイスレット文字列", () => {
	const outputOf = (html: string): string | undefined =>
		/<output[^>]*>(.*?)<\/output>/.exec(html)?.[1];

	it("確定した文字列を受け取ったときだけ出力する", () => {
		const satisfied = { status: "satisfied", conflicts: [] } as const;
		const inspection = inspectionOf(
			{
				"color-count": satisfied,
				pieces: satisfied,
				"edge-orientation": satisfied,
				"corner-orientation": satisfied,
				"permutation-parity": satisfied,
			},
			true,
		);
		const html = htmlOf({ inspection, facelets: SOLVED_FACELETS });
		expect(outputOf(html)).toBe(SOLVED_FACELETS);
		expect(html).not.toContain("確定できない");
		expect(html).not.toContain("ここに出力する");
	});

	it("入力が終わっていなければ、出力の条件を案内する", () => {
		const html = htmlOf();
		expect(outputOf(html)).toBeUndefined();
		expect(html).toContain(
			"48 マスがすべて埋まり、矛盾がなければ、ここに出力する。",
		);
	});

	it("入力が終わっていても、矛盾があれば出力しない", () => {
		const html = htmlOf({
			inspection: inspectionOf(
				{
					"edge-orientation": violated({ kind: "edge-orientation", cells: [] }),
				},
				true,
			),
		});
		expect(outputOf(html)).toBeUndefined();
		expect(html).toContain("矛盾があるので、確定できない。");
	});
});

describe("解法", () => {
	const SHALLOW: StateSolverInfo = {
		id: "shallow",
		maxDepthLimit: 3,
		defaultMaxDepth: 2,
	};
	const DEEP: StateSolverInfo = {
		id: "deep",
		maxDepthLimit: 12,
		defaultMaxDepth: 9,
	};
	/** 一覧の先頭ではない解法ソルバーを選んでいる。 */
	const READY: SolverSelection = {
		kind: "ready",
		solvers: [SHALLOW, DEEP],
		solver: DEEP,
		maxDepth: 9,
	};
	const LOADING: SolverSelection = { kind: "loading" };
	const UNAVAILABLE: SolverSelection = {
		kind: "failed",
		message: "一覧を読めません",
	};
	const IDLE: SolveRun = { kind: "idle" };
	const RUNNING: SolveRun = { kind: "running" };

	/** 初期状態が確定し、一覧も取得した画面の入力。 */
	const confirmedWith = (
		change: Partial<SolveProps> = {},
	): Partial<SolverScannerScreenProps> => ({
		facelets: SOLVED_FACELETS,
		solve: solveOf({ selection: READY, ...change }),
	});
	/** 一覧は取得したが、初期状態が確定していない画面の入力。 */
	const UNCONFIRMED: Partial<SolverScannerScreenProps> = {
		facelets: null,
		solve: solveOf({ selection: READY }),
	};
	const finished = (outcome: SolveOutcome): SolveRun => ({
		kind: "finished",
		solverId: "used",
		maxDepth: 5,
		outcome,
	});
	const SOLVED = finished({ kind: "solved", solution: Uint8Array.of(0) });

	/** 見出しの id が titleId の区画から、最後までの HTML。 */
	const sectionOf = (html: string, titleId: string): string =>
		html.slice(html.indexOf(`<section aria-labelledby="${titleId}"`));
	const resultOf = (run: SolveRun): string =>
		textOf(
			sectionOf(htmlOf(confirmedWith({ run })), "solve-result-title"),
		).replaceAll("&#x27;", "'");
	const isDisabled = (html: string, name: string): boolean => {
		const button = new RegExp(`<button[^>]*>${name}</button>`).exec(html)?.[0];
		if (button === undefined) {
			throw new Error(`ボタンがない: ${name}`);
		}
		return button.includes('disabled=""');
	};

	describe("解法ソルバーと手数上限の選択", () => {
		it("一覧の順に並べ、渡された解法ソルバーと手数上限を、選んだ状態にする", () => {
			const html = htmlOf(confirmedWith());
			const radios = [
				...html.matchAll(
					/<input type="radio"([^>]*)\/><span[^>]*>(.*?)<\/span>/g,
				),
			].map(([, attributes = "", id]) => [id, attributes.includes("checked")]);
			expect(radios).toStrictEqual([
				["shallow", false],
				["deep", true],
			]);
			expect(html.match(/<option[^>]*selected=""[^>]*>[^<]*/g)).toStrictEqual([
				'<option value="9" selected="">9 手',
			]);
		});

		it.each([SHALLOW, DEEP])(
			"手数上限は、0 から、選んだ解法ソルバーの最大値まで選べる: $maxDepthLimit",
			(solver) => {
				const html = htmlOf(
					confirmedWith({ selection: { ...READY, solver, maxDepth: 0 } }),
				);
				const depths = [...html.matchAll(/<option value="(\d+)"/g)].map(
					([, value]) => Number(value),
				);
				expect(depths).toStrictEqual([
					...new Array(solver.maxDepthLimit + 1).keys(),
				]);
			},
		);

		it("選んだ解法ソルバーと手数上限を、親へ伝える", () => {
			const onChooseSolver = vi.fn<SolveProps["onChooseSolver"]>();
			const onChooseMaxDepth = vi.fn<SolveProps["onChooseMaxDepth"]>();
			const change = confirmedWith({ onChooseSolver, onChooseMaxDepth });
			htmlAfter(["shallow"], change);
			expect(onChooseSolver.mock.calls).toStrictEqual([[SHALLOW]]);
			expect(onChooseMaxDepth).not.toHaveBeenCalled();
			htmlAfter([["手数上限", "12"]], change);
			expect(onChooseMaxDepth.mock.calls).toStrictEqual([[12]]);
			expect(onChooseSolver).toHaveBeenCalledTimes(1);
		});

		it("一覧の取得中と、取得できなかったときを区別して示し、選択の欄を出さない", () => {
			const loading = htmlOf(confirmedWith({ selection: LOADING }));
			const failed = htmlOf(confirmedWith({ selection: UNAVAILABLE }));
			expect(loading).toContain("解法ソルバーの一覧を取得している。");
			expect(loading).not.toContain("取得できなかった");
			expect(textOf(failed)).toContain(
				"|解法ソルバーの一覧を取得できなかった。|一覧を読めません|",
			);
			expect(failed).not.toContain("取得している");
			for (const html of [loading, failed]) {
				expect(html).not.toMatch(/type="radio"|<select/);
			}
		});
	});

	describe("実行と中止", () => {
		const GUIDE = "48 マスがすべて埋まり、矛盾がなければ、実行できる。";

		it.each<[string, Partial<SolverScannerScreenProps>, boolean]>([
			["確定していて、一覧がある", confirmedWith(), true],
			["実行が終わった後", confirmedWith({ run: SOLVED }), true],
			["実行中", confirmedWith({ run: RUNNING }), false],
			["一覧の取得中", confirmedWith({ selection: LOADING }), false],
			["一覧がない", confirmedWith({ selection: UNAVAILABLE }), false],
			["確定していない", UNCONFIRMED, false],
		])("%s: 実行できるか", (_, change, expected) => {
			expect(!isDisabled(htmlOf(change), "実行")).toBe(expected);
		});

		it("確定していないときだけ、実行できる条件を案内する", () => {
			expect(htmlOf(UNCONFIRMED)).toContain(GUIDE);
			expect(htmlOf(confirmedWith())).not.toContain(GUIDE);
		});

		it("実行と、実行中の中止を、親へ伝える", () => {
			const onRun = vi.fn<SolveProps["onRun"]>();
			const onAbort = vi.fn<SolveProps["onAbort"]>();
			htmlAfter(["実行"], confirmedWith({ onRun, onAbort }));
			expect([onRun, onAbort].map(({ mock }) => mock.calls.length)).toEqual([
				1, 0,
			]);
			htmlAfter(["中止"], confirmedWith({ run: RUNNING, onRun, onAbort }));
			expect([onRun, onAbort].map(({ mock }) => mock.calls.length)).toEqual([
				1, 1,
			]);
		});

		it("中止は、実行中だけ押せる", () => {
			const canAbort = (run: SolveRun): boolean =>
				!isDisabled(htmlOf(confirmedWith({ run })), "中止");
			expect([IDLE, RUNNING, SOLVED].map(canAbort)).toStrictEqual([
				false,
				true,
				false,
			]);
		});
	});

	describe("実行中の入力", () => {
		/** 実行中でなければ、色の入力も設定も、すべて変えられる画面。 */
		const editable = (run: SolveRun): string =>
			htmlOf({
				...confirmedWith({ run }),
				input: inputOf({ 0: "R" }),
				selected: 0,
				choices: SELECTABLE,
				canUndo: true,
			});
		/** 操作できるものの名前か、選択欄なら種類。 */
		const enabledIn = (html: string): readonly string[] =>
			[
				...html.matchAll(
					/<(button|input|select)([^>]*)>(?:<span[^>]*>)?([^<]*)/g,
				),
			]
				.filter(([, , attributes = ""]) => !attributes.includes('disabled=""'))
				.map(([, tag = "", , name = ""]) => (tag === "select" ? tag : name));
		const palettePart = (html: string): string =>
			/<section aria-labelledby="palette-title">.*?<\/section>/.exec(
				html,
			)?.[0] ?? "";
		const solvePart = (html: string): string => sectionOf(html, "solve-title");
		const EDITS = [
			...["白", "赤", "緑", "黄", "橙", "青"],
			...["未選択に戻す", "取り消し（Undo）", "初期状態に戻す"],
			"矛盾する色を選べないようにする（絞り込み）",
		];

		it("色の入力を変える操作を、すべて受け付けない", () => {
			const palette = palettePart(editable(RUNNING));
			expect(palette).toContain("解法の実行中は、色の入力を変えられない。");
			expect(enabledIn(palette)).toStrictEqual([]);
		});

		it("設定の変更と重ねての実行を受け付けず、中止だけができる", () => {
			expect(enabledIn(solvePart(editable(RUNNING)))).toStrictEqual(["中止"]);
		});

		it.each([IDLE, SOLVED, finished({ kind: "aborted" })])(
			"実行中でなければ、すべて変えられる: $kind",
			(run) => {
				const html = editable(run);
				expect(enabledIn(palettePart(html))).toStrictEqual(EDITS);
				expect(enabledIn(solvePart(html))).toStrictEqual([
					"shallow",
					"deep",
					"select",
					"実行",
				]);
				expect(html).not.toContain("解法の実行中は");
			},
		);

		it("初期状態を変えない、図の表示の切り替えとマスの選択は、実行中もできる", () => {
			const onSelect = vi.fn<SolverScannerScreenProps["onSelect"]>();
			const html = htmlAfter(["裏側", "D1 未選択"], {
				...confirmedWith({ run: RUNNING }),
				onSelect,
			});
			expect(drawnCells(html)[0]?.name).toMatch(/^[DLB]/);
			expect(onSelect.mock.calls).toStrictEqual([[27]]);
		});
	});

	describe("結果", () => {
		const USED = "|解法ソルバー|used|手数上限|5 手|";

		it("実行する前と実行中は、状態だけを示す", () => {
			expect(resultOf(IDLE)).toBe("|結果|実行すると、ここに結果を出す。|");
			expect(resultOf(RUNNING)).toBe(
				"|結果|実行中。終わるか中止するまで、色の入力と設定は変えられない。|",
			);
		});

		it("解けたら、使った設定、総手数、持ち方、1 手ずつの一覧、1 行の表記を示す", () => {
			// R U2 F'
			const solution = Uint8Array.of(3, 1, 8);
			expect(resultOf(finished({ kind: "solved", solution }))).toBe(
				"|結果|3 手で解けた。" +
					`${USED}総手数（HTM）|3 手` +
					"|中央が白（U）の面を上、緑（F）の面を手前にして持つ。手順の途中で持ち替えない。" +
					"|時計回りと反時計回りは、回す面を外側から正面に見たときの向きである。" +
					"|順番|回転記号|回す面|向きと角度" +
					"|1|R|R| 赤|時計回りに 90°" +
					"|2|U2|U| 白|180°" +
					"|3|F'|F| 緑|反時計回りに 90°" +
					"|1 行の表記|R U2 F'|",
			);
		});

		it("18 種の回転を、1 手に 1 行ずつ、列の順に並べる", () => {
			const solution = Uint8Array.from(MOVE_NAMES.keys()).toReversed();
			const run = finished({ kind: "solved", solution });
			const rows = [
				...htmlOf(confirmedWith({ run })).matchAll(/<tr [^>]*><td.*?<\/tr>/g),
			].map(([row]) => textOf(row).replaceAll("&#x27;", "'").split("|"));
			expect(rows.map(([, order]) => Number(order))).toStrictEqual(
				[...MOVE_NAMES.keys()].map((index) => index + 1),
			);
			expect(rows.map(([, , name]) => name)).toStrictEqual(
				MOVE_NAMES.toReversed(),
			);
			expect(resultOf(run)).toContain(`|${MOVE_NAMES.toReversed().join(" ")}|`);
		});

		it("0 手なら、すでに完成していて回す手がないことを示し、手順を出さない", () => {
			const solution = new Uint8Array(0);
			expect(resultOf(finished({ kind: "solved", solution }))).toBe(
				`|結果|すでに完成していて、回す手がない。${USED}総手数（HTM）|0 手|`,
			);
		});

		it.each<[SolveOutcome, string]>([
			[{ kind: "not-found" }, "|手数上限の 5 手までに、解が見つからなかった。"],
			[
				{ kind: "invalid-input" },
				"|入力が不正である。正しいキューブを回しても作れない状態だと、解法ソルバーが判定した。",
			],
			[
				{ kind: "solver-failed", message: "計算できません" },
				"|解法ソルバーが例外を投げた。|計算できません",
			],
			[
				{ kind: "failed", message: "応答がありません" },
				"|解法を実行できなかった。|応答がありません",
			],
			[{ kind: "aborted" }, "|中止した。"],
		])("そのほかの終わり方を、互いに区別して示す: $0.kind", (outcome, text) => {
			expect(resultOf(finished(outcome))).toBe(`|結果${text}${USED}`);
		});
	});
});

it("画面の全体は、ビューの題名を見出しに持つ 1 つの区画である", () => {
	expect(htmlOf()).toMatch(
		/^<section aria-labelledby="solver-scanner-title"><h2 id="solver-scanner-title"[^>]*>3D Solver &amp; Scanner<\/h2>/,
	);
});
