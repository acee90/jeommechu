// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SharedCursors from "../src/components/features/SharedCursors";
import type { RoomSnapshot } from "../src/lib/lunchRoom";
import type { RoomCursor } from "../src/lib/roomCursor";

const participants = [
	{ id: "me", name: "나", isHost: true },
	{ id: "minji", name: "민지", isHost: false },
];
let listen: (id: string, cursor: RoomCursor) => void;
const stop = vi.fn();
const sendCursor = vi.fn();

function show(people = participants) {
	const room = {
		snapshot: { participants: people } as RoomSnapshot,
		self: { id: "me", isHost: true },
		connection: "connected" as const,
		sendCursor,
		watchCursors: (listener: typeof listen) => {
			listen = listener;
			return stop;
		},
	};
	return (
		<section data-testid="host">
			<div className="slot-cabinet" />
			<SharedCursors room={room} view="slot-v1" />
		</section>
	);
}
function pointer(type: string, x: number, y: number, pointerType = "mouse") {
	const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
	Object.assign(event, { pointerType, pointerId: 1, isPrimary: true });
	act(() => {
		screen.getByTestId("host").dispatchEvent(event);
	});
}

beforeEach(() => {
	vi.useFakeTimers();
	vi.clearAllMocks();
	// The machine sits in a panel with 50px on the left and 150px on the right.
	vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
		function (this: HTMLElement) {
			return this.className === "slot-cabinet"
				? new DOMRect(100, 100, 200, 100)
				: new DOMRect(50, 100, 400, 100);
		},
	);
});
afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe("shared cursors", () => {
	it("sends board fractions at a limited rate, keeping the last position", () => {
		render(show());
		for (let step = 0; step <= 10; step++)
			pointer("pointermove", 100 + step, 150);
		act(() => vi.advanceTimersByTime(0));
		pointer("pointermove", 200, 150);
		pointer("pointermove", 300, 200);
		act(() => vi.advanceTimersByTime(100));
		expect(sendCursor.mock.calls).toEqual([
			[{ kind: "move", x: 0.05, y: 0.5 }],
			[{ kind: "move", x: 1, y: 1 }],
		]);
		pointer("pointermove", 460, 150);
		expect(sendCursor).toHaveBeenLastCalledWith({ kind: "leave" });
		act(() => vi.advanceTimersByTime(5000));
		expect(sendCursor).toHaveBeenCalledTimes(3);
	});

	it("sends the space around the machine, up to the panel edges", () => {
		render(show());
		for (const x of [50, 75, 375, 450]) {
			pointer("pointermove", x, 150);
			act(() => vi.advanceTimersByTime(100));
		}
		expect(sendCursor.mock.calls.map(([cursor]) => cursor.x)).toEqual([
			-1, -0.5, 1.5, 2,
		]);
	});

	it("sends a touch only for a tap, not for a drag or scroll", () => {
		render(show());
		pointer("pointerdown", 150, 150, "touch");
		pointer("pointermove", 150, 180, "touch");
		pointer("pointerup", 150, 180, "touch");
		expect(sendCursor).not.toHaveBeenCalled();
		pointer("pointerdown", 150, 150, "touch");
		pointer("pointerup", 151, 150, "touch");
		expect(sendCursor.mock.calls).toEqual([
			[{ kind: "touch", x: 0.255, y: 0.5 }],
		]);
	});

	it("sends nothing while nobody else is in the room", () => {
		render(show(participants.slice(0, 1)));
		pointer("pointermove", 150, 150);
		act(() => vi.advanceTimersByTime(200));
		expect(sendCursor).not.toHaveBeenCalled();
	});

	it("shows another participant until they leave, go idle or disconnect", () => {
		const view = render(show());
		const name = () => view.container.querySelector(".shared-cursor-name");
		const move = { kind: "move", x: 0.5, y: 0.5 } as const;
		act(() => listen("minji", move));
		expect(name()?.textContent).toBe("민지");
		act(() => listen("minji", { kind: "leave" }));
		expect(name()).toBeNull();
		act(() => listen("minji", move));
		act(() => vi.advanceTimersByTime(8000));
		expect(name()).toBeNull();
		act(() => listen("stranger", move));
		expect(name()).toBeNull();
		act(() => listen("minji", move));
		view.rerender(show(participants.slice(0, 1)));
		expect(name()).toBeNull();
		view.unmount();
		expect(stop).toHaveBeenCalledOnce();
	});
});
