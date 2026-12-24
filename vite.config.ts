import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const config = defineConfig({
	optimizeDeps: { include: ["leaflet"] },
	// Prebundling would skip the box2d-worker-runtime transform in dev.
	environments: { ssr: { optimizeDeps: { exclude: ["box2d-wasm"] } } },
	resolve: { tsconfigPaths: true },
	plugins: [
		{
			name: "box2d-worker-runtime",
			enforce: "pre",
			transform(code, id) {
				// Emscripten otherwise selects its Node loader under Workers nodejs_compat.
				// The dev server adds a version query to the id.
				if (id.split("?")[0].endsWith("/box2d-wasm/dist/es/Box2D.js"))
					return code.replaceAll("typeof process", '"undefined"');
			},
		},
		cloudflare({ viteEnvironment: { name: "ssr" } }),
		tailwindcss(),
		tanstackStart(),
		viteReact(),
	],
});

export default config;
