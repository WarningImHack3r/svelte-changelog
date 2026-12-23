import { redirect } from "@sveltejs/kit";
import { resolve } from "$app/paths";
import type { PageServerLoad } from "./$types";
import { getDisplayablePackages } from "./packages.remote";

export const load: PageServerLoad = async () => {
	const displayablePackages = await getDisplayablePackages();
	const firstCategory = displayablePackages[0];
	if (!firstCategory) redirect(307, resolve("packages"));
	const firstPackage = firstCategory.packages[0];
	if (!firstPackage) redirect(307, resolve("packages"));
	redirect(307, resolve("/package/[...package]", { package: firstPackage.pkg.name }));
};
