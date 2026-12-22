import { env } from "cloudflare:workers";
import { getRequest } from "@tanstack/react-start/server";
import { isWithinRequestLimit } from "./requestLimits";

/** External entropy has a limited quota; callers over the limit use Web Crypto. */
export function mayUseExternalEntropy(): Promise<boolean> {
	return isWithinRequestLimit(env.ENTROPY_LIMIT, getRequest());
}
