import { WEBHOOKS_REPLICATOR_TOKEN } from "$app/env/private";
import { ddebug, derror, dlog } from "#lib/logging.ts";
import { invalidateTag, waitUntil } from "#lib/server/cache.ts";
import { githubCache } from "#lib/server/github-api.ts";
import { discoverer } from "#lib/server/package-discoverer.ts";
import type { RequestHandler } from "./$types";
import type { ReplicatorEvent } from "./types";

export const GET: RequestHandler = async () => {
	const discovered = await discoverer.getOrDiscover();
	const packages = discovered
		.flatMap(({ packages }) => packages)
		.filter(({ isNpmPackage }) => isNpmPackage)
		.map(({ name }) => name);
	return Response.json([...new Set(packages)]);
};

/**
 * A list of durations to invalidate the packages' tag after
 */
const packagesInvalidationDelaysSec = /* [10, 15, 30, 120] */ [4.5].map(minute => minute * 60);

/**
 * Invalidate the same tag multiple times with multiple delays in-between.
 *
 * @param tag the tag to invalidate
 * @param delays the delays to sequentially invalidate the tag at, in seconds
 * @param signal the signal to cancel the execution
 */
async function invalidateSequentially(tag: string, delays: number[], signal?: AbortSignal) {
	ddebug(`Starting sequential invalidation for tag ${tag}`);
	for (const delay of delays) {
		if (signal?.aborted) {
			ddebug(`Signal aborted at the beginning of the loop for tag ${tag}`);
			return;
		}

		ddebug(`Waiting ${delay} seconds before invalidating tag ${tag}`);
		await new Promise<void>(resolve => {
			if (signal?.aborted) {
				ddebug(`Signal aborted at the beginning of the wait for ${tag}`);
				return resolve();
			}
			const timeoutId = setTimeout(resolve, delay * 1_000);
			signal?.addEventListener(
				"abort",
				() => {
					ddebug(`Received an abort from the passed signal for tag ${tag}`);
					clearTimeout(timeoutId);
					resolve();
				},
				{ once: true }
			);
		});

		if (signal?.aborted) {
			ddebug(`Signal aborted after the delay for tag ${tag}`);
			return;
		}
		ddebug(`Invalidating tag ${tag} after ${delay} seconds elapsed`);
		await invalidateTag(tag);
	}
	ddebug(`Sequential invalidation done for ${tag}`);
}

let controller: AbortController | null = null;

export const POST: RequestHandler = async ({ request }) => {
	// auth
	const auth = request.headers.get("authorization");
	if (!auth) return new Response(undefined, { status: 401 });
	const [, token] = auth.split(" ");
	if (!token) return new Response(undefined, { status: 401 });
	if (token !== WEBHOOKS_REPLICATOR_TOKEN) return new Response(undefined, { status: 403 });

	// initial parsing
	let body: ReplicatorEvent;
	try {
		body = (await request.json()) as ReplicatorEvent;
	} catch {
		return new Response("Invalid JSON", { status: 400 });
	}

	// data validation
	const { event, package: pkg } = body;
	if (event !== "changestream_updated") return new Response(undefined, { status: 415 }); // ignoring other events

	const result = (await discoverer.getOrDiscover()).find(({ packages }) =>
		packages.some(({ name }) => name === pkg.name)
	);
	if (!result) return new Response(undefined, { status: 422 }); // could not find a repo for this package, likely an unknown package

	// final data handling
	const { repoOwner: owner, repoName: repo } = result;
	dlog(`Received a webhook for ${pkg.name}, invalidating repo ${owner}/${repo}`);
	const deleted = await githubCache.deleteRepoEntry(owner, repo, "releases");
	if (deleted) {
		dlog(`Successfully deleted the entry for ${owner}/${repo}`);
	} else {
		derror(`Failed to delete the entry for ${owner}/${repo}`);
	}

	// invalidate all packages
	await invalidateTag("all-packages"); // immediate invalidation
	controller?.abort(); // cancel any previous request's invalidation sequence (if they even share memory in the first place)
	controller = new AbortController();
	const currentController = controller;
	// abort if the client somehow aborts the request
	if (request.signal.aborted) {
		dlog(`Request signal aborted for ${pkg.name}, not starting sequential invalidation`);
		currentController.abort();
		return new Response();
	}
	request.signal.addEventListener(
		"abort",
		() => {
			ddebug(`Received an abort signal from the request for ${pkg.name}, propagating it`);
			currentController.abort();
		},
		{ once: true }
	);
	dlog(`Starting invalidating sequentially for ${pkg.name}`);
	waitUntil(
		invalidateSequentially(
			`package-${pkg.name}`,
			packagesInvalidationDelaysSec,
			currentController.signal
		)
	);

	return new Response();
};
