import type { DrawView } from "@/lib/drawView";
import { WIDTH } from "@/lib/pinball/board.js";

export type CursorArea = {
	left: number;
	top: number;
	width: number;
	height: number;
	/** The part of the area this screen actually shows. */
	visible: { left: number; top: number; right: number; bottom: number };
};

/** Tall enough for every course viewport; the hidden rest is never sent. */
const courseAspect = 2;

/**
 * The area that means the same thing on every screen. Panels crop and pad each
 * game differently, so positions follow the artwork instead of its panel.
 */
export function findCursorArea(
	host: Element,
	view: DrawView,
): CursorArea | null {
	if (view === "pinball") {
		const course = host.querySelector<SVGSVGElement>("svg.course");
		const box = course?.viewBox.baseVal;
		if (!course || !box?.width) return null;
		const visible = course.getBoundingClientRect();
		const scale = visible.width / box.width;
		const width = WIDTH * scale;
		return {
			left: visible.left - box.x * scale,
			top: visible.top,
			width,
			height: width * courseAspect,
			visible,
		};
	}
	const board = host.querySelector(
		view === "wheel" ? ".picnic-wheel" : ".slot-cabinet",
	);
	if (!board) return null;
	const { left, top, width, height, right, bottom } =
		board.getBoundingClientRect();
	return {
		left,
		top,
		width,
		height,
		visible: { left, top, right, bottom },
	};
}

export function showsPoint({ visible }: CursorArea, x: number, y: number) {
	return (
		x >= visible.left &&
		x <= visible.right &&
		y >= visible.top &&
		y <= visible.bottom
	);
}
