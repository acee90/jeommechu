/** 0 to 1 is on the game artwork; -1 to 0 and 1 to 2 are the space around it. */
export type RoomPointer = {
	kind: "move" | "click" | "touch";
	x: number;
	y: number;
};
/** A reaction left where the pointer was. It fades on its own and is never stored. */
export type RoomEffect =
	| { kind: "say"; x: number; y: number; text: string }
	| { kind: SimpleEffectKind; x: number; y: number };
export type RoomCursor = RoomPointer | RoomEffect | { kind: "leave" };

const simpleEffects = [
	"firework",
	"drumroll",
	"clap",
	"please",
	"laugh",
] as const;
export type SimpleEffectKind = (typeof simpleEffects)[number];
export type RoomEffectKind = RoomEffect["kind"];
export const maxSayLength = 30;

/** Client send interval; the last position in an interval is always sent. */
export const cursorIntervalMs = 100;
/** Server allowance per connection: a short burst, then a steady refill. */
export const cursorBurst = 20;
export const cursorRefillPerSecond = 15;
/** Reactions have their own, smaller allowance. */
export const effectBurst = 8;
export const effectRefillPerSecond = 2;

export function isRoomEffect(cursor: RoomCursor): cursor is RoomEffect {
	return (
		cursor.kind === "say" ||
		(simpleEffects as readonly string[]).includes(cursor.kind)
	);
}

/** One line without control or direction-changing characters; null when empty or too long. */
export function normalizeSay(value: unknown): string | null {
	if (typeof value !== "string") return null;
	const line = value
		.replace(
			/[\p{Cc}\p{Zl}\p{Zp}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu,
			" ",
		)
		.replace(/\s+/g, " ")
		.trim();
	return line && line.length <= maxSayLength ? line : null;
}

export function parseRoomCursor(
	value: Record<string, unknown>,
): RoomCursor | null {
	const { kind, x, y } = value;
	if (kind === "leave") return { kind };
	if (
		typeof x !== "number" ||
		typeof y !== "number" ||
		!(x >= -1 && x <= 2 && y >= -1 && y <= 2)
	)
		return null;
	if (kind === "move" || kind === "click" || kind === "touch")
		return { kind, x, y };
	if (kind === "say") {
		const text = normalizeSay(value.text);
		return text ? { kind, x, y, text } : null;
	}
	const effect = simpleEffects.find((name) => name === kind);
	return effect ? { kind: effect, x, y } : null;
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
