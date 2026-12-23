import type { HandleClientError } from "@sveltejs/kit/hooks";
import posthog from "posthog-js";
import { dfatal } from "#lib/logging.ts";
import { stringifyError } from "#lib/strings.ts";

export const handleError: HandleClientError = ({ kind, error, event }) => {
	if (kind === "app" || kind === "framework") return;

	const stringified = stringifyError(error);
	dfatal(`[CLIENT] ${stringified}`);
	posthog.captureException(error instanceof Error ? error : new Error(stringified), event);
};
