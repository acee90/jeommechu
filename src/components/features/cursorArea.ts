import type { DrawView } from "@/lib/drawView";
import { WIDTH } from "@/lib/pinball/board.js";

/** One direction of the game panel, in pixels from the panel's edge. */
type Axis = {
	/** Where the artwork starts, how long it is and where it stops being shown. */
	start: number;
	length: number;
	shownEnd: number;
	panelEnd: number;
};
export type CursorArea = { x: Axis; y: Axis };

export const boardSelectors: Record<DrawView, string> = {
	wheel: ".picnic-wheel",
	"slot-v1": ".slot-cabinet",
	pinball: ".pinball-body",
};

/** The part of the page that shares pointers, given where the layer sits. */
export function findCursorPanel(parent: HTMLElement) {
	return parent.closest<HTMLElement>(".room-lifecycle-panel") ?? parent;
}

/** Tall enough for every course viewport. */
const courseAspect = 2;

function axis(
	panelStart: number,
	panelEnd: number,
	start: number,
	length: number,
	shownEnd: number,
): Axis {
	return {
		start: start - panelStart,
		length,
		shownEnd: shownEnd - panelStart,
		panelEnd: panelEnd - panelStart,
	};
}

/**
 * Panels crop and pad each game differently. Positions on the artwork (0 to 1)
 * follow the artwork, so they mean the same thing on every screen. The space
 * around it (-1 to 0 and 1 to 2) stretches to whatever margin a screen has.
 */
export function findCursorArea(
	panel: Element,
	view: DrawView,
): CursorArea | null {
	const outer = panel.getBoundingClientRect();
	if (view === "pinball") {
		const course = panel.querySelector<SVGSVGElement>("svg.course");
		const box = course?.viewBox.baseVal;
		if (course && box?.width) {
			const shown = course.getBoundingClientRect();
			const scale = shown.width / box.width;
			const width = WIDTH * scale;
			const left = shown.left - box.x * scale;
			return {
				x: axis(outer.left, outer.right, left, width, left + width),
				y: axis(
					outer.top,
					outer.bottom,
					shown.top,
					width * courseAspect,
					shown.bottom,
				),
			};
		}
	}
	const board = panel.querySelector(boardSelectors[view]);
	if (!board) return null;
	const inner = board.getBoundingClientRect();
	if (!inner.width || !inner.height) return null;
	return {
		x: axis(outer.left, outer.right, inner.left, inner.width, inner.right),
		y: axis(outer.top, outer.bottom, inner.top, inner.height, inner.bottom),
	};
}

/** Null outside the panel or while no board is shown. */
export function locateCursor(
	panel: Element,
	view: DrawView,
	{ clientX, clientY }: { clientX: number; clientY: number },
): { x: number; y: number } | null {
	const area = findCursorArea(panel, view);
	if (!area) return null;
	const origin = panel.getBoundingClientRect();
	const x = toFraction(area.x, clientX - origin.left);
	const y = toFraction(area.y, clientY - origin.top);
	return x === null || y === null ? null : { x, y };
}

/** Null outside the panel. */
export function toFraction(
	{ start, length, shownEnd, panelEnd }: Axis,
	pixel: number,
): number | null {
	if (pixel < 0 || pixel > panelEnd) return null;
	const value =
		pixel < start
			? pixel / start - 1
			: pixel <= shownEnd
				? (pixel - start) / length
				: 1 + (pixel - shownEnd) / (panelEnd - shownEnd);
	return Number(Math.min(2, Math.max(-1, value)).toFixed(4));
}

/** Artwork that this screen cuts off is shown at the cut. */
export function toPixel(
	{ start, length, shownEnd, panelEnd }: Axis,
	fraction: number,
): number {
	if (fraction < 0) return Math.max(0, start) * (1 + fraction);
	if (fraction <= 1) return Math.min(start + fraction * length, shownEnd);
	return shownEnd + (fraction - 1) * Math.max(0, panelEnd - shownEnd);
}
