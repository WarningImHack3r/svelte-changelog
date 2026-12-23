import { defineConfig } from "oxfmt";

export default defineConfig({
	useTabs: true,
	trailingComma: "none",
	arrowParens: "avoid",
	svelte: true,
	sortTailwindcss: {
		stylesheet: "./src/app.css"
	},
	sortImports: {
		newlinesBetween: false,
		customGroups: [
			{ groupName: "svelte", elementNamePattern: ["svelte"] },
			{ groupName: "svelte-subpaths", elementNamePattern: ["svelte/**"] },
			{
				groupName: "sveltekit",
				elementNamePattern: ["@sveltejs/kit", "@sveltejs/kit/**"]
			},
			{ groupName: "sveltejs", elementNamePattern: ["@sveltejs/**"] },
			{ groupName: "kit-virtual", elementNamePattern: ["$app/**", "$env/**"] },
			{ groupName: "ui", elementNamePattern: ["#lib/components/ui/**"] },
			{ groupName: "components", elementNamePattern: ["#lib/components/**"] },
			{ groupName: "lib", elementNamePattern: ["#lib/**"] }
		],
		groups: [
			"svelte",
			"svelte-subpaths",
			"sveltekit",
			"sveltejs",
			"kit-virtual",
			["builtin", "external"],
			"lib",
			"ui",
			"components",
			["parent", "sibling", "index"]
		]
	},
	ignorePatterns: [
		"node_modules",
		"/build",
		"/.svelte-kit",
		"/package",
		"/src/lib/components/ui",
		"/src/lib/utils.ts",
		".env",
		".env.*",
		"!.env.example",
		"pnpm-lock.yaml"
	]
});
