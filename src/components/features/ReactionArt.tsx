import type { SVGProps } from "react";
import "./reaction-art.css";

export type ReactionArtKind = "say" | "firework" | "drumroll" | "clap";

const fingers = ["M11 20V9.5", "M15.2 20V7", "M19.4 20V9.5"];
const thumb = "M10.5 21.5 6 16.5";
const palm = "M12.8 21.5h4.8";

/** Each part is an ink stroke under a narrower colored one, so fingers stay apart. */
function Hand({ className }: { className: string }) {
	return (
		<g className={className}>
			<path className="reaction-palm-edge" d={palm} />
			{[thumb, ...fingers].map((d) => (
				<g key={d}>
					<path className="reaction-finger-edge" d={d} />
					<path className="reaction-finger" d={d} />
				</g>
			))}
			<path className="reaction-palm" d={palm} />
		</g>
	);
}

const art = {
	say: (
		<>
			<path
				className="reaction-gold"
				d="M7 5.5h18a4 4 0 0 1 4 4V19a4 4 0 0 1-4 4H16l-6 5v-5H7a4 4 0 0 1-4-4V9.5a4 4 0 0 1 4-4Z"
			/>
			<path
				className="reaction-dots"
				d="M10 14.3h.01M16 14.3h.01M22 14.3h.01"
			/>
		</>
	),
	firework: (
		<>
			<path className="reaction-orange" d="M3.5 28.5 10 11.5 20.5 22Z" />
			<path className="reaction-line" d="m7.3 18.6 6.2 6.2" />
			<path
				className="reaction-cream"
				d="M10 11.5c2-2 12.5 8.5 10.5 10.5S8 13.5 10 11.5Z"
			/>
			<path
				className="reaction-line"
				d="M17 11c.5-2.5-1-4 .5-7M21 15c2.5-.5 4 1 7-.5"
			/>
			<circle className="reaction-gold" cx="23.5" cy="8.5" r="2.4" />
			<path className="reaction-spark" d="M10.5 5.5h.01M26.5 20.5h.01" />
		</>
	),
	drumroll: (
		<>
			<path
				className="reaction-orange"
				d="M4.5 16.5V24c0 2.8 5 4.8 11.5 4.8S27.5 26.8 27.5 24v-7.5"
			/>
			<path className="reaction-line" d="m5 23.5 5.5-3.5 5.5 6 5.5-6 5.5 3.5" />
			<ellipse
				className="reaction-cream"
				cx="16"
				cy="16.5"
				rx="11.5"
				ry="4.8"
			/>
			<path className="reaction-line" d="M6 5.5 18.5 16M26 5.5 13.5 16" />
			<circle className="reaction-gold" cx="5.5" cy="5" r="2.2" />
			<circle className="reaction-gold" cx="26.5" cy="5" r="2.2" />
		</>
	),
	clap: (
		<>
			<Hand className="reaction-hand-back" />
			<Hand className="reaction-hand-front" />
			<path className="reaction-line" d="m24 5 1.5-3M27.5 8.5l3-1.5" />
		</>
	),
} satisfies Record<ReactionArtKind, React.ReactNode>;

/** The same drawing in the menu and on the board, whatever emoji a device ships. */
export default function ReactionArt({
	kind,
	...props
}: { kind: ReactionArtKind } & SVGProps<SVGSVGElement>) {
	return (
		<svg
			className="reaction-art"
			viewBox="0 0 32 32"
			aria-hidden="true"
			{...props}
		>
			{art[kind]}
		</svg>
	);
}
