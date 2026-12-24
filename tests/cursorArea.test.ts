import { describe, expect, it } from "vitest";
import {
	findCursorArea,
	showsPoint,
} from "../src/components/features/cursorArea";

/** A course panel showing world x from `x`, `width` wide, in a pixel box. */
function course(x: number, width: number, box: [number, number]) {
	const rect = {
		left: 10,
		top: 20,
		width: box[0],
		height: box[1],
		right: 10 + box[0],
		bottom: 20 + box[1],
	};
	const svg = {
		viewBox: { baseVal: { x, width } },
		getBoundingClientRect: () => rect,
	};
	return { querySelector: () => svg } as unknown as Element;
}

describe("cursor area", () => {
	it("maps one spot on the pinball course alike in wide and narrow panels", () => {
		// World point (4, 6), measured from the top of each panel.
		const fractions = [
			course(-1, 18, [900, 650]),
			course(-0.5, 17, [340, 360]),
		].map((host, index) => {
			const area = findCursorArea(host, "pinball");
			if (!area) throw new Error("Expected a course");
			const [x, width, pixels] = index ? [-0.5, 17, 340] : [-1, 18, 900];
			const scale = pixels / width;
			const left = 10 + (4 - x) * scale;
			const top = 20 + 6 * scale;
			expect(showsPoint(area, left, top)).toBe(true);
			return [(left - area.left) / area.width, (top - area.top) / area.height];
		});
		expect(fractions[0][0]).toBeCloseTo(fractions[1][0]);
		expect(fractions[0][1]).toBeCloseTo(fractions[1][1]);
	});

	it("hides a course position that a shorter panel cuts off", () => {
		const area = findCursorArea(course(-1, 18, [900, 400]), "pinball");
		if (!area) throw new Error("Expected a course");
		expect(showsPoint(area, 200, area.top + 0.9 * area.height)).toBe(false);
	});
});
