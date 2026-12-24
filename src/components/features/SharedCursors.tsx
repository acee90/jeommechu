import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import type { useLunchRoom } from "@/hooks/useLunchRoom";
import type { DrawView } from "@/lib/drawView";
import { cursorIntervalMs, type RoomCursor } from "@/lib/roomCursor";
import {
	type CursorArea,
	findCursorArea,
	toFraction,
	toPixel,
} from "./cursorArea";
import "./shared-cursors.css";

type Point = Exclude<RoomCursor, { kind: "leave" }>;
type Shown = Point & { taps: number };
type Room = Pick<
	ReturnType<typeof useLunchRoom>,
	"snapshot" | "self" | "connection" | "sendCursor" | "watchCursors"
>;

const colorCount = 8;
const idleMs = 8000;
const touchMs = 1600;
const tapDistance = 10;
const arrowWidth = 16;

function findPanel(parent: HTMLElement) {
	return parent.closest<HTMLElement>(".room-lifecycle-panel") ?? parent;
}

/** Shows other participants' pointers over the game panel. Never takes input itself. */
export default function SharedCursors({
	room,
	view,
	busy = false,
}: {
	room: Room;
	view: DrawView;
	/** During a draw, resting pointers clear off the board sooner. */
	busy?: boolean;
}) {
	const layer = useRef<HTMLDivElement>(null);
	const [cursors, setCursors] = useState<Record<string, Shown>>({});
	const [area, setArea] = useState<CursorArea | null>(null);
	const connected = room.connection === "connected";
	const participants = room.snapshot?.participants ?? [];
	const selfId = room.self?.id;
	const hasAudience = participants.some(({ id }) => id !== selfId);
	const { sendCursor, watchCursors } = room;
	const send = useRef(sendCursor);
	const watch = useRef(watchCursors);
	useLayoutEffect(() => {
		send.current = sendCursor;
		watch.current = watchCursors;
	});

	/** Lays the layer over the panel and measures where the artwork sits in it. */
	const measure = useCallback(() => {
		const element = layer.current;
		const parent = element?.parentElement;
		const panel = parent && findPanel(parent);
		const next = panel ? findCursorArea(panel, view) : null;
		if (element && parent && panel) {
			const outer = panel.getBoundingClientRect();
			const origin = parent.getBoundingClientRect();
			element.style.left = `${outer.left - origin.left - parent.clientLeft}px`;
			element.style.top = `${outer.top - origin.top - parent.clientTop}px`;
			element.style.width = `${outer.width}px`;
			element.style.height = `${outer.height}px`;
		}
		setArea((current) =>
			JSON.stringify(current) === JSON.stringify(next) ? current : next,
		);
	}, [view]);
	useLayoutEffect(() => {
		measure();
	});
	useEffect(() => {
		const parent = layer.current?.parentElement;
		if (!parent || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(() => measure());
		observer.observe(parent);
		observer.observe(findPanel(parent));
		return () => observer.disconnect();
	}, [measure]);

	const busyRef = useRef(busy);
	useEffect(() => {
		busyRef.current = busy;
		if (busy) setCursors({});
	}, [busy]);

	useEffect(() => {
		if (!connected) return;
		const timers = new Map<string, ReturnType<typeof setTimeout>>();
		function remove(id: string) {
			clearTimeout(timers.get(id));
			timers.delete(id);
			setCursors(({ [id]: _, ...rest }) => rest);
		}
		const stop = watch.current((id, cursor) => {
			if (cursor.kind === "leave") {
				remove(id);
				return;
			}
			clearTimeout(timers.get(id));
			timers.set(
				id,
				setTimeout(
					() => remove(id),
					cursor.kind === "touch" || busyRef.current ? touchMs : idleMs,
				),
			);
			setCursors((current) => ({
				...current,
				[id]: {
					...cursor,
					taps: (current[id]?.taps ?? 0) + Number(cursor.kind !== "move"),
				},
			}));
		});
		return () => {
			stop();
			for (const timer of timers.values()) clearTimeout(timer);
			setCursors({});
		};
	}, [connected]);

	useEffect(() => {
		const parent = layer.current?.parentElement;
		if (!parent || !connected || !hasAudience) return;
		const host = findPanel(parent);
		let inside = false;
		let sentAt = -Infinity;
		let next: Point | null = null;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let press: { id: number; x: number; y: number } | null = null;
		function locate(event: PointerEvent) {
			const area = host && findCursorArea(host, view);
			if (!host || !area) return null;
			const origin = host.getBoundingClientRect();
			const x = toFraction(area.x, event.clientX - origin.left);
			const y = toFraction(area.y, event.clientY - origin.top);
			return x === null || y === null ? null : { x, y };
		}
		function flush() {
			timer = undefined;
			if (!next) return;
			sentAt = performance.now();
			send.current(next);
			next = null;
		}
		function leave() {
			clearTimeout(timer);
			timer = undefined;
			next = null;
			if (!inside) return;
			inside = false;
			send.current({ kind: "leave" });
		}
		function move(event: PointerEvent) {
			if (event.pointerType === "touch") return;
			const point = locate(event);
			if (!point) {
				leave();
				return;
			}
			inside = true;
			next = { kind: "move", ...point };
			timer ??= setTimeout(
				flush,
				Math.max(0, sentAt + cursorIntervalMs - performance.now()),
			);
		}
		function down(event: PointerEvent) {
			press = event.isPrimary
				? { id: event.pointerId, x: event.clientX, y: event.clientY }
				: null;
		}
		// A scroll ends in pointercancel, so only real taps reach pointerup.
		function up(event: PointerEvent) {
			const start = press;
			press = null;
			const point = locate(event);
			if (
				!point ||
				start?.id !== event.pointerId ||
				Math.hypot(event.clientX - start.x, event.clientY - start.y) >
					tapDistance
			)
				return;
			const touch = event.pointerType === "touch";
			next = { kind: touch ? "touch" : "click", ...point };
			if (!touch) inside = true;
			clearTimeout(timer);
			flush();
		}
		function hide() {
			if (document.hidden) leave();
		}
		host.addEventListener("pointermove", move);
		host.addEventListener("pointerleave", leave);
		host.addEventListener("pointerdown", down);
		host.addEventListener("pointerup", up);
		document.addEventListener("visibilitychange", hide);
		return () => {
			leave();
			host.removeEventListener("pointermove", move);
			host.removeEventListener("pointerleave", leave);
			host.removeEventListener("pointerdown", down);
			host.removeEventListener("pointerup", up);
			document.removeEventListener("visibilitychange", hide);
		};
	}, [connected, hasAudience, view]);

	const members = room.snapshot?.members ?? participants;
	return (
		<div ref={layer} className="shared-cursors" aria-hidden="true">
			{participants.map(({ id, name }) => {
				const cursor = cursors[id];
				if (!area || !cursor || id === selfId) return null;
				const x = Math.min(
					toPixel(area.x, cursor.x),
					area.x.panelEnd - arrowWidth,
				);
				const y = toPixel(area.y, cursor.y);
				const index = members.findIndex((member) => member.id === id);
				return (
					<div
						key={id}
						className="shared-cursor"
						data-kind={cursor.kind}
						data-color={Math.max(0, index) % colorCount}
						data-flip={x > area.x.panelEnd * 0.7 || undefined}
						style={{
							transform: `translate(${x}px, ${y}px)`,
						}}
					>
						{cursor.taps > 0 && (
							<span key={cursor.taps} className="shared-cursor-tap" />
						)}
						{cursor.kind !== "touch" && (
							<svg viewBox="0 0 16 18" width="16" height="18">
								<title>{name}</title>
								<path d="M1 1 15 9 8.5 10.5 5.5 17Z" />
							</svg>
						)}
						<span className="shared-cursor-name">{name}</span>
					</div>
				);
			})}
		</div>
	);
}
