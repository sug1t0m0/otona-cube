import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { App } from "./app.tsx";

it("最初は Benchmark Lab を表示し、3D Solver & Scanner を隠しておく", () => {
	const html = renderToStaticMarkup(<App />);
	expect(html).toMatch(/<div><section aria-labelledby="benchmark-lab-title"/);
	expect(html).toMatch(
		/<div hidden=""><section aria-labelledby="solver-scanner-title"/,
	);
	expect(html).toMatch(/aria-pressed="true"[^>]*>Benchmark Lab</);
	expect(html).toMatch(/aria-pressed="false"[^>]*>3D Solver &amp; Scanner</);
});
