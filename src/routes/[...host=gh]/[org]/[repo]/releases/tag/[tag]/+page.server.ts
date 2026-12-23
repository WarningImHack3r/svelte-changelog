import { error, redirect } from "@sveltejs/kit";
import { resolve } from "$app/paths";
import { siteName } from "#lib/properties.ts";
import { publicRepos } from "#lib/repositories.ts";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params: { org, repo, tag } }) => {
	const repository = publicRepos.find(
		({ repoOwner, repoName }) =>
			org.localeCompare(repoOwner, undefined, { sensitivity: "base" }) === 0 &&
			repo.localeCompare(repoName, undefined, { sensitivity: "base" }) === 0
	);
	if (!repository) {
		error(404, "Unknown repository", {
			description: `${siteName} can only display releases for the packages of repositories it actively lists. Is this a false positive? Open an issue from the GitHub link in the navigation bar!`,
			links: [
				{
					text: "Go home",
					href: resolve("/")
				},
				{
					text: `Visit ${org}/${repo}@${tag} on GitHub`,
					href: `https://github.com/${org}/${repo}/releases/tag/${tag}`
				}
			]
		});
	}
	const [name, version] = repository.metadataFromTag(tag);
	if (!name) {
		error(400, "Failed to parse a valid package name from the release tag", {
			description:
				"Is this tag a valid package? If so, please open an issue from the GitHub link in the navigation bar.",
			links: [
				{
					text: "Go home",
					href: resolve("/")
				},
				{
					text: `Visit releases of ${org}/${repo} on GitHub`,
					href: `https://github.com/${org}/${repo}/releases`
				}
			]
		});
	}
	const versionHash: "" | `#${string}` = version ? `#${version}` : ""; // avoids empty hash, even though this could hide a version parsing issue
	redirect(
		307,
		resolve(`/package/[...package]${versionHash}`, {
			package: name
		})
	);
};
