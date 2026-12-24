// @vitest-environment jsdom
import {
	act,
	cleanup,
	fireEvent,
	render,
	screen,
} from "@testing-library/react";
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

function show(people = participants, busy = false) {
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
			<SharedCursors room={room} view="slot-v1" busy={busy} />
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
	vi.stubGlobal("matchMedia", () => ({ matches: false }));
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
	vi.unstubAllGlobals();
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

	const effects = () =>
		[...document.querySelectorAll<HTMLElement>(".cursor-effect")].map(
			({ dataset }) => dataset.kind,
		);

	it("leaves a message from the right-click menu for five seconds", () => {
		render(show());
		fireEvent.contextMenu(screen.getByTestId("host"), {
			button: 2,
			clientX: 200,
			clientY: 150,
		});
		fireEvent.click(screen.getByRole("menuitem", { name: "한마디" }));
		const input = screen.getByRole("textbox", { name: "한마디" });
		fireEvent.change(input, { target: { value: "국밥 가자" } });
		fireEvent.submit(input);
		expect(sendCursor).toHaveBeenCalledWith({
			kind: "say",
			x: 0.5,
			y: 0.5,
			text: "국밥 가자",
		});
		expect(effects()).toEqual(["say"]);
		act(() => vi.advanceTimersByTime(4900));
		expect(effects()).toEqual(["say"]);
		act(() => vi.advanceTimersByTime(100));
		expect(effects()).toEqual([]);
	});

	it("keeps a drumroll until the draw ends", () => {
		const view = render(show(participants, true));
		act(() => listen("minji", { kind: "drumroll", x: 0.5, y: 0.5 }));
		act(() => vi.advanceTimersByTime(10_000));
		expect(effects()).toEqual(["drumroll"]);
		view.rerender(show(participants, false));
		expect(effects()).toEqual([]);
		act(() => listen("minji", { kind: "drumroll", x: 0.5, y: 0.5 }));
		act(() => vi.advanceTimersByTime(3000));
		expect(effects()).toEqual([]);
	});

	it("opens on a long touch of the board, not on a scroll", () => {
		render(show());
		const board = document.querySelector(".slot-cabinet") as HTMLElement;
		function touch(type: string, y: number) {
			const event = new MouseEvent(type, {
				bubbles: true,
				clientX: 200,
				clientY: y,
			});
			Object.assign(event, {
				pointerType: "touch",
				pointerId: 1,
				isPrimary: true,
			});
			act(() => {
				board.dispatchEvent(event);
			});
		}
		touch("pointerdown", 150);
		touch("pointermove", 180);
		act(() => vi.advanceTimersByTime(600));
		expect(screen.queryByRole("menu")).toBeNull();
		touch("pointerdown", 150);
		act(() => vi.advanceTimersByTime(600));
		touch("pointerup", 150);
		fireEvent.click(screen.getByRole("menu"));
		expect(screen.getByRole("menu")).toBeTruthy();
	});

	it("goes to each side by arrow key and ignores letting go where the menu opened", () => {
		render(show());
		fireEvent.contextMenu(screen.getByTestId("host"), {
			button: 2,
			clientX: 200,
			clientY: 150,
		});
		for (const [key, name] of [
			["ArrowLeft", "박수"],
			["ArrowUp", "한마디"],
			["ArrowDown", "두구두구"],
			["ArrowRight", "폭죽"],
		]) {
			fireEvent.keyDown(document.activeElement ?? document.body, { key });
			expect(document.activeElement?.textContent).toBe(name);
		}
		const firework = screen.getByRole("menuitem", { name: "폭죽" });
		function letGo(clientX: number) {
			const event = new MouseEvent("pointerup", {
				bubbles: true,
				cancelable: true,
				button: 2,
				clientX,
				clientY: 150,
			});
			act(() => {
				firework.dispatchEvent(event);
			});
		}
		letGo(203);
		expect(effects()).toEqual([]);
		letGo(240);
		expect(effects()).toEqual(["firework"]);
	});
});
