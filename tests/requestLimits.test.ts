import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	handleLunchRoomRequest,
	type LunchRoomEnvironment,
} from "../src/server/lunchRoomHttp";
import { isWithinRequestLimit } from "../src/server/requestLimits";

const party = vi.hoisted(() => ({
	getServerByName: vi.fn(),
	initialize: vi.fn(async () => {}),
}));
vi.mock("partyserver", () => ({
	getServerByName: party.getServerByName,
	routePartykitRequest: vi.fn(),
}));

const origin = "https://jeommechu.dev";
function createRoom() {
	return new Request(`${origin}/api/lunch/rooms`, {
		method: "POST",
		headers: {
			Origin: origin,
			"Content-Type": "application/json",
			"CF-Connecting-IP": "203.0.113.7",
		},
		body: JSON.stringify({ title: "점심", hostName: "방장", candidateIds: [] }),
	});
}

beforeEach(() => {
	vi.clearAllMocks();
	party.getServerByName.mockResolvedValue({ initialize: party.initialize });
});

describe("request limits", () => {
	it("rejects room creation over the limit before touching a Durable Object", async () => {
		const limit = vi.fn(async () => ({ success: false }));
		const env = {
			LunchRooms: {},
			ROOM_CREATE_LIMIT: { limit },
		} as unknown as LunchRoomEnvironment;
		const denied = await handleLunchRoomRequest(createRoom(), env);
		expect(denied?.status).toBe(429);
		expect(denied?.headers.get("Retry-After")).toBe("60");
		expect(limit).toHaveBeenCalledExactlyOnceWith({ key: "203.0.113.7" });
		expect(party.getServerByName).not.toHaveBeenCalled();

		limit.mockResolvedValue({ success: true });
		const allowed = await handleLunchRoomRequest(createRoom(), env);
		expect(allowed?.status).toBe(201);
	});

	it("fails open when the limiter or the address is unavailable", async () => {
		const broken = { limit: vi.fn().mockRejectedValue(new Error("down")) };
		expect(await isWithinRequestLimit(broken, createRoom())).toBe(true);
		expect(await isWithinRequestLimit(undefined, createRoom())).toBe(true);
		const denying = { limit: vi.fn(async () => ({ success: false })) };
		expect(await isWithinRequestLimit(denying, new Request(origin))).toBe(true);
	});
});
