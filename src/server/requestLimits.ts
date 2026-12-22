/**
 * Per-address abuse guard. Counts are approximate and local to a Cloudflare
 * location, so an unavailable limiter must never block a normal user.
 */
export async function isWithinRequestLimit(
	limiter: RateLimit | undefined,
	request: Request,
): Promise<boolean> {
	const address = request.headers.get("CF-Connecting-IP");
	if (!limiter || !address) return true;
	try {
		return (await limiter.limit({ key: address })).success;
	} catch {
		return true;
	}
}
