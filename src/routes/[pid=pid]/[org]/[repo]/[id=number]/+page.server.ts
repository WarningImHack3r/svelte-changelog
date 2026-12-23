import { error, redirect } from "@sveltejs/kit";
import { dev } from "$app/env";
import { resolve } from "$app/paths";
import { siteName } from "#lib/properties.ts";
import { publicRepos, uniqueRepos } from "#lib/repositories.ts";
import { FULL_DETAILS_TTL, githubCache } from "#lib/server/github-api.ts";
import { discoverer } from "#lib/server/package-discoverer.ts";
import { pidFormatter } from "#lib/strings.ts";
import type { BranchCommit } from "#lib/types.ts";
import type { PageServerLoad } from "./$types";

const versionDigitsRegex = /\d\.\d/;

export const load: PageServerLoad = async ({
	params: { pid: type, org, repo, id },
	fetch,
	setHeaders
}) => {
	setHeaders({
		"Cache-Control": `public, max-age=${2 * 60}, s-maxage=${FULL_DETAILS_TTL}, stale-while-revalidate=${FULL_DETAILS_TTL / 2}`
	});

	const isKnownRepo = uniqueRepos.some(
		({ owner, name }) =>
			org.localeCompare(owner, undefined, { sensitivity: "base" }) === 0 &&
			repo.localeCompare(name, undefined, { sensitivity: "base" }) === 0
	);
	if (!dev && !isKnownRepo) {
		error(404, "Unknown repository", {
			description: `${siteName} can only display the details of repositories it actively lists. Is this a false positive? Open an issue from the GitHub link in the navigation bar!`,
			links: [
				{
					text: "Go home",
					href: resolve("/")
				},
				{
					text: `Visit ${org}/${repo}#${id} on GitHub`,
					href: `https://github.com/${org}/${repo}/${type}/${id}`
				}
			]
		});
	}

	const item = await githubCache.getItemDetails(org, repo, id);
	if (!item) {
		error(404, `${pidFormatter.toHumanReadable(type)} #${id} doesn't exist in repo ${org}/${repo}`);
	}

	const realType: typeof type =
		"commits" in item ? "pull" : "category" in item.info ? "discussions" : "issues";
	if (type !== realType) {
		redirect(307, resolve("/[pid=pid]/[org]/[repo]/[id=number]", { pid: realType, org, repo, id }));
	}

	const matchingRepo = publicRepos.find(
		({ repoOwner, repoName }) =>
			repoOwner.localeCompare(org, undefined, { sensitivity: "base" }) === 0 &&
			repoName.localeCompare(repo, undefined, { sensitivity: "base" }) === 0
	);

	return {
		devOnlyRepo: dev && !isKnownRepo,
		itemMetadata: { org, repo, id, type },
		item,
		mergedTagName: new Promise<[string, string] | undefined>((resolve, reject) => {
			// Credit to Refined GitHub: https://github.com/refined-github/refined-github/blob/main/source/features/closing-remarks.tsx

			// Early exit
			if (!matchingRepo) {
				resolve(undefined); // unknown repo for some reason; very likely a bug
				return;
			}

			// Get the merged PR's sha, otherwise it is not a proper target for this
			if (!("merged" in item.info)) {
				resolve(undefined);
				return;
			}
			const sha = item.info.merge_commit_sha;
			if (!sha) {
				resolve(undefined);
				return;
			}

			// Compute or gather all the known packages to avoid rare 404s
			discoverer
				.getOrDiscover()
				.then(items => {
					const knownPackages = new Set(
						items.flatMap(({ packages }) => packages).map(({ name }) => name)
					);

					// Fetch the merge commit's info
					fetch(`https://github.com/${org}/${repo}/branch_commits/${sha}`, {
						headers: {
							Accept: "application/json"
						}
					})
						.then(res => res.json() as Promise<BranchCommit>)
						.then(({ tags }) => {
							const earliestTag = tags.findLast(tag => {
								// The info is right here after a little filtering :D
								const isValid = !tag.includes("nightly") && versionDigitsRegex.test(tag);
								if (!isValid) return false;
								const [pkgName] = matchingRepo.metadataFromTag(tag);
								return knownPackages.has(pkgName);
							});
							if (!earliestTag) {
								resolve(undefined);
								return;
							}
							resolve(matchingRepo.metadataFromTag(earliestTag));
						})
						.catch(reject);
				})
				.catch(reject);
		})
	};
};
