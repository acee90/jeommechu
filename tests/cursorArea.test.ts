import { describe, expect, it } from "vitest";
import {
	findCursorArea,
	toFraction,
	toPixel,
} from "../src/components/features/cursorArea";

/** A 1000x800 panel whose course shows world x from `x`, `width` wide. */
function panel(x: number, width: number, box: [number, number]) {
	const svg = {
		viewBox: { baseVal: { x, width } },
		getBoundingClientRect: () => new DOMRectLike(100, 50, ...box),
	};
	const area = findCursorArea(
		{
			getBoundingClientRect: () => new DOMRectLike(0, 0, 1000, 800),
			querySelector: () => svg,
		} as unknown as Element,
		"pinball",
	);
	if (!area) throw new Error("Expected a course");
	return area;
}
class DOMRectLike {
	constructor(
		public left: number,
		public top: number,
		public width: number,
		public height: number,
	) {}
	get right() {
		return this.left + this.width;
	}
	get bottom() {
		return this.top + this.height;
	}
}

describe("cursor area", () => {
	const wide = panel(-1, 18, [900, 650]);
	const narrow = panel(-0.5, 17, [340, 200]);

	it("keeps one spot on the course through wide and narrow panels", () => {
		// World point (4, 6), measured from the top of each course.
		const x = toFraction(wide.x, 100 + 5 * 50);
		const y = toFraction(wide.y, 50 + 6 * 50);
		expect(toPixel(narrow.x, x ?? NaN)).toBeCloseTo(100 + 4.5 * 20, 1);
		expect(toPixel(narrow.y, y ?? NaN)).toBeCloseTo(50 + 6 * 20, 1);
	});

	it("stops at the cut when a panel shows less of the course", () => {
		const y = toFraction(wide.y, 690);
		expect(toPixel(narrow.y, y ?? NaN)).toBe(250);
	});

	it("maps the space around the artwork edge to edge", () => {
		for (const [from, to] of [
			[0, 0],
			[800, 800],
		])
			expect(toPixel(narrow.y, toFraction(wide.y, from) ?? NaN)).toBeCloseTo(
				to,
			);
		expect(toFraction(wide.y, -1)).toBeNull();
		expect(toFraction(wide.y, 801)).toBeNull();
	});
});
