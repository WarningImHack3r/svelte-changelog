import { discoverer } from "#lib/server/package-discoverer.ts";
import { getAllPackagesReleases } from "../all-package-releases";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ setHeaders, locals }) => {
	// Cache management
	setHeaders({
		"Cache-Control": `public, s-maxage=${60 * 60}, stale-while-revalidate=${365 * 24 * 60 * 60}`
	});

	// 1. Get all the packages
	const categorizedPackages = await discoverer.getOrDiscoverCategorized();

	// 2. Use them to get a map of packages to promises of releases
	const allReleases = getAllPackagesReleases(categorizedPackages, locals.posthog);

	// 3. Send all that down to the page's load function
	return { allReleases };
};
