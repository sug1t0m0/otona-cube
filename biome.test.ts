import { spawnSync } from "node:child_process";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, it } from "vitest";

// dependency-cruiser は、インラインの `type` 修飾や空の import・export も「型のみ」と判定する。
// これらは実行時の import として残るので、文単位で書くことを Biome で強制し、B-52 を補う。

const BIOME = fileURLToPath(
	new URL("./node_modules/@biomejs/biome/bin/biome", import.meta.url),
);

let root: string;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), "biome-test-"));
	for (const name of ["biome.json", "no-empty-reexport.grit"]) {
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
