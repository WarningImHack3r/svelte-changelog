<script lang="ts" module>
	import { browser } from "$app/env";
	import { type FileDiffMetadata, parsePatchFiles as pierreParsePatchFiles } from "@pierre/diffs";
	import {
		type WorkerInitializationRenderOptions,
		getOrCreateWorkerPoolSingleton
	} from "@pierre/diffs/worker";
	import posthog from "posthog-js";
	import type { PullRequestDetails } from "#lib/server/github-api.ts";
	import type { JSONCompatible } from "#lib/types.ts";
	import { workerFactory } from "./workers";

	function getWorker(options: WorkerInitializationRenderOptions) {
		if (!browser) return undefined; // worker is browser-only
		return getOrCreateWorkerPoolSingleton({
			poolOptions: {
				workerFactory,
				onWorkerError: (event, worker) => {
					// Prevent the browser from reporting this error as uncaught.
					event.preventDefault();
					const message = "message" in event ? event.message : "worker script failed to load";
					posthog.captureException(new Error("Diffs highlight worker failed"), { message, worker });
				}
			},
			highlighterOptions: options
		});
	}

	/**
	 * Parses the patch file(s) from a file API entry.
	 *
	 * @param file the single file from the `/files` GitHub API endpoint
	 * @returns an array of diffs metadata to provide to this very component
	 */
	export function parsePatchFiles(
		file: JSONCompatible<PullRequestDetails["files"]>[number]
	): FileDiffMetadata[] {
		/*
		 * All the additional processing done here is to bring the otherwise native
		 * formatting features (or make them working at all) as they were originally
		 * designed for large native GitHub .patch files
		 */
		const aFile = `--- ${file.status === "added" ? "/dev/null" : file.filename}`;
		const bFile = `+++ ${file.status === "removed" ? "/dev/null" : file.filename}`;
		return file.patch || file.changes === 0
			? pierreParsePatchFiles(`${aFile}\n${bFile}\n${file.patch ?? ""}`, {
					cacheKeyPrefix: `diff-${file.filename}-${file.sha ?? "unknown"}`
				}).flatMap(p =>
					p.files.map(patchFile => {
						let newType = patchFile.type;
						switch (file.status) {
							case "added":
							case "copied":
								newType = "new";
								break;
							case "removed":
								newType = "deleted";
								break;
							case "renamed":
								newType = file.changes ? "rename-changed" : "rename-pure";
								break;
							case "changed":
							case "modified":
							case "unchanged":
								// stay "changed"
								break;
						}
						return { ...patchFile, type: newType };
					})
				)
			: [];
	}
</script>

<script lang="ts" generics="T">
	import { untrack } from "svelte";
	import { MediaQuery } from "svelte/reactivity";
	import {
		FileDiff,
		type FileDiffOptions,
		type FileDiffRenderProps,
		type SupportedLanguages
	} from "@pierre/diffs";
	import { mode } from "mode-watcher";

	type Props = FileDiffRenderProps<T> & {
		options: FileDiffOptions<T, undefined>;
		langs?: (SupportedLanguages | (string & {}))[];
	};

	let { options, langs, ...props }: Props = $props();
	let id = $props.id();

	let mobile = new MediaQuery("width < 800px");

	let fileDiff = $derived(
		new FileDiff(
			{
				diffStyle: untrack(() => mobile.current) ? "unified" : undefined,
				themeType: untrack(() => mode.current) ?? "system",
				unsafeCSS: /* css */ ` /* unsafe CSS injection cause shadow DOM + not overridable property otherwise */
    			    [data-diffs-header] {
    					position: sticky;
    					top: 3.5rem; /* won't work with site's banners and is hardcoded but I can't really do much better */
    					z-index: 30;
    				}
    			`,
				disableErrorHandling: true,
				loadDiffFiles: async metadata => {
					const response = await fetch("/api/files?path=" + encodeURIComponent(metadata.name));

					// Return { oldFile, newFile }, or { oldFile: null, newFile }
					// for pure renames.
					return { oldFile, newFile };
				},
				parseDiffOptions: {
					preferredDiffLib: "@pierre/patches"
				},
				deferHydrationHighlight: true,
				...options
			},
			getWorker({ ...options, langs })
		)
	);

	// Initial rendering and cleanup handling
	$effect(
		() =>
			void fileDiff.render({
				containerWrapper: document.getElementById(`diff-${id}`) ?? undefined,
				...props
			})
	);

	// Mobile diff type change
	$effect(() => {
		fileDiff.setOptions({ ...fileDiff.options, diffStyle: mobile.current ? "unified" : undefined });
		fileDiff.rerender();
	});

	// Theme change
	$effect(() => fileDiff.setThemeType(mode.current ?? "system"));

	// Unmount cleanup
	$effect(() => () => fileDiff.cleanUp());
</script>

<div
	id="diff-{id}"
	class="contents"
	style:--diffs-font-family="var(--font-mono)"
	style:--diffs-header-font-family="var(--font-sans)"
></div>
