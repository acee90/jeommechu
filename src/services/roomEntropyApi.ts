import { createServerFn } from "@tanstack/react-start";
import { roomEntropyBatchSize } from "./roomEntropy";

/** The solo room can request a fixed batch before it knows who will be eligible. */
export const prepareSoloRoomEntropy = createServerFn({
	method: "POST",
}).handler(async () => {
	const { mayUseExternalEntropy } = await import("@/server/requestEntropy");
	// The browser falls back to its own Web Crypto when no batch is returned.
	if (!(await mayUseExternalEntropy())) return null;
	const { fetchExternalEntropy } = await import("./seedPool");
	return fetchExternalEntropy(roomEntropyBatchSize);
});
