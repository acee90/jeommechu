import {
	type CSSProperties,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import type { RoomParticipant } from "@/lib/lunchRoom";
import type { RoomEffect, RoomEffectKind } from "@/lib/roomCursor";
import { type CursorArea, toPixel } from "./cursorArea";
import ReactionArt from "./ReactionArt";
import "./cursor-effects.css";

type ShownEffect = RoomEffect & { key: number; participantId: string };

const durations: Record<RoomEffectKind, number> = {
	say: 5000,
	firework: 1500,
	drumroll: 3000,
	clap: 2000,
	please: 2000,
	laugh: 2000,
};
/** No longer offered, but a tab from before the menu changed can still send these. */
const retired = { please: "🙏", laugh: "😂" };
/** A long message above this height would slide under the title row. */
const belowUnder = 140;
const maxShown = 40;
const sparks = Array.from({ length: 24 }, (_, index) => ({
	angle: `${index * 15}deg`,
	distance: `${index % 2 ? 26 : 44}px`,
}));

/** Holds reactions for as long as each one lasts. Drumrolls last until the draw ends. */
export function useCursorEffects(busy: boolean) {
	const [effects, setEffects] = useState<ShownEffect[]>([]);
	const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
	const sequence = useRef(0);
	const busyRef = useRef(busy);
	const held = useRef(new Set<number>());

	useEffect(() => {
		busyRef.current = busy;
		if (busy || !held.current.size) return;
		const done = new Set(held.current);
		held.current.clear();
		setEffects((current) => current.filter(({ key }) => !done.has(key)));
	}, [busy]);

	const addEffect = useCallback((participantId: string, effect: RoomEffect) => {
		const key = ++sequence.current;
		const timer = setTimeout(() => {
			timers.current.delete(timer);
			if (effect.kind === "drumroll" && busyRef.current) held.current.add(key);
			else setEffects((current) => current.filter((item) => item.key !== key));
		}, durations[effect.kind]);
		timers.current.add(timer);
		setEffects((current) => [
			// One drumroll per person is enough, however long the draw takes.
			...current
				.filter(
					(item) =>
						effect.kind !== "drumroll" ||
						item.kind !== "drumroll" ||
						item.participantId !== participantId,
				)
				.slice(1 - maxShown),
			{ ...effect, key, participantId },
		]);
	}, []);
	const clearEffects = useCallback(() => {
		for (const timer of timers.current) clearTimeout(timer);
		timers.current.clear();
		held.current.clear();
		setEffects([]);
	}, []);
	return { effects, addEffect, clearEffects };
}

function EffectArt({ effect, name }: { effect: ShownEffect; name: string }) {
	const author = <span className="cursor-effect-author">{name}</span>;
	switch (effect.kind) {
		case "say":
			return (
				<span className="cursor-effect-bubble">
					{author}
					{effect.text}
				</span>
			);
		case "drumroll":
			return (
				<span className="cursor-effect-bubble cursor-effect-drum">
					{author}
					<ReactionArt
						kind="drumroll"
						className="reaction-art cursor-effect-drum-icon"
					/>
					{[..."두구두구"].map((letter, index) => (
						<span
							// biome-ignore lint/suspicious/noArrayIndexKey: The letters are fixed.
							key={index}
							className="cursor-effect-beat"
							style={{ animationDelay: `${index * 90}ms` }}
						>
							{letter}
						</span>
					))}
				</span>
			);
		case "firework":
			return (
				<span className="cursor-effect-firework">
					<ReactionArt
						kind="firework"
						className="reaction-art cursor-effect-art"
					/>
					{sparks.map(({ angle, distance }) => (
						<i
							key={angle}
							style={
								{ "--angle": angle, "--distance": distance } as CSSProperties
							}
						/>
					))}
				</span>
			);
		case "clap":
			return (
				<ReactionArt kind="clap" className="reaction-art cursor-effect-art" />
			);
		default:
			return <span className="cursor-effect-art">{retired[effect.kind]}</span>;
	}
}

export default function CursorEffects({
	effects,
	area,
	participants,
	colorOf,
	busy,
}: {
	effects: ShownEffect[];
	area: CursorArea;
	participants: readonly RoomParticipant[];
	colorOf: (id: string) => number;
	/** Reactions turn see-through while a draw runs beneath them. */
	busy: boolean;
}) {
	return (
		<div className="cursor-effects" data-busy={busy || undefined}>
			{effects.map((effect) => {
				const author = participants.find(
					({ id }) => id === effect.participantId,
				);
				if (!author) return null;
				const x = toPixel(area.x, effect.x);
				const y = toPixel(area.y, effect.y);
				return (
					<div
						key={effect.key}
						className="cursor-effect"
						data-kind={effect.kind}
						data-color={colorOf(author.id)}
						data-below={y < belowUnder || undefined}
						style={
							{
								left: x,
								top: y,
								// Wide content opens away from whichever edge is near.
								"--shift": `${(-100 * x) / area.x.panelEnd}%`,
							} as CSSProperties
						}
					>
						<EffectArt effect={effect} name={author.name} />
						{effect.kind !== "say" && effect.kind !== "drumroll" && (
							<span className="cursor-effect-name">{author.name}</span>
						)}
					</div>
				);
			})}
		</div>
	);
}
