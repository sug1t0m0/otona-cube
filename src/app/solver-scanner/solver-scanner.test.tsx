import type { ReactElement, ReactNode } from "react";
import { Children, cloneElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EDITABLE_CELLS } from "../../domain/cube-input/model.ts";
import { isFaceletString, SOLVED_FACELETS } from "../../domain/facelet.ts";
import { FACE_NAMES } from "../../domain/move.ts";
import { ROTATION_VECTORS } from "../../domain/vectors.ts";
import { App } from "../app.tsx";
import type { ViewId } from "../views.ts";
import { VIEWS } from "../views.ts";
import { SolverScanner } from "./solver-scanner.tsx";
import type { SolverScannerAction, SolverScannerState } from "./state.ts";
import { INITIAL_STATE, reduce } from "./state.ts";

type Props = Readonly<Record<string, unknown>> & {
	readonly children?: ReactNode;
};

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

/** 部品をすべて呼び出し、HTML の要素だけの木にする。部品の状態は、呼び出した側の部品が持つ。 */
const expand = (node: ReactNode): ReactNode =>
	Children.map(node, (child) => {
		if (!isValidElement<Props>(child)) {
			return child;
		}
		const { type, props } = child;
		if (isFunctionComponent(type)) {
			return expand(type(props));
		}
		return props.children === undefined
			? child
			: cloneElement(child, {}, expand(props.children));
	});

const textOf = (html: string): string =>
	html.replace(/<[^>]*>/g, "").replaceAll("&amp;", "&");
const textIn = (node: ReactNode): string => textOf(renderToStaticMarkup(node));

type Control = { readonly name: unknown; readonly press: unknown };

/** ラベルの文字。選択欄の選択肢は含めない。 */
const labelOf = (children: ReactNode): string =>
	textIn(
		Children.toArray(children).filter(
			(child) => !(isValidElement(child) && child.type === "select"),
		),
	);

/** 押せるボタンと、ラベルの付いた入力欄と選択欄。無効なものは含めない。 */
const controlsIn = (node: ReactNode): readonly Control[] =>
	Children.toArray(node).flatMap((child) => {
		if (!isValidElement<Props>(child)) {
			return [];
		}
		const { type, props } = child;
		if (props.disabled === true) {
			return [];
		}
		if (type === "button") {
			const name = props["aria-label"] ?? textIn(props.children);
			return [{ name, press: props.onClick }];
		}
		if (type === "input" || type === "select") {
			return [{ name: null, press: props.onChange }];
		}
		const inner = controlsIn(props.children);
		return type === "label"
			? inner.map(({ press }) => ({ name: labelOf(props.children), press }))
			: inner;
	});

/** value は、選択欄で選ぶ値。 */
const press = (tree: ReactNode, name: string, value?: string): void => {
	const found = controlsIn(tree).filter((control) => control.name === name);
	const handler = found[0]?.press;
	if (found.length !== 1 || typeof handler !== "function") {
		throw new Error(`押せるものが 1 つではない: ${name}（${found.length}）`);
	}
	if (value === undefined) {
		handler();
	} else {
		handler({ target: { value } });
	}
};

/** 押すものの名前か、選択欄の名前とそこで選ぶ値。 */
type Operation = string | readonly [name: string, value: string];

/**
 * 画面を描画し、operations を順に行った後の HTML を返す。
 * 描画の途中で状態を更新すると、React はその場で描画し直す。これを使い、DOM なしで操作を確かめる。
 */
const htmlAfter = (
	screen: ReactElement,
	operations: readonly Operation[],
): string => {
	const pending = [...operations];
	function Operated() {
		const tree = expand(screen);
		const operation = pending.shift();
		if (typeof operation === "string") {
			press(tree, operation);
		} else if (operation !== undefined) {
			press(tree, ...operation);
		}
		return tree;
	}
	const html = renderToStaticMarkup(<Operated />);
	expect(pending).toStrictEqual([]);
	return html;
};

const stateAfter = (
	actions: readonly SolverScannerAction[],
): SolverScannerState => actions.reduce(reduce, INITIAL_STATE);

/** 文字列のとおりに全マスを入力した状態。矛盾も入れられるよう、絞り込みを解除して入れる。 */
const stateOf = (facelets: string): SolverScannerState =>
	stateAfter([
		{ kind: "narrowing-changed", enabled: false },
		...EDITABLE_CELLS.flatMap((cell) =>
			FACE_NAMES.filter((name) => name === facelets.charAt(cell)).flatMap(
				(color): readonly SolverScannerAction[] => [
					{ kind: "cell-selected", cell },
					{ kind: "color-set", color },
				],
			),
		),
		{ kind: "narrowing-changed", enabled: true },
	]);

/** 確定した初期状態で、一覧の先頭ではない解法ソルバーを既定にした応答が届いた状態。 */
const READY: SolverScannerState = reduce(stateOf(SOLVED_FACELETS), {
	kind: "solvers-loaded",
	solvers: [
		{ id: "shallow", maxDepthLimit: 3, defaultMaxDepth: 2 },
		{ id: "deep", maxDepthLimit: 12, defaultMaxDepth: 9 },
	],
	defaultSolverId: "deep",
});

const TOGGLE = "矛盾する色を選べないようにする（絞り込み）";
const UNDO = "取り消し（Undo）";
const RESET = "初期状態に戻す";
const CLEAR = "未選択に戻す";

/** 押せない色の名前。 */
const blockedColors = (html: string): string =>
	[...html.matchAll(/<button[^>]*disabled=""[^>]*>([白赤緑黄橙青])<\/button>/g)]
		.map(([, name]) => name)
		.join("");
const isDisabled = (html: string, name: string): boolean =>
	new RegExp(`<button[^>]*disabled=""[^>]*>${name}</button>`).test(html);
const outputOf = (html: string): string | undefined =>
	/<output[^>]*>(.*?)<\/output>/.exec(html)?.[1];

describe("SolverScanner", () => {
	it("画面部品をそのまま返し、最初は、何も選んでいない未選択の入力を渡す", () => {
		const html = renderToStaticMarkup(<SolverScanner />);
		expect(html).toMatch(
			/^<section aria-labelledby="solver-scanner-title">.*<\/section>$/,
		);
		expect(html.match(/aria-label="\w\d 未選択"/g)).toHaveLength(24);
		expect(html).toContain("図のマスを選ぶと、色を入れられる。");
		expect(html).toMatch(/<input[^>]*checked/);
		expect(isDisabled(html, UNDO)).toBe(true);
		expect(html.match(/未確定/g)).toHaveLength(5);
		expect(outputOf(html)).toBeUndefined();
	});

	it("マスを選んで色を入れ、未選択に戻し、それぞれを取り消せる", () => {
		const shownAfter = (names: readonly string[]): string | undefined =>
			/選択中のマス: ([^<]*)/.exec(htmlAfter(<SolverScanner />, names))?.[1];
		const paint = ["F3 未選択", "赤"];
		expect(shownAfter(["F3 未選択"])).toBe("F3（未選択）");
		expect(shownAfter(paint)).toBe("F3（赤）");
		expect(shownAfter([...paint, CLEAR])).toBe("F3（未選択）");
		expect(shownAfter([...paint, CLEAR, UNDO])).toBe("F3（赤）");
		expect(shownAfter([...paint, CLEAR, UNDO, UNDO])).toBe("F3（未選択）");
	});

	it("取り消せる操作があるときだけ、取り消しを押せる", () => {
		const canUndoAfter = (names: readonly string[]): boolean =>
			!isDisabled(htmlAfter(<SolverScanner />, names), UNDO);
		expect(canUndoAfter(["F3 未選択"])).toBe(false);
		expect(canUndoAfter(["F3 未選択", "赤"])).toBe(true);
		expect(canUndoAfter(["F3 未選択", "赤", UNDO])).toBe(false);
		// 入力が変わらない操作は、履歴に積まない。
		expect(canUndoAfter(["F3 未選択", "赤", "赤", UNDO])).toBe(false);
		expect(canUndoAfter([RESET])).toBe(false);
	});

	it("初期状態に戻し、それを取り消せる", () => {
		const paint = ["U9 未選択", "白", "R1 未選択", "赤"];
		const reset = htmlAfter(<SolverScanner />, [...paint, RESET]);
		expect(reset).toContain('aria-label="U9 未選択"');
		expect(reset).toContain('aria-label="R1 未選択"');
		const undone = htmlAfter(<SolverScanner />, [...paint, RESET, UNDO]);
		expect(undone).toContain('aria-label="U9 白"');
		expect(undone).toContain('aria-label="R1 赤"');
	});

	it("絞り込みの結果を画面に渡し、解除と有効を切り替えられる", () => {
		const names = ["U9 未選択", "白", "R1 未選択"];
		const narrowed = htmlAfter(<SolverScanner />, names);
		expect(blockedColors(narrowed)).toBe("白黄");
		expect(narrowed).toContain("選べない色の理由");
		const released = htmlAfter(<SolverScanner />, [...names, TOGGLE]);
		expect(blockedColors(released)).toBe("");
		expect(released).not.toContain("選べない色の理由");
		expect(released).not.toMatch(/<input[^>]*checked/);
		const again = htmlAfter(<SolverScanner />, [...names, TOGGLE, TOGGLE]);
		expect(blockedColors(again)).toBe("白黄");
	});

	it("入力の途中でも検査の結果を出し、6 色とも選べないマスから直せる", () => {
		const names = [
			TOGGLE,
			"U9 未選択",
			"白",
			"R1 未選択",
			"黄",
			TOGGLE,
			"F3 未選択",
		];
		const stuck = htmlAfter(<SolverScanner />, names);
		expect(stuck).toContain("矛盾あり");
		expect(blockedColors(stuck)).toBe("白赤緑黄橙青");
		// R1 は、検査の結果のボタンから選ぶ。
		const fixed = htmlAfter(<SolverScanner />, [
			...names,
			"R1",
			CLEAR,
			"F3 未選択",
		]);
		expect(fixed).not.toContain("矛盾あり");
		expect(blockedColors(fixed)).toBe("白黄");
	});

	it.each(ROTATION_VECTORS)(
		"正しい状態を入力し終えると、同じ文字列を出力する: $scramble",
		({ facelets }) => {
			const html = renderToStaticMarkup(
				<SolverScanner initialState={stateOf(facelets)} />,
			);
			expect(outputOf(html)).toBe(facelets);
			expect(isFaceletString(outputOf(html) ?? "")).toBe(true);
			expect(html.match(/問題なし/g)).toHaveLength(5);
		},
	);

	it("48 マスが埋まっていても、矛盾があれば出力しない", () => {
		// 完成状態から、UR のエッジ（U6 と R2）だけを裏返す。
		const flipped = "UUUUURUUURURRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB";
		const html = renderToStaticMarkup(
			<SolverScanner initialState={stateOf(flipped)} />,
		);
		expect(outputOf(html)).toBeUndefined();
		expect(html).toContain("エッジの向きの合計が合わない。");
		expect(html).toContain("矛盾があるので、確定できない。");
	});
});

describe("解法", () => {
	const after = (operations: readonly Operation[], initialState = READY) =>
		htmlAfter(<SolverScanner initialState={initialState} />, operations);
	/** 選んでいる解法ソルバーと手数上限。 */
	const selectionOf = (html: string): readonly (string | undefined)[] => [
		/<input type="radio"[^>]*checked=""[^>]*\/><span[^>]*>(.*?)</.exec(
			html,
		)?.[1],
		/<option[^>]*selected=""[^>]*>(.*?)</.exec(html)?.[1],
	];
	const resultOf = (html: string): string =>
		textOf(html.slice(html.indexOf('id="solve-result-title"'))).replace(
			/^.*?結果/,
			"",
		);

	it("一覧が届くまでは、取得していることを示し、実行できない", () => {
		const html = after([], stateOf(SOLVED_FACELETS));
		expect(html).toContain("解法ソルバーの一覧を取得している。");
		expect(isDisabled(html, "実行")).toBe(true);
	});

	it("最初は、応答が示す既定の解法ソルバーと、その既定値を選んでいる", () => {
		expect(selectionOf(after([]))).toStrictEqual(["deep", "9 手"]);
	});

	it("手数上限と解法ソルバーを選べて、選び直すと、手数上限が既定値になる", () => {
		expect(selectionOf(after([["手数上限", "12"]]))).toStrictEqual([
			"deep",
			"12 手",
		]);
		expect(selectionOf(after([["手数上限", "12"], "shallow"]))).toStrictEqual([
			"shallow",
			"2 手",
		]);
	});

	it("初期状態が確定しているときだけ、実行できる", () => {
		expect(isDisabled(after([]), "実行")).toBe(false);
		expect(isDisabled(after([CLEAR]), "実行")).toBe(true);
	});

	it("実行すると実行中になり、できる操作は、マスの選択、図の表示の切り替え、中止だけになる", () => {
		const html = after(["実行"]);
		expect(resultOf(html)).toMatch(/^実行中。/);
		const enabled = [
			...html.matchAll(/<(?:button|input|select)([^>]*)>([^<]*)/g),
		]
			.filter(
				([, attributes = ""]) =>
					!/disabled=""|aria-label="\w\d /.test(attributes),
			)
			.map(([, , name]) => name);
		expect(enabled).toStrictEqual([
			...["表側", "裏側", "両方"],
			...["左回りに 120°", "右回りに 120°"],
			"中止",
		]);
		expect(after(["実行", "U1 白"])).toContain('aria-label="U1 白"');
	});

	it("中止すると、使った設定とともに中止を示し、もう一度実行できる", () => {
		const html = after([["手数上限", "4"], "実行", "中止"]);
		expect(resultOf(html)).toBe("中止した。解法ソルバーdeep手数上限4 手");
		expect(isDisabled(html, "実行")).toBe(false);
		expect(resultOf(after(["実行", "中止", "実行"]))).toMatch(/^実行中。/);
	});

	it("終わり方を画面に渡し、初期状態が変わったら消す", () => {
		const solved = [
			{ kind: "solve-started" },
			{
				kind: "solve-ended",
				outcome: { kind: "solved", solution: Uint8Array.of(3, 1) },
			},
		] as const satisfies readonly SolverScannerAction[];
		const state = solved.reduce<SolverScannerState>(reduce, READY);
		expect(resultOf(after([], state))).toMatch(/^2 手で解けた。.*R U2$/);
		expect(resultOf(after([TOGGLE, "shallow"], state))).toMatch(
			/^2 手で解けた。解法ソルバーdeep手数上限9 手/,
		);
		expect(resultOf(after([CLEAR], state))).toBe(
			"実行すると、ここに結果を出す。",
		);
	});
});

describe("ビューの切り替え", () => {
	const viewButton = (id: ViewId): string =>
		VIEWS.filter((view) => view.id === id)
			.map(({ label, phase }) => `${label}${phase}`)
			.join("");
	const TO_LAB = viewButton("benchmark-lab");
	const TO_SOLVER = viewButton("solver-scanner");

	/** 表示しているビューの、見出しの id。 */
	const shownViews = (html: string): readonly (string | undefined)[] =>
		[...html.matchAll(/<div><section aria-labelledby="(.*?)"/g)].map(
			([, id]) => id,
		);
	const hiddenViews = (html: string): readonly (string | undefined)[] =>
		[...html.matchAll(/<div hidden=""><section aria-labelledby="(.*?)"/g)].map(
			([, id]) => id,
		);

	it("別のビューへ切り替えて戻っても、入力、選択、履歴、絞り込み、表示する側が残る", () => {
		const names = [TO_SOLVER, "F3 未選択", "赤", "裏側", "D7 未選択", TOGGLE];
		const before = htmlAfter(<App />, names);
		const away = htmlAfter(<App />, [...names, TO_LAB]);
		const back = htmlAfter(<App />, [...names, TO_LAB, TO_SOLVER]);
		expect(shownViews(away)).toStrictEqual(["benchmark-lab-title"]);
		expect(hiddenViews(away)).toStrictEqual(["solver-scanner-title"]);
		expect(shownViews(back)).toStrictEqual(["solver-scanner-title"]);
		expect(back).toBe(before);
		expect(back).toContain("選択中のマス: D7（未選択）");
		expect(htmlAfter(<App />, [...names, TO_LAB, TO_SOLVER, "表側"])).toContain(
			'aria-label="F3 赤"',
		);
	});

	it("別のビューへ切り替えて戻っても、実行中の解法と、その結果が残る", () => {
		/** 3D Solver & Scanner を READY から始める App。 */
		const startReady = (node: ReactNode): ReactNode =>
			Children.map(node, (child) => {
				if (!isValidElement<Props>(child)) {
					return child;
				}
				if (child.type === SolverScanner) {
					return cloneElement(child, { initialState: READY });
				}
				return child.props.children === undefined
					? child
					: cloneElement(child, {}, startReady(child.props.children));
			});
		const ReadyApp = () => startReady(App());
		const after = (operations: readonly Operation[]) =>
			htmlAfter(<ReadyApp />, [TO_SOLVER, ...operations]);
		const running = after(["実行", TO_LAB, TO_SOLVER]);
		expect(running).toBe(after(["実行"]));
		expect(running).toContain("実行中。");
		const aborted = after(["実行", TO_LAB, TO_SOLVER, "中止", TO_LAB]);
		expect(hiddenViews(aborted)).toStrictEqual(["solver-scanner-title"]);
		expect(aborted).toContain("中止した。");
		expect(after(["実行", "中止", TO_LAB, TO_SOLVER])).toBe(
			after(["実行", "中止"]),
		);
	});

	it("切り替えても、どちらのビューも同じ位置に描いたままにするので、両方の状態が残る", () => {
		/** 部品を置いた位置。位置、部品、key が同じなら、React は部品の状態を保つ。 */
		const placesIn = (node: ReactNode, path = ""): readonly string[] =>
			Children.toArray(node).flatMap((child) => {
				if (!isValidElement<Props>(child)) {
					return [];
				}
				const { type, props, key } = child;
				return isFunctionComponent(type)
					? [`${path}/${key}:${type.name}`]
					: placesIn(props.children, `${path}/${key}:${type}`);
			});
		const places: (readonly string[])[] = [];
		const pending = [TO_SOLVER, TO_LAB];
		function Switched() {
			const tree = App();
			places.push(placesIn(tree));
			const name = pending.shift();
			if (name !== undefined) {
				press(tree, name);
			}
			return tree;
		}
		renderToStaticMarkup(<Switched />);
		const [first] = places;
		expect(first?.map((place) => place.split(":").at(-1))).toStrictEqual([
			"BenchmarkLab",
			"SolverScanner",
		]);
		expect(places).toStrictEqual([first, first, first]);
	});
});
