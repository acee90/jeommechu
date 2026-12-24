import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import type { useLunchRoom } from "@/hooks/useLunchRoom";
import type { DrawView } from "@/lib/drawView";
import {
	cursorIntervalMs,
	isRoomEffect,
	type RoomEffect,
	type RoomPointer,
} from "@/lib/roomCursor";
import CursorActionMenu from "./CursorActionMenu";
import CursorEffects, { useCursorEffects } from "./CursorEffects";
import {
	type CursorArea,
	findCursorArea,
	findCursorPanel,
	locateCursor,
	toPixel,
} from "./cursorArea";
import "./shared-cursors.css";

type Shown = RoomPointer & { taps: number };
type Room = Pick<
	ReturnType<typeof useLunchRoom>,
	"snapshot" | "self" | "connection" | "sendCursor" | "watchCursors"
>;

const colorCount = 8;
const idleMs = 8000;
const touchMs = 1600;
const tapDistance = 10;
const arrowWidth = 16;

/** Shows everyone's pointers and reactions over the game panel. The layer itself never takes input. */
export default function SharedCursors({
	room,
	view,
	busy = false,
	onInteract,
}: {
	room: Room;
	view: DrawView;
	/** During a draw, resting pointers clear off the board sooner. */
	busy?: boolean;
	/** The reaction menu took focus, so a finished draw must not steal it. */
	onInteract?: () => void;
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
		const panel = parent && findCursorPanel(parent);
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
		observer.observe(findCursorPanel(parent));
		return () => observer.disconnect();
	}, [measure]);

	const { effects, addEffect, clearEffects } = useCursorEffects(busy);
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
			if (isRoomEffect(cursor)) {
				addEffect(id, cursor);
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
			clearEffects();
		};
	}, [connected, addEffect, clearEffects]);

	useEffect(() => {
		const parent = layer.current?.parentElement;
		if (!parent || !connected || !hasAudience) return;
		const host = findCursorPanel(parent);
		let inside = false;
		let sentAt = -Infinity;
		let next: RoomPointer | null = null;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let press: { id: number; x: number; y: number } | null = null;
		function locate(event: PointerEvent) {
			return locateCursor(host, view, event);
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
			press =
				event.isPrimary && event.button === 0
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
	const colorOf = (id: string) =>
		Math.max(
			0,
			members.findIndex((member) => member.id === id),
		) % colorCount;
	const lastSaid = [...effects]
		.reverse()
		.find((effect) => effect.kind === "say" && effect.participantId !== selfId);
	const author = participants.find(({ id }) => id === lastSaid?.participantId);
	function react(effect: RoomEffect) {
		if (!selfId) return;
		addEffect(selfId, effect);
		sendCursor(effect);
	}
	return (
		<>
			<div ref={layer} className="shared-cursors" aria-hidden="true">
				{area && (
					<CursorEffects
						effects={effects}
						area={area}
						participants={participants}
						colorOf={colorOf}
						busy={busy}
					/>
				)}
				{participants.map(({ id, name }) => {
					const cursor = cursors[id];
					if (!area || !cursor || id === selfId) return null;
					const x = Math.min(
						toPixel(area.x, cursor.x),
						area.x.panelEnd - arrowWidth,
					);
					const y = toPixel(area.y, cursor.y);
					return (
						<div
							key={id}
							className="shared-cursor"
							data-kind={cursor.kind}
							data-color={colorOf(id)}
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
			<output className="sr-only">
				{lastSaid?.kind === "say" &&
					author &&
					`${author.name}: ${lastSaid.text}`}
			</output>
			{connected && selfId && (
				<CursorActionMenu
					layer={layer}
					view={view}
					onReact={react}
					onInteract={onInteract}
				/>
			)}
		</>
	);
}
