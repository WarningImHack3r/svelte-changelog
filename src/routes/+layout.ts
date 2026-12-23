import { browser, dev } from "$app/env";
import { POSTHOG_KEY } from "$app/env/public";
import posthog from "posthog-js";
import { defineBaseMetaTags } from "svelte-meta-tags";
import { siteName } from "#lib/properties.ts";
import type { LayoutLoad } from "./$types";

let phInit = false;

export const load: LayoutLoad = ({ url, data }) => {
	if (!phInit && browser && !dev && POSTHOG_KEY) {
		posthog.init(POSTHOG_KEY, {
			api_host: "/ingest",
			ui_host: "https://eu.posthog.com",
			persistence: "localStorage",
			person_profiles: "always"
		});
		phInit = true;
	}

	return {
		...data,
		...defineBaseMetaTags({
			title: "Loading...",
			titleTemplate: `%s | ${siteName}`,
			description: "A nice UI to stay up-to-date with Svelte releases",
			canonical: new URL(url.pathname, url.origin).href,
			openGraph: {
				type: "website",
				url: new URL(url.pathname, url.origin).href,
				locale: "en_US",
				siteName,
				images: [
					{
						url: "https://svelte.dev/favicon.png",
						width: 128,
						height: 128,
						alt: "Svelte logo"
					}
				]
			},
			twitter: {
				creator: "@probably_coding",
				cardType: "summary"
			},
			keywords: ["svelte", "changelog", "svelte changelog", "sveltekit"],
			additionalRobotsProps: {
				noarchive: true
			}
		})
	};
};
