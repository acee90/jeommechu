/** Positions are fractions of the game board, so every screen size agrees. */
export type RoomCursor =
	| { kind: "move" | "click" | "touch"; x: number; y: number }
	| { kind: "leave" };

/** Client send interval; the last position in an interval is always sent. */
export const cursorIntervalMs = 100;
/** Server allowance per connection: a short burst, then a steady refill. */
export const cursorBurst = 20;
export const cursorRefillPerSecond = 15;

export function parseRoomCursor(
	value: Record<string, unknown>,
): RoomCursor | null {
	const { kind, x, y } = value;
	if (kind === "leave") return { kind };
	if (
		(kind !== "move" && kind !== "click" && kind !== "touch") ||
		typeof x !== "number" ||
		typeof y !== "number" ||
		!(x >= 0 && x <= 1 && y >= 0 && y <= 1)
	)
		return null;
	return { kind, x, y };
}

const preferenceKey = "lunch-room-cursors";

export function readCursorPreference(): boolean {
	try {
		return localStorage.getItem(preferenceKey) !== "off";
	} catch {
		return true;
	}
}

export function saveCursorPreference(show: boolean) {
	try {
		localStorage.setItem(preferenceKey, show ? "on" : "off");
	} catch {
		// The choice still applies until the page closes.
	}
}
