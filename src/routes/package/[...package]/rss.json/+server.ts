import { rssHandler } from "../rss";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = rssHandler(
	feed =>
		new Response(feed.json1(), {
			headers: {
				"Cache-Control": "max-age=0, s-max-age=600",
				"Content-Type": "application/json"
			}
		})
);
