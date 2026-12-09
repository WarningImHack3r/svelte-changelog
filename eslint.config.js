import { loadConfig } from "@sveltejs/load-config";
import e18e from "@e18e/eslint-plugin";
import eslint from "@eslint/js";
import stylistic from "@stylistic/eslint-plugin";
import prettierConfig from "eslint-config-prettier/flat";
import svelte from "eslint-plugin-svelte";
import { defineConfig, globalIgnores, includeIgnoreFile } from "eslint/config";
import globals from "globals";
import path from "node:path";
import tseslint from "typescript-eslint";

// TODO: remove that once there is a built-in solution somewhere within Svelte ESLint packages
const loadedConfig = await loadConfig(".", { traverse: false });
const svelteConfig =
	loadedConfig && "config" in loadedConfig
		? loadedConfig.config
		: (() => {
				throw new Error("Failed to parse the Svelte config");
			})();
const gitignorePath = path.resolve(import.meta.dirname, ".gitignore");

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	globalIgnores(["src/lib/components/ui/", "src/lib/utils.[jt]s"]),
	stylistic.configs.all,
	eslint.configs.recommended,
	tseslint.configs.strictTypeChecked,
	tseslint.configs.stylisticTypeChecked,
	svelte.configs.recommended,
	{
		rules: {
			// Added rules
			eqeqeq: ["error", "smart"],
			"no-restricted-syntax": [
				"error",
				{
					selector: "MemberExpression[object.name='console']",
					message: "Use the custom log functions from '#lib/logging.js' instead of console."
				}
			],
			"@typescript-eslint/strict-boolean-expressions": [
				"error",
				/*
				 * This rule is configured very lax to basically only catch
				 * non-primitives used as booleans unexpectedly.
				 * I didn't find another config that feels right without impacting DX.
				 */
				{
					allowAny: true, // won't happen, but necessary
					allowNullableBoolean: true, // better DX
					allowNullableEnum: true, // better DX
					allowNullableNumber: true, // better DX
					allowNullableObject: true,
					allowNullableString: true, // better DX
					allowNumber: true,
					allowString: true
				}
			],
			// Tweaked rules (already included above, but configured here)
			"svelte/no-unused-props": ["error", { allowUnusedNestedProperties: true }], // don't flag unused nested Svelte props
			"@typescript-eslint/no-unused-vars": [
				"error",
				/*
				 * lax no-unused-vars to follow what TS does
				 * copied from: https://typescript-eslint.io/rules/no-unused-vars/#what-benefits-does-this-rule-have-over-typescript
				 */
				{
					args: "all",
					argsIgnorePattern: "^_",
					caughtErrors: "all",
					caughtErrorsIgnorePattern: "^_",
					destructuredArrayIgnorePattern: "^_",
					varsIgnorePattern: "^_",
					ignoreRestSiblings: true
				}
			],
			"@typescript-eslint/consistent-type-definitions": "off", // stylistic rule to be consistent between `type` or `interface`, unwanted
			"@typescript-eslint/prefer-nullish-coalescing": ["error", { ignorePrimitives: true }], // stylistic rule, smarter on primitives
			/*
			 * everything below is enabled by type-checked linting, but disabled because it's not smart enough to use Svelte's
			 * zero-effort type-safety nor snippets rendering
			 */
			"@typescript-eslint/no-confusing-void-expression": "off",
			"@typescript-eslint/no-redundant-type-constituents": "off", // would've been nice to have :(
			"@typescript-eslint/no-unnecessary-condition": "off",
			"@typescript-eslint/no-unnecessary-type-arguments": "off", // almost always wrong on runes for some reason
			"@typescript-eslint/no-useless-default-assignment": "off", // breaks with $bindable()
			"@typescript-eslint/no-unsafe-argument": "off",
			"@typescript-eslint/no-unsafe-assignment": "off",
			"@typescript-eslint/no-unsafe-call": "off",
			"@typescript-eslint/no-unsafe-member-access": "off",
			"@typescript-eslint/no-unsafe-return": "off",
			"@typescript-eslint/restrict-template-expressions": [
				"error",
				{
					allow: [{ name: ["Error", "URL", "URLSearchParams"], from: "lib" }],
					allowAny: true, // won't happen, but necessary
					allowBoolean: true,
					allowNullish: false, // only one tweaked
					allowNumber: true,
					allowRegExp: true
				}
			]
		}
	},
	prettierConfig,
	svelte.configs.prettier,
	e18e.configs.recommended,
	{
		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: [".svelte"]
			},
			globals: {
				...globals.browser,
				...globals.node
			}
		}
	},
	{
		files: ["**/*.svelte", "**/*.svelte.js", "**/*.svelte.ts"],
		languageOptions: {
			parserOptions: {
				parser: tseslint.parser,
				extraFileExtensions: [".svelte"],
				projectService: true,
				svelteConfig
			}
		}
	},
	{
		files: ["*.config.[jt]s"],
		extends: [tseslint.configs.disableTypeChecked]
	}
);
