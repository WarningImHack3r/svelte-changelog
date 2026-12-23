import { defineParams } from "@sveltejs/kit/params";
import * as v from "valibot";
import type { PID } from "#lib/types.ts";

const urlSchemeRegex = /^https?:\/\/?/;
const githubDotCom = "github.com";
type GitHubDotCom = typeof githubDotCom;
type GitHubDotComWithMaybeScheme =
	| GitHubDotCom
	| `http://${GitHubDotCom}`
	| `https://${GitHubDotCom}`;

export const params = defineParams({
	gh: (param): GitHubDotComWithMaybeScheme | undefined => {
		return param.replace(urlSchemeRegex, "") === githubDotCom
			? (param as GitHubDotComWithMaybeScheme)
			: undefined;
	},
	number: v.pipe(v.string(), v.digits(), v.toNumber(), v.safeInteger()),
	pid: (param): PID | undefined => {
		if (param !== "pull" && param !== "issues" && param !== "discussions") return;
		return param;
	}
});
