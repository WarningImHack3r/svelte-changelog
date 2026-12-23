import { error } from "@sveltejs/kit";
import { resolve } from "$app/paths";
import { siteName } from "#lib/properties.ts";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params }) =>
	error(400, "Unable to visit a repository", {
		description: `Paste a whole PR/issue/discussion link to display it in ${siteName}.`,
		links: [
			{
				text: "Go home",
				href: resolve("/")
			},
			{
				text: `Visit ${params.org}/${params.repo} on GitHub`,
				href: `https://github.com/${params.org}/${params.repo}`
			}
		]
	});
