import { readFile } from "node:fs/promises";
import { resolveConfig } from "vite";
import { expect, it } from "vitest";

/** `public/_headers` の `/*` ブロックを、ヘッダ名と値の対応に変換する。 */
async function readProductionHeaders() {
	const text = await readFile(
		new URL("./public/_headers", import.meta.url),
		"utf8",
	);
	const [path, ...lines] = text.trimEnd().split("\n");
	expect(path).toBe("/*");
	return Object.fromEntries(
		lines.map((line) => {
			const [name = "", value = ""] = line.trim().split(": ");
			return [name, value];
		}),
	);
}

it("開発サーバーとプレビューサーバーは、本番と同じヘッダを返す", async () => {
	const production = await readProductionHeaders();
	expect(production).toEqual({
		"Cross-Origin-Opener-Policy": "same-origin",
		"Cross-Origin-Embedder-Policy": "require-corp",
		"X-Content-Type-Options": "nosniff",
	});

	const config = await resolveConfig({}, "serve");
	expect(config.server.headers).toEqual(production);
	expect(config.preview.headers).toEqual(production);
});

it("本番ビルドは、ソースマップを出力する", async () => {
	const config = await resolveConfig({}, "build", "production");
	expect(config.build.sourcemap).toBe(true);
});
