<script lang="ts">
	import type { ClassValue } from "svelte/elements";
	import { toast } from "svelte-sonner";
	import type { GitHubRelease } from "#lib/server/github-api.ts";
	import type { Entries, JSONCompatible } from "#lib/types.ts";
	import { Badge } from "#lib/components/ui/badge/index.ts";
	import ReactionToast from "#lib/components/ReactionToast.svelte";

	type Props = {
		reactions?: JSONCompatible<GitHubRelease["reactions"]> | undefined;
		reactionItemUrl?: string;
		class?: ClassValue;
	};
	let { reactions, reactionItemUrl, class: className }: Props = $props();

	type ReactionKey = Exclude<keyof NonNullable<GitHubRelease["reactions"]>, "url" | "total_count">;
	const reactionsEmojis: Record<ReactionKey, string> = {
		"+1": "👍",
		"-1": "👎",
		laugh: "😄",
		confused: "😕",
		heart: "❤️",
		hooray: "🎉",
		rocket: "🚀",
		eyes: "👀"
	};
	const sortedEmojis: ReactionKey[] = [
		"+1",
		"-1",
		"laugh",
		"hooray",
		"confused",
		"heart",
		"rocket",
		"eyes"
	];
</script>

{#if reactions}
	{let reactionEntries = $derived(
		Object.entries(reactions)
			.filter(
				([k, v]) =>
					!["url", "total_count"].includes(k) && (typeof v === "number" ? v > 0 : v !== "")
			)
			.toSorted(([a], [b]) => sortedEmojis.indexOf(a) - sortedEmojis.indexOf(b)) as Entries<
			Record<ReactionKey, number>
		>
	)}
	<div class={["flex flex-wrap gap-1.5", className]}>
		{#each reactionEntries as [key, value] (key)}
			<Badge
				variant="outline"
				class="gap-1.5 text-sm select-none"
				onclick={() =>
					toast(ReactionToast, {
						componentProps: { href: reactionItemUrl }
					})
				}
			>
				<span>{reactionsEmojis[key]}</span>
				<span>{value}</span>
			</Badge>
		{/each}
	</div>
{/if}
