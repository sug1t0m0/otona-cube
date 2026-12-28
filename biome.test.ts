import { spawnSync } from "node:child_process";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, it } from "vitest";

// 本物の設定で、規約に反する構文を拒み、認める構文を通すことを確かめる。

const BIOME = fileURLToPath(
	new URL("./node_modules/@biomejs/biome/bin/biome", import.meta.url),
);

let root: string;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), "biome-test-"));
	for (const name of [
		"biome.json",
		"no-empty-reexport.grit",
		"no-type-assertion.grit",
		"no-class.grit",
	]) {
		await cp(fileURLToPath(new URL(name, import.meta.url)), join(root, name));
	}
});

afterAll(() => rm(root, { recursive: true, force: true }));

async function lint(code: string) {
	const file = join(root, "protocol.ts");
	await writeFile(file, code);
	const { status, stdout, stderr } = spawnSync(
		process.execPath,
		[BIOME, "ci", "--error-on-warnings", file],
		{ cwd: root, encoding: "utf8" },
	);
	return { passed: status === 0, output: stdout + stderr };
}

// dependency-cruiser は、インラインの `type` 修飾や空の import・export も「型のみ」と判定する。
// これらは実行時の import として残るので、文単位で書くことを Biome で強制し、B-52 を補う。

it.each([
	['import type { Value } from "./to.ts";\n\nexport const value: Value = 1;\n'],
	['export type { Value } from "./to.ts";\n'],
])("文単位の型 import は通る: %s", async (code) => {
	expect(await lint(code)).toMatchObject({ passed: true });
});

it.each([
	[
		"useImportType",
		'import { type Value } from "./to.ts";\n\nexport const value: Value = 1;\n',
	],
	[
		"useImportType",
		'import { type Value, value } from "./to.ts";\n\nexport const copy: Value = value;\n',
	],
	["useExportType", 'export { type Value } from "./to.ts";\n'],
	["noUnusedImports", 'import {} from "./to.ts";\n'],
	["空の再エクスポート", 'export {} from "./to.ts";\n'],
	["空の再エクスポート", 'export {} from "./to.ts" with { type: "json" };\n'],
])("%s が拒否する: %s", async (rule, code) => {
	const { passed, output } = await lint(code);
	expect(passed).toBe(false);
	expect(output).toContain(rule);
});

// 実装スタイル（docs/coding-style.md）のうち、構文だけで判定できるもの。

it.each([
	["as const", 'export const faces = ["U", "R"] as const;\n'],
	["satisfies", "export const point = { x: 1 } satisfies { x: number };\n"],
	[
		"import の別名",
		'import { a as b } from "./to.ts";\n\nexport const copy = b;\n',
	],
	[
		"名前空間の import",
		'import * as to from "./to.ts";\n\nexport const copy = to.a;\n',
	],
	["export の別名", 'export { a as b } from "./to.ts";\n'],
	[
		"型のキーの付け替え",
		"export type Renamed<T> = { [K in keyof T as Uppercase<string & K>]: T[K] };\n",
	],
	[
		"const の関数",
		"export const double = (value: number): number => value * 2;\n",
	],
	[
		"再代入する let",
		"let count = 0;\ncount += 1;\nexport const total = count;\n",
	],
])("実装スタイルで認める構文は通る: %s", async (_name, code) => {
	expect(await lint(code)).toMatchObject({ passed: true });
});

it.each([
	["noExplicitAny", "any", "export const same = (value: any) => value;\n"],
	["noNonNullAssertion", "x!", "export const copy = value!;\n"],
	["noNonNullAssertion", "x!.y", "export const copy = value!.x;\n"],
	["useConst", "再代入しない let", "let a = 1;\nexport const b = a;\n"],
	["noVar", "var", "var a = 1;\nexport const b = a;\n"],
	[
		"型アサーションは使わない",
		"x as T",
		"export const copy = value as Value;\n",
	],
	[
		"型アサーションは使わない",
		"名前に const を含む型への as",
		"export const copy = value as constant;\n",
	],
	[
		"型アサーションは使わない",
		"const で始まる型への as",
		"export const copy = value as const_t;\n",
	],
	[
		"型アサーションは使わない",
		"const で終わる型への as",
		"export const copy = value as Tconst;\n",
	],
	["型アサーションは使わない", "<T>x", "export const copy = <Value>value;\n"],
	["型アサーションは使わない", "(x as T) = y", "(value as Value) = 1;\n"],
	["型アサーションは使わない", "(<T>x) = y", "(<Value>value) = 1;\n"],
	["class は使わない", "class 宣言", "export class Cube {}\n"],
	["class は使わない", "class 式", "export const Cube = class {};\n"],
	["class は使わない", "既定の export の class", "export default class {}\n"],
])("%s が拒否する: %s", async (rule, _name, code) => {
	const { passed, output } = await lint(code);
	expect(passed).toBe(false);
	expect(output).toContain(rule);
});
