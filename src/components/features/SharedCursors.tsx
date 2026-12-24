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
import { findCursorArea, showsPoint } from "./cursorArea";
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

/** Shows other participants' pointers over the board. Never takes input itself. */
export default function SharedCursors({
	room,
	view,
}: {
	room: Room;
	view: DrawView;
}) {
	const layer = useRef<HTMLDivElement>(null);
	const [cursors, setCursors] = useState<Record<string, Shown>>({});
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

	/** Keeps the layer over the artwork, whatever moved or resized it. */
	const place = useCallback(() => {
		const element = layer.current;
		const host = element?.parentElement;
		const area = host && findCursorArea(host, view);
		if (!element || !host) return null;
		element.hidden = !area;
		if (!area) return null;
		const origin = host.getBoundingClientRect();
		element.style.left = `${area.left - origin.left - host.clientLeft}px`;
		element.style.top = `${area.top - origin.top - host.clientTop}px`;
		element.style.width = `${area.width}px`;
		element.style.height = `${area.height}px`;
		return area;
	}, [view]);
	useLayoutEffect(() => {
		place();
	});
	useEffect(() => {
		const host = layer.current?.parentElement;
		if (!host || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(() => place());
		observer.observe(host);
		return () => observer.disconnect();
	}, [place]);

	useEffect(() => {
		if (!connected) return;
		const timers = new Map<string, ReturnType<typeof setTimeout>>();
		function remove(id: string) {
			clearTimeout(timers.get(id));
			timers.delete(id);
			setCursors(({ [id]: _, ...rest }) => rest);
		}
		const stop = watch.current((id, cursor) => {
			const area = place();
			if (
				cursor.kind === "leave" ||
				!area ||
				!showsPoint(
					area,
					area.left + cursor.x * area.width,
					area.top + cursor.y * area.height,
				)
			) {
				remove(id);
				return;
			}
			clearTimeout(timers.get(id));
			timers.set(
				id,
				setTimeout(
					() => remove(id),
					cursor.kind === "touch" ? touchMs : idleMs,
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
	}, [connected, place]);

	useEffect(() => {
		const host = layer.current?.parentElement;
		if (!host || !connected || !hasAudience) return;
		let inside = false;
		let sentAt = -Infinity;
		let next: Point | null = null;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let press: { id: number; x: number; y: number } | null = null;
		function locate(event: PointerEvent) {
			const area = host && findCursorArea(host, view);
			if (
				!area?.width ||
				!area.height ||
				!showsPoint(area, event.clientX, event.clientY)
			)
				return null;
			const x = (event.clientX - area.left) / area.width;
			const y = (event.clientY - area.top) / area.height;
			return x >= 0 && x <= 1 && y >= 0 && y <= 1
				? { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) }
				: null;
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
				if (!cursor || id === selfId) return null;
				const index = members.findIndex((member) => member.id === id);
				return (
					<div
						key={id}
						className="shared-cursor"
						data-kind={cursor.kind}
						data-color={Math.max(0, index) % colorCount}
						data-flip={cursor.x > 0.7 || undefined}
						style={{
							transform: `translate(${cursor.x * 100}cqw, ${cursor.y * 100}cqh)`,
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
