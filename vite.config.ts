import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// 本番の public/_headers と同じ値にする。一致は vite.config.test.ts で確かめる。
const headers = {
	"Cross-Origin-Opener-Policy": "same-origin",
	"Cross-Origin-Embedder-Policy": "require-corp",
	"X-Content-Type-Options": "nosniff",
};

export default defineConfig({
	plugins: [react(), tailwindcss()],
	server: { headers },
	preview: { headers },
	test: {
		include: ["*.test.ts", "src/**/*.test.{ts,tsx}"],
	},
});
