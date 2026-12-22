import { env } from "cloudflare:workers";
import {
	drawNumbers,
	type EntropyBatch,
	RandomSampler,
	validateRandomRequest,
} from "./randomCore";

/**
 * Priority 1: ANU Quantum Random Number Generator
 */
async function fetchQuantumSeeds(count: number): Promise<number[] | null> {
	const apiKey = env.ANU_API_KEY?.trim();
	if (!apiKey) return null;

	try {
		const response = await fetch(
			`https://api.quantumnumbers.anu.edu.au?length=${count}&type=uint16`,
			{
				headers: { "x-api-key": apiKey },
				signal: AbortSignal.timeout(5000),
			},
		);

		if (!response.ok) {
			throw new Error(`ANU API returned ${response.status}`);
		}

		const data = (await response.json()) as {
			success: boolean;
			data?: number[];
		};

		if (!data.success || !isValidSeeds(data.data, count)) {
			throw new Error("Invalid ANU API response");
		}

		console.log(`Fetched ${data.data.length} seeds from ANU Quantum`);
		return data.data;
	} catch {
		// Do not log raw fetch errors: their causes may contain request credentials.
		console.warn("ANU Quantum request failed; trying the next source.");
		return null;
	}
}

/**
 * Priority 2: Random.org Atmospheric Noise
 */
async function fetchAtmosphericSeeds(count: number): Promise<number[] | null> {
	try {
		const apiKey = env.RANDOM_ORG_API_KEY?.trim();
		// 키가 있으면 JSON-RPC API, 없으면 기존 공개 HTTP API를 사용합니다.
		const response = apiKey
			? await fetch("https://api.random.org/json-rpc/4/invoke", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						jsonrpc: "2.0",
						method: "generateIntegers",
						params: {
							apiKey,
							n: count,
							min: 0,
							max: 65535,
							replacement: true,
							base: 10,
						},
						id: crypto.randomUUID(),
					}),
					signal: AbortSignal.timeout(10000),
				})
			: await fetch(
					`https://www.random.org/integers/?num=${count}&min=0&max=65535&col=1&base=10&format=plain&rnd=new`,
					{ signal: AbortSignal.timeout(10000) },
				);

		if (!response.ok) {
			throw new Error(`Random.org API returned ${response.status}`);
		}

		let seeds: unknown;
		if (apiKey) {
			const data = (await response.json()) as {
				result?: { random?: { data?: number[] } };
				error?: { code: number };
			};
			if (data.error) {
				throw new Error(`Random.org API error ${data.error.code}`);
			}
			seeds = data.result?.random?.data;
		} else {
			const text = await response.text();
			const values = text.trim().split(/\s+/);
			if (!values.every((value) => /^\d+$/.test(value))) {
				throw new Error("Invalid Random.org response");
			}
			seeds = values.map(Number);
		}

		if (!isValidSeeds(seeds, count)) {
			throw new Error("Invalid Random.org response");
		}

		console.log(`Fetched ${seeds.length} seeds from Random.org`);
		return seeds;
	} catch {
		console.warn("Random.org request failed; trying the next source.");
		return null;
	}
}

function isValidSeeds(seeds: unknown, count: number): seeds is number[] {
	return (
		Array.isArray(seeds) &&
		seeds.length === count &&
		seeds.every((seed) => Number.isInteger(seed) && seed >= 0 && seed <= 65535)
	);
}

/**
 * Priority 3: Web Crypto CSPRNG
 */
function generateCSPRNGSeeds(count: number): number[] {
	const values = new Uint16Array(count);
	crypto.getRandomValues(values);
	console.log(`Generated ${count} seeds from CSPRNG`);
	return Array.from(values);
}

export async function fetchExternalEntropy(
	count: number,
): Promise<EntropyBatch | null> {
	const quantum = await fetchQuantumSeeds(count);
	if (quantum) return { seeds: quantum, source: "quantum" };
	const atmospheric = await fetchAtmosphericSeeds(count);
	if (atmospheric) return { seeds: atmospheric, source: "atmospheric" };
	return null;
}

function fetchLocalEntropy(count: number): Promise<EntropyBatch> {
	return Promise.resolve({
		seeds: generateCSPRNGSeeds(count),
		source: "csprng",
	});
}

/** Fetch a fresh batch for one request. Entropy is never shared between requests. */
export async function fetchEntropy(count: number): Promise<EntropyBatch> {
	return (await fetchExternalEntropy(count)) ?? fetchLocalEntropy(count);
}

export function createRequestSampler(
	count: number,
	external = true,
): RandomSampler {
	return new RandomSampler(
		external ? fetchEntropy : fetchLocalEntropy,
		Math.min(1024, Math.max(16, count * 4 + 8)),
	);
}

/** Compatibility names: generation now owns fresh entropy rather than a KV queue. */
export async function consumeFromPool(
	min: number,
	max: number,
	count: number,
	external = true,
) {
	const data = validateRandomRequest({ min, max, count, unique: false });
	return drawNumbers(data, createRequestSampler(count, external));
}

export async function consumeUniqueFromPool(
	min: number,
	max: number,
	count: number,
	external = true,
) {
	const data = validateRandomRequest({ min, max, count, unique: true });
	return drawNumbers(data, createRequestSampler(count, external));
}
