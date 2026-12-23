import { definePageMetaTags } from "svelte-meta-tags";
import type { PageLoad } from "./$types";

export const load: PageLoad = ({ data, params, url }) => ({
	...data,
	...definePageMetaTags({
		title: `Tracker for ${params.org}/${params.repo}`,
		openGraph: {
			images: [
				{
					get url() {
						const ogUrl = new URL("og", url.origin);
						ogUrl.searchParams.set("title", `Tracker • ${params.org}/${params.repo}`);
						return ogUrl.href;
					}
				}
			]
		},
		twitter: {
			cardType: "summary_large_image"
		}
	})
});
