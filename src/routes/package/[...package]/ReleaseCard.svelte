<script lang="ts" module>
	import { VERSION } from "svelte/compiler";
	import { VERSION as KIT_VERSION } from "@sveltejs/kit";
	import { siteLang } from "#lib/properties.ts";

	const fullDateFormatter = new Intl.DateTimeFormat(siteLang, {
		dateStyle: "full",
		timeStyle: "short"
	});

	const versionedPackages: Record<string, string> = {
		svelte: VERSION,
		"@sveltejs/kit": KIT_VERSION
	};

	/**
	 * Packages where bare commits should not be recognized as security fixes
	 * because it's most likely only commits pushed straight to master for ease of use,
	 * or that used to do that.
	 *
	 * It's pretty safe too as they are particularly unlikely to ever need security fixes
	 * someday due to their nature.
	 */
	const securityFixIgnoredPackages = new Set([
		"@sveltejs/mcp",
		"@sveltejs/opencode",
		"@sveltejs/acorn-typescript",
		"eslint-config"
	]);
</script>

<script lang="ts">
	import { untrack } from "svelte";
	import { fromAction } from "svelte/attachments";
	import { dev } from "$app/env";
	import { resolve } from "$app/paths";
	import { page } from "$app/state";
	import GitHub from "@icons-pack/svelte-simple-icons/icons/SiGithub";
	import { ArrowUpRight, Link } from "@lucide/svelte";
	import { confetti } from "@neoconfetti/svelte";
	import remarkGemoji from "remark-gemoji";
	import remarkGitHub from "remark-github";
	import { tryParse } from "verkit";
	import type { GitHubRelease } from "#lib/server/github-api.ts";
	import * as Accordion from "#lib/components/ui/accordion/index.ts";
	import { Badge } from "#lib/components/ui/badge/index.ts";
	import * as Tooltip from "#lib/components/ui/tooltip/index.ts";
	import AnimatedButton from "#lib/components/AnimatedButton.svelte";
	import MarkdownRenderer from "#lib/components/MarkdownRenderer.svelte";
	import Reactions from "#lib/components/Reactions.svelte";
	import ListElementRenderer from "#lib/components/renderers/ListElementRenderer.svelte";

	type Props = {
		index?: number;
		repo: {
			owner: string;
			name: string;
		};
		release: { cleanName: string; cleanVersion: string } & GitHubRelease;
		isLatest?: boolean;
		isMaintenance?: boolean;
	};
	let {
		index = 0,
		repo,
		release,
		isLatest: isLatestRelease = false,
		isMaintenance: isMaintenanceRelease = false
	}: Props = $props();

	const placeholderRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
	const hashWithCommentRegex = /\b#(\d+)(#issuecomment-\d+)?/g;

	let semVersion = $derived(tryParse(release.cleanVersion));
	let releaseDate = $derived(new Date(release.published_at ?? release.created_at));
	let releaseBody = $derived.by(() => {
		if (!release.body) return "_No release body_";
		if (!repo.owner || !repo.name) return release.body;
		/*
		 * Add missing links to PRs in the release body
		 * Match all `(#1234)` patterns, including `#issuecomment-` ones and multiple in one parenthesis
		 */
		const placeholder = `__MDLINK_${Math.random().toString(36)}_`;
		const savedLinks: string[] = [];

		const bodyWithPlaceholders = release.body.replace(placeholderRegex, match => {
			savedLinks.push(match);
			return `${placeholder}${savedLinks.length - 1}${placeholder}`;
		});

		const bodyWithNewLinks = bodyWithPlaceholders.replace(
			hashWithCommentRegex,
			(match, prNumber, comment) => {
				const commentPart = comment ?? "";
				const prUrl = `https://github.com/${repo.owner}/${repo.name}/pull/${prNumber}${commentPart}`;
				return `[${match}](${prUrl})`;
			}
		);

		return bodyWithNewLinks.replace(
			new RegExp(`${placeholder}(\\d+)${placeholder}`, "g"),
			(_match, index) => savedLinks[parseInt(index, 10)] ?? ""
		);
	});
	const commitRegex = /\(\[`[a-z\d]+`\]\(https/g;
	let isLikelySecurityFix = $derived.by(() => {
		if (securityFixIgnoredPackages.has(release.cleanName)) return false;
		const commitsCount = [...releaseBody.matchAll(commitRegex)].length;
		return !!commitsCount && !release.prerelease && (semVersion?.patch ?? 0) > 0;
	});
	let isMajorRelease = $derived(
		!release.prerelease &&
			semVersion?.minor === 0 &&
			semVersion?.patch === 0 &&
			!semVersion?.prerelease?.length
	);
	let isOlderThanAWeek = $derived(releaseDate.getTime() < Date.now() - 1000 * 60 * 60 * 24 * 7);

	$effect(() => {
		return setDynamicInterval(
			() => (releaseDate = new Date(releaseDate)),
			() => getRefreshPeriod(untrack(() => releaseDate))
		);
	});

	/**
	 * A version of {@link setInterval} that has a dynamic `delay`
	 * parameter, so it can dynamically adjust.
	 *
	 * @param callback the callback given to the {@link setInterval} (internally a {@link setTimeout})
	 * @param delayFn a function called everytime a new `callback` call is about to begin, specifying
	 * its firing delay
	 * @returns an unsubscribe function to stop everything
	 */
	function setDynamicInterval(
		callback: Parameters<typeof setTimeout>[0],
		delayFn: () => NonNullable<Parameters<typeof setTimeout>[1]>
	) {
		let timeoutId: ReturnType<typeof setInterval> | null = null;
		let stopped = false;

		function schedule() {
			if (stopped) return;

			const delay = delayFn();

			timeoutId = setTimeout(
				() => {
					callback();
					schedule();
				},
				Math.min(delay, 2 ** 31 - 1) // max setTimeout value before it overflows
			);
		}

		schedule();

		return function clear() {
			stopped = true;
			if (timeoutId) {
				clearTimeout(timeoutId);
				timeoutId = null;
			}
		};
	}

	/**
	 * A small utility function to get the diff between two dates
	 * @param d1 The initial date
	 * @param d2 The date to compare the first one to
	 * @returns A diff object with every unit from second to year
	 */
	function getDiffBetween(d1: Date, d2: Date) {
		const [earlier, later] = d1 < d2 ? [d1, d2] : [d2, d1];

		return {
			get milliseconds() {
				return later.getTime() - earlier.getTime();
			},
			get seconds() {
				return this.milliseconds / 1_000;
			},
			get minutes() {
				return this.seconds / 60;
			},
			get hours() {
				return this.minutes / 60;
			},
			get days() {
				// eslint-disable-next-line svelte/prefer-svelte-reactivity
				const norm1 = new Date(earlier);
				// eslint-disable-next-line svelte/prefer-svelte-reactivity
				const norm2 = new Date(later);
				norm1.setHours(0, 0, 0, 0);
				norm2.setHours(0, 0, 0, 0);
				return (norm2.getTime() - norm1.getTime()) / (24 * 60 * 60 * 1_000);
			},
			get weeks() {
				// eslint-disable-next-line svelte/prefer-svelte-reactivity
				const norm1 = new Date(earlier);
				// eslint-disable-next-line svelte/prefer-svelte-reactivity
				const norm2 = new Date(later);
				norm1.setHours(0, 0, 0, 0);
				norm2.setHours(0, 0, 0, 0);
				return (norm2.getTime() - norm1.getTime()) / (7 * 24 * 60 * 60 * 1_000);
			},
			get months() {
				const months =
					(later.getFullYear() - earlier.getFullYear()) * 12 +
					(later.getMonth() - earlier.getMonth());
				return later.getDate() < earlier.getDate() ? months - 1 : months;
			},
			get years() {
				const years = later.getFullYear() - earlier.getFullYear();
				return later.getMonth() < earlier.getMonth() ||
					(later.getMonth() === earlier.getMonth() && later.getDate() < earlier.getDate())
					? years - 1
					: years;
			}
		};
	}

	/**
	 * Get the refresh period needed for a "live feel"
	 * when displaying a date. Mainly meant to be used inside
	 * a {@link setInterval}.
	 *
	 * @param date The date to get the period for
	 * @returns The number of milliseconds to wait for before refreshing
	 */
	function getRefreshPeriod(date: Date) {
		const { milliseconds, minutes, hours, days, weeks, months, years } = getDiffBetween(
			date,
			new Date()
		);

		function diff(value: number) {
			return value - (milliseconds % value);
		}

		if (years >= 1) {
			return diff(12 * 30 * 24 * 60 * 60 * 1_000);
		} else if (months >= 1) {
			return diff(30 * 24 * 60 * 60 * 1_000);
		} else if (weeks >= 1) {
			return diff(7 * 24 * 60 * 60 * 1_000);
		} else if (days >= 1) {
			return diff(24 * 60 * 60 * 1_000);
		} else if (hours >= 1) {
			return diff(60 * 60 * 1_000);
		} else if (minutes >= 1) {
			return diff(60 * 1_000);
		}
		return diff(1_000);
	}

	/**
	 * Converts a date to a relative date string.
	 * e.g., "2 days ago", "3 hours ago", "1 minute ago"
	 *
	 * @param locale the locale to use for formatting
	 * @returns a function you input the date to convert in, returning the relative date
	 */
	function timeAgo(locale = siteLang) {
		const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

		return (date: Date) => {
			const { seconds, minutes, hours, days, weeks, months, years } = getDiffBetween(
				date,
				new Date()
			);

			if (years >= 1) {
				return formatter.format(-Math.round(years), "year");
			} else if (months >= 1) {
				return formatter.format(-Math.round(months), "month");
			} else if (weeks >= 1) {
				return formatter.format(-Math.round(weeks), "week");
			} else if (days >= 1) {
				return formatter.format(-Math.round(days), "day");
			} else if (hours >= 1) {
				return formatter.format(-Math.round(hours), "hour");
			} else if (minutes >= 1) {
				return formatter.format(-Math.round(minutes), "minute");
			}
			return formatter.format(-Math.round(seconds), "second");
		};
	}

	const ago = timeAgo();
</script>

{#snippet badges()}
	<Tooltip.Provider delayDuration={300}>
		{#if isLatestRelease}
			<Tooltip.Root>
				<Tooltip.Trigger>
					<Badge
						class="bg-green-600 selection:bg-white selection:text-green-600 hover:bg-green-600 dark:bg-green-700 dark:selection:text-green-700 hover:dark:bg-green-700"
					>
						Latest
					</Badge>
				</Tooltip.Trigger>
				<Tooltip.Content
					class="border bg-popover text-sm text-popover-foreground"
					arrowClasses="bg-popover border-b border-r"
				>
					This is the latest stable release of this package
				</Tooltip.Content>
			</Tooltip.Root>
		{/if}
		{#if isMajorRelease}
			<Tooltip.Root>
				<Tooltip.Trigger>
					<Badge class="selection:bg-white selection:text-primary">Major</Badge>
				</Tooltip.Trigger>
				<Tooltip.Content
					class="border bg-popover text-sm text-popover-foreground"
					arrowClasses="bg-popover border-b border-r"
				>
					Major update (e.g.: 1.0.0, 2.0.0, 3.0.0...)
				</Tooltip.Content>
			</Tooltip.Root>
		{:else if release.prerelease}
			<Tooltip.Root>
				<Tooltip.Trigger>
					<Badge variant="outline" class="border-current text-yellow-600 dark:text-yellow-500">
						Pre-release
					</Badge>
				</Tooltip.Trigger>
				<Tooltip.Content
					class="border bg-popover text-sm text-popover-foreground"
					arrowClasses="bg-popover border-b border-r"
				>
					This version is an alpha or a beta, unstable version
				</Tooltip.Content>
			</Tooltip.Root>
		{:else if isMaintenanceRelease}
			<Tooltip.Root>
				<Tooltip.Trigger>
					<Badge
						variant="outline"
						class="border-current text-blue-600 selection:bg-blue-600 selection:text-white dark:text-blue-400 dark:selection:bg-blue-400"
					>
						Maintenance
					</Badge>
				</Tooltip.Trigger>
				<Tooltip.Content
					class="border bg-popover text-sm text-popover-foreground"
					arrowClasses="bg-popover border-b border-r"
				>
					An update bringing bug fixes and minor improvements to an older major version
				</Tooltip.Content>
			</Tooltip.Root>
		{/if}
	</Tooltip.Provider>
{/snippet}

<Accordion.Item
	id={release.cleanVersion}
	value={`${release.id}`}
	style={
		isLikelySecurityFix
			? "--dark-destructive-bg: color-mix(in oklab, var(--color-destructive) 25%, var(--color-background))"
			: undefined
	}
	class={[
		"scroll-mt-20 rounded-md border-b-0 bg-background shadow-lg outline outline-transparent transition-colors duration-300 *:data-accordion-content:rounded-b-md *:data-accordion-content:bg-accent/30 data-[state=open]:outline-muted-foreground/20",
		{
			"border border-primary last:border-b": isMajorRelease && index < 3,
			"ring ring-primary": page.url.hash && page.url.hash === `#${release.cleanVersion}`,
			"relative mb-2.5 ring-3 ring-destructive before:absolute before:-top-14 before:left-1/2 before:-z-10 before:w-[98%] before:-translate-x-1/2 before:rounded-t-lg before:border-2 before:border-destructive before:bg-(--dark-destructive-bg) before:px-2 before:pb-1.5 before:text-center before:content-['This_release_likely_contains_security_fixes._Upgrade_as_soon_as_possible!'] sm:before:-top-7.5":
				isLikelySecurityFix,
			"relative mb-2.5 ring-4 ring-primary after:absolute after:-top-6 after:-left-1 after:-z-10 after:rounded-t-lg after:bg-primary after:px-2 after:pb-1.5 after:font-display after:text-white after:content-['Current_version'] after:text-shadow-xs/50 after:text-shadow-black":
				dev && versionedPackages[release.cleanName] === release.cleanVersion,
			"mt-8": dev && versionedPackages[release.cleanName] === release.cleanVersion && index > 0,
			"mt-17 sm:mt-10": isLikelySecurityFix && index > 0,
			"before:ml-16 before:w-[70%] sm:before:w-[75%] md:before:w-[80%] lg:before:w-[75%] xl:before:w-[85%]":
				dev && isLikelySecurityFix && versionedPackages[release.cleanName] === release.cleanVersion
		}
	]}
>
	<Accordion.Trigger
		class="group bg-secondary px-4 py-3 hover:bg-secondary/75 hover:no-underline data-[state=open]:rounded-b-none [&>svg]:my-auto [&>svg]:w-4"
	>
		<div class="flex w-full items-center gap-2 xs:gap-1">
			<div class="flex flex-col items-start gap-1">
				{#if isMajorRelease}
					<Tooltip.Provider>
						<Tooltip.Root delayDuration={300}>
							<Tooltip.Trigger class="w-min text-left sm:w-auto">
								<span
									style:--major-gradient="135deg,#ffcc80,#ff9933,#e67300,#cc7a00,#b36b00,#4d2e00,black"
									style:--dark-major-gradient="135deg,#ffcc80,#ff9933,#e67300,#ff9933,#ffcc80,#fff5e6,white"
									style:background-size="200% 200%"
									class="animate-major-gradient bg-linear-(--major-gradient) bg-clip-text text-left font-display text-xl text-transparent dark:bg-linear-(--dark-major-gradient)"
								>
									{release.cleanName}@{release.cleanVersion}
								</span>
								{#if index === 0 && !isOlderThanAWeek}
									<div
										class="ml-auto"
										{@attach node =>
											fromAction(confetti, () => ({
												stageHeight:
													document.body.scrollHeight - node.getBoundingClientRect().top - 12,
												duration: 5_000,
												colors: ["orange", "white"]
											}))(node)
										}
									></div>
								{/if}
							</Tooltip.Trigger>
							<Tooltip.Content
								class="border bg-popover text-sm text-popover-foreground"
								arrowClasses="bg-popover border-b border-r"
							>
								{release.cleanName}
								{semVersion?.major} is available!
							</Tooltip.Content>
						</Tooltip.Root>
					</Tooltip.Provider>
				{:else}
					<span class="w-min text-left font-display text-lg group-hover:underline sm:w-auto">
						{release.cleanName}<span class="text-muted-foreground">@</span>{release.cleanVersion}
					</span>
				{/if}
				<div class="flex items-center gap-2 xs:hidden">
					{@render badges()}
				</div>
			</div>
			<span class="ml-auto flex text-right text-sm text-muted-foreground xs:mr-2 xs:ml-0">
				<span class="mr-1 hidden xs:block">•</span>
				<Tooltip.Provider>
					<Tooltip.Root delayDuration={300}>
						<Tooltip.Trigger class="text-right">
							{isOlderThanAWeek
								? releaseDate.toLocaleDateString(siteLang, {
										year:
											(releaseDate.getMonth() === 0 && releaseDate.getDate() <= 15) ||
											releaseDate.getFullYear() < new Date().getFullYear()
												? "numeric"
												: undefined,
										month: "long",
										day: "numeric"
									})
								: ago(releaseDate)}
						</Tooltip.Trigger>
						<Tooltip.Content
							class="border bg-popover text-sm text-popover-foreground"
							arrowClasses="bg-popover border-b border-r"
						>
							{isOlderThanAWeek ? ago(releaseDate) : fullDateFormatter.format(releaseDate)}
						</Tooltip.Content>
					</Tooltip.Root>
				</Tooltip.Provider>
			</span>
			<div class="hidden items-center gap-2 xs:flex">
				{@render badges()}
			</div>
		</div>
	</Accordion.Trigger>
	<Accordion.Content class="px-6">
		<div class="mt-4 flex flex-col gap-2">
			<MarkdownRenderer
				markdown={releaseBody}
				parseRawHtml
				additionalPlugins={[
					{
						remarkPlugin:
							repo.owner && repo.name
								? [remarkGitHub, { repository: `${repo.owner}/${repo.name}` }]
								: undefined
					},
					{ remarkPlugin: remarkGemoji },
					{ renderer: { li: ListElementRenderer } }
				]}
				class="prose-sm max-w-full prose-p:my-0"
			/>
			<div class="flex items-end-safe gap-8">
				<!-- Reactions -->
				<Reactions reactions={release.reactions} reactionItemUrl={release.html_url} />
				<div class="ms-auto flex shrink-0 items-center gap-2">
					<AnimatedButton
						href={resolve(`/package/[...package]#${release.cleanVersion}`, {
							package: release.cleanName
						})}
						variant="ghost"
						size="icon-sm"
						class="group"
					>
						<span class="sr-only">Set url to this release ({release.cleanVersion})</span>
						<Link class="size-5 transition-opacity md:opacity-25 md:group-hover:opacity-100" />
					</AnimatedButton>
					<!-- Open the release on GitHub in a new tab -->
					<AnimatedButton
						href={release.html_url}
						variant="outline"
						size="sm"
						target="_blank"
						rel="external"
						class="group"
					>
						<span class="sr-only">Open on GitHub</span>
						<GitHub title="GitHub" />
						<ArrowUpRight
							class="ml-1 size-4 transition-transform duration-300 sm:group-hover:translate-x-1 sm:group-hover:-translate-y-1"
						/>
					</AnimatedButton>
				</div>
			</div>
		</div>
	</Accordion.Content>
</Accordion.Item>
