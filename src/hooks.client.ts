import type { HandleClientError } from "@sveltejs/kit/hooks";
import posthog from "posthog-js";
import { dfatal } from "#lib/logging.ts";
import { stringifyError } from "#lib/strings.ts";

const NETWORK_ERROR_MESSAGES = /Failed to fetch|NetworkError|Load failed/i;

export const handleError: HandleClientError = ({ kind, error, event }) => {
	if (kind === "app" || kind === "framework") return;

	const stringified = stringifyError(error);
	dfatal(`[CLIENT] ${stringified}`);
	try {
		posthog.captureException(error instanceof Error ? error : new Error(stringified), event);
	} catch (e) {
		if (e instanceof TypeError && NETWORK_ERROR_MESSAGES.test(e.message)) {
			/*
			 * ignore user/network-related exception captures to avoid throwing inside `handlerError`,
			 * which is forbidden:
			 * https://svelte.dev/docs/kit/hooks#handleError:~:text=Make%20sure%20that%20handleError%20never%20throws%20an%20error
			 */
			return;
		}
		throw e;
	}
};
