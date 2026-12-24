import { SendHorizontal } from "lucide-react";
import {
	type RefObject,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { DrawView } from "@/lib/drawView";
import { maxSayLength, normalizeSay, type RoomEffect } from "@/lib/roomCursor";
import { boardSelectors, findCursorPanel, locateCursor } from "./cursorArea";
import ReactionArt, { type ReactionArtKind } from "./ReactionArt";
import "./cursor-action-menu.css";

/** Where the menu opened: on the page, and as a position every screen shares. */
type Spot = {
	key: number;
	left: number;
	top: number;
	at: { x: number; y: number };
	/** Only for keyboard use; after a click it would just draw a focus ring. */
	returnFocus: Element | null;
};

/** Clockwise from the top; an arrow key goes straight to its side. */
const actions: {
	kind: ReactionArtKind;
	label: string;
	side: "top" | "right" | "bottom" | "left";
	key: string;
}[] = [
	{ kind: "say", label: "한마디", side: "top", key: "ArrowUp" },
	{ kind: "firework", label: "폭죽", side: "right", key: "ArrowRight" },
	{ kind: "drumroll", label: "두구두구", side: "bottom", key: "ArrowDown" },
	{ kind: "clap", label: "박수", side: "left", key: "ArrowLeft" },
];
const longPressMs = 500;
const pressDistance = 10;
/** Half of the menu with its labels, or of the message box, plus a gap to the screen edge. */
const menuReach = { x: 116, y: 96 };
const sayReach = 136;

function keepInside(position: number, size: number, reach: number) {
	return Math.max(
		Math.min(reach, size / 2),
		Math.min(position, size - Math.min(reach, size / 2)),
	);
}

/** A round menu of reactions, opened by right-click, the menu key or a long touch. */
export default function CursorActionMenu({
	layer,
	view,
	onReact,
	onInteract,
}: {
	layer: RefObject<HTMLElement | null>;
	view: DrawView;
	onReact: (effect: RoomEffect) => void;
	onInteract?: () => void;
}) {
	const [menu, setMenu] = useState<Spot | null>(null);
	const [saying, setSaying] = useState<Spot | null>(null);
	const [text, setText] = useState("");
	const sequence = useRef(0);
	const interact = useRef(onInteract);
	useLayoutEffect(() => {
		interact.current = onInteract;
	});

	useEffect(() => {
		const parent = layer.current?.parentElement;
		if (!parent) return;
		const panel = findCursorPanel(parent);
		let press: { id: number; x: number; y: number } | null = null;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let openedByPress = false;
		function open(
			point: { clientX: number; clientY: number },
			keyboard = false,
		) {
			const at = locateCursor(panel, view, point);
			if (!at) return false;
			interact.current?.();
			setSaying(null);
			setMenu({
				key: ++sequence.current,
				left: point.clientX,
				top: point.clientY,
				at,
				returnFocus: keyboard ? document.activeElement : null,
			});
			return true;
		}
		/** Touches on controls keep their own long press, such as spinning faster. */
		function onBoard(target: EventTarget | null) {
			return (
				target instanceof Element &&
				Boolean(target.closest(boardSelectors[view])) &&
				!target.closest("button, a, input, textarea, [data-hit]")
			);
		}
		/** Lifting the finger clicks whatever part of the new menu is under it. */
		function swallow(event: MouseEvent) {
			event.preventDefault();
			event.stopPropagation();
			stopIgnoring();
		}
		function stopIgnoring() {
			window.removeEventListener("click", swallow, true);
			window.removeEventListener("pointerdown", stopIgnoring, true);
		}
		function ignoreLift() {
			window.addEventListener("click", swallow, true);
			window.addEventListener("pointerdown", stopIgnoring, true);
		}
		function cancel() {
			clearTimeout(timer);
			press = null;
		}
		function down(event: PointerEvent) {
			cancel();
			openedByPress = false;
			if (
				event.pointerType !== "touch" ||
				!event.isPrimary ||
				!onBoard(event.target)
			)
				return;
			const { clientX, clientY } = event;
			press = { id: event.pointerId, x: clientX, y: clientY };
			timer = setTimeout(() => {
				press = null;
				openedByPress = open({ clientX, clientY });
				if (openedByPress) ignoreLift();
			}, longPressMs);
		}
		function move(event: PointerEvent) {
			if (
				press?.id === event.pointerId &&
				Math.hypot(event.clientX - press.x, event.clientY - press.y) >
					pressDistance
			)
				cancel();
		}
		function context(event: MouseEvent) {
			if (event.defaultPrevented || !(event.target instanceof Element)) return;
			if ((event as PointerEvent).pointerType === "touch") {
				// Android reports a long touch here too, sometimes before our timer.
				if (!onBoard(event.target)) return;
				cancel();
				if (!openedByPress && open(event)) {
					openedByPress = true;
					ignoreLift();
				}
				if (openedByPress) event.preventDefault();
				return;
			}
			if (
				(event.button === 2 && event.shiftKey) ||
				event.target.closest("input, textarea, a") ||
				document.getSelection()?.toString()
			)
				return;
			const keyboard =
				event.button !== 2 && !(event as PointerEvent).pointerType;
			if (open(event, keyboard)) event.preventDefault();
		}
		panel.addEventListener("pointerdown", down);
		panel.addEventListener("pointermove", move);
		panel.addEventListener("pointerup", cancel);
		panel.addEventListener("pointercancel", cancel);
		panel.addEventListener("contextmenu", context);
		return () => {
			cancel();
			stopIgnoring();
			panel.removeEventListener("pointerdown", down);
			panel.removeEventListener("pointermove", move);
			panel.removeEventListener("pointerup", cancel);
			panel.removeEventListener("pointercancel", cancel);
			panel.removeEventListener("contextmenu", context);
		};
	}, [layer, view]);

	const chosen = useRef<ReactionArtKind | null>(null);
	function choose(kind: ReactionArtKind) {
		if (!menu) return;
		chosen.current = kind;
		if (kind === "say") {
			setText("");
			setSaying(menu);
		} else onReact({ kind, ...menu.at });
	}
	function focusBack(spot: Spot) {
		if (spot.returnFocus instanceof HTMLElement)
			spot.returnFocus.focus({ preventScroll: true });
	}
	const message = normalizeSay(text);

	if (!menu && !saying) return null;
	// Outside the panel, so using these never counts as pointing at the game.
	return createPortal(
		<>
			{menu && (
				<DropdownMenu
					key={`menu-${menu.key}`}
					open
					modal={false}
					onOpenChange={(open) => {
						if (!open) setMenu(null);
					}}
				>
					{/* The menu shifts away from screen edges; this stays where the reaction lands. */}
					<span
						className="cursor-menu-spot"
						style={{ left: menu.left, top: menu.top }}
					/>
					<DropdownMenuTrigger asChild>
						<span
							className="cursor-menu-anchor"
							style={{
								left: keepInside(menu.left, window.innerWidth, menuReach.x),
								top: keepInside(menu.top, window.innerHeight, menuReach.y),
							}}
						/>
					</DropdownMenuTrigger>
					<DropdownMenuContent
						className="cursor-menu"
						aria-label="반응 남기기"
						aria-labelledby={undefined}
						align="center"
						sideOffset={-62}
						avoidCollisions={false}
						onContextMenu={(event) => event.preventDefault()}
						onClick={(event) => {
							if (event.target === event.currentTarget) setMenu(null);
						}}
						onKeyDownCapture={(event) => {
							const index = actions.findIndex(({ key }) => key === event.key);
							if (index < 0) return;
							event.preventDefault();
							// The list order the menu itself would follow is not the layout.
							event.stopPropagation();
							event.currentTarget
								.querySelectorAll<HTMLElement>("[role=menuitem]")
								[index].focus();
						}}
						onCloseAutoFocus={(event) => {
							event.preventDefault();
							const kind = chosen.current;
							chosen.current = null;
							if (
								kind !== "say" &&
								(!document.activeElement ||
									document.activeElement === document.body)
							)
								focusBack(menu);
						}}
					>
						{actions.map(({ kind, label, side }) => (
							<DropdownMenuItem
								key={kind}
								className="cursor-menu-item"
								data-direction={side}
								onPointerUp={(event) => {
									// Dragging to a button and letting go picks it. Letting go
									// where the press began does not, even if a button is there.
									if (
										event.button === 2 &&
										Math.hypot(
											event.clientX - menu.left,
											event.clientY - menu.top,
										) <= pressDistance
									)
										event.preventDefault();
								}}
								onSelect={() => choose(kind)}
							>
								<ReactionArt kind={kind} />
								<span className="cursor-menu-label">{label}</span>
							</DropdownMenuItem>
						))}
					</DropdownMenuContent>
				</DropdownMenu>
			)}
			{saying && (
				<form
					key={`say-${saying.key}`}
					className="cursor-say"
					aria-label="한마디 남기기"
					style={{
						left: keepInside(saying.left, window.innerWidth, sayReach),
						// The upper part of a phone stays visible above its keyboard.
						top: Math.min(
							keepInside(saying.top, window.innerHeight, 40),
							window.matchMedia("(pointer: coarse)").matches
								? window.innerHeight * 0.35
								: Infinity,
						),
					}}
					onSubmit={(event) => {
						event.preventDefault();
						if (!message) return;
						onReact({ kind: "say", ...saying.at, text: message });
						setSaying(null);
						focusBack(saying);
					}}
					onKeyDown={(event) => {
						if (event.nativeEvent.isComposing) {
							// Enter only finishes the Korean syllable here.
							if (event.key === "Enter") event.preventDefault();
							return;
						}
						if (event.key !== "Escape") return;
						event.stopPropagation();
						setSaying(null);
						focusBack(saying);
					}}
					onBlur={(event) => {
						// Switching browser tabs keeps the draft; moving on closes it.
						if (
							document.hasFocus() &&
							!event.currentTarget.contains(event.relatedTarget)
						)
							setSaying(null);
					}}
				>
					<Input
						autoFocus
						value={text}
						maxLength={maxSayLength}
						aria-label="한마디"
						placeholder="5초 뒤 사라져요"
						autoComplete="off"
						enterKeyHint="send"
						onChange={(event) => setText(event.target.value)}
					/>
					<Button
						type="submit"
						size="icon"
						className="cursor-say-send"
						aria-label="한마디 남기기"
						disabled={!message}
					>
						<SendHorizontal size={18} aria-hidden="true" />
					</Button>
				</form>
			)}
		</>,
		document.body,
	);
}
