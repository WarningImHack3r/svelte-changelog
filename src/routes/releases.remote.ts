import { error } from "@sveltejs/kit";
import { getRequestEvent, query } from "$app/server";
import * as v from "valibot";
import { siteName } from "#lib/properties.ts";
import { discoverer } from "#lib/server/package-discoverer.ts";
import { ALL_SLUG } from "#lib/types.ts";
import { getPackageReleases, getPackagesReleases } from "./releases";

export const getRouteReleases = query(v.optional(v.string()), async slugPackage => {
	if (!slugPackage) error(400, "No package provided to get its releases");
	const { locals } = getRequestEvent();
	// 1. Get all the discovered packages
	const categorizedPackages = await discoverer.getOrDiscoverCategorized();

	// 1.5. Return a set for all the packages
	if (
		slugPackage.localeCompare(ALL_SLUG, undefined, {
			sensitivity: "base"
		}) === 0
	) {
		return {
			currentPackage: {
				category: {
					slug: ALL_SLUG,
					name: "All"
				},
				repoOwner: "",
				repoName: "",
				pkg: {
					name: "All releases",
					description: `All the releases of the packages listed on ${siteName}`
				}
			} satisfies NonNullable<Awaited<ReturnType<typeof getPackageReleases>>>["releasesRepo"],
			releases: await getPackagesReleases(true, categorizedPackages, locals.posthog)
		};
	}

	// 1.625. Return a set for categories
	for (const { category, packages } of categorizedPackages) {
		if (packages.length < 2) continue; // categories with 1 package are not visitable
		if (
			slugPackage.localeCompare(category.slug, undefined, {
				sensitivity: "base"
			}) === 0
		) {
			return {
				currentPackage: {
					category,
					repoOwner: "",
					repoName: "",
					pkg: {
						name: category.name,
						description: `All the releases for the ${category.name} category`
					}
				} satisfies NonNullable<Awaited<ReturnType<typeof getPackageReleases>>>["releasesRepo"],
				releases: await getPackagesReleases(
					packages.map(({ pkg }) => pkg.name),
					categorizedPackages,
					locals.posthog
				)
			};
		}
	}

	// 1.75. Early check to ensure the package exists
	const knownPackages = categorizedPackages
		.flatMap(({ packages }) => packages)
		.map(({ pkg }) => pkg.name);
	const exists = knownPackages.some(
		knownPackage =>
			knownPackage.localeCompare(slugPackage, undefined, {
				sensitivity: "base"
			}) === 0
	);
	if (!exists) error(404, `Unknown package "${slugPackage}"`);

	// 2. Get the releases and package info
	const packageReleases = await getPackageReleases(
		slugPackage,
		categorizedPackages,
		locals.posthog
	);
	if (!packageReleases) error(404, `Unable to retrieve releases for ${slugPackage}`);

	// 3. Return the data
	const { releasesRepo: currentPackage, releases } = packageReleases;
	return { currentPackage, releases };
});
