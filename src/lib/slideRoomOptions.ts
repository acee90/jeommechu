const timing = { duration: 200, easing: "cubic-bezier(0.2, 0, 0, 1)" };

/**
 * Slide the unfolded option row and the board in or out from under the title.
 * The boards are painted on a canvas, so move the finished layout with a transform
 * instead of animating heights, which would repaint every frame.
 * Returns no animations where motion is unavailable or unwanted.
 */
export function slideRoomOptions(panel: HTMLElement | null, opening: boolean) {
	const options = panel?.querySelector<HTMLElement>(".picnic-options");
	const board = panel?.querySelector<HTMLElement>(
		".picnic-frame, .pinball-stage",
	);
	if (
		!options?.offsetHeight ||
		!board?.animate ||
		window.matchMedia("(prefers-reduced-motion: reduce)").matches
	)
		return [];
	const animations: Animation[] = [];
	function play(element: Element, folded: Keyframe, unfolded: Keyframe) {
		animations.push(
			element.animate(opening ? [folded, unfolded] : [unfolded, folded], {
				...timing,
				fill: opening ? "none" : "forwards",
			}),
		);
	}
	const move = (element: Element, y: number) =>
		play(
			element,
			{ transform: `translateY(${y}px)` },
			{ transform: "translateY(0)" },
		);
	const footer = board.querySelector(
		".picnic-spin-footer, .pinball-start:not(.pinball-early-finish)",
	);
	const pane = board.closest(".room-primary-column");
	// A stuck footer stays at the bottom of the pane while the board moves.
	const stuck =
		footer &&
		pane &&
		Math.abs(
			footer.getBoundingClientRect().bottom -
				pane.getBoundingClientRect().bottom,
		) < 2;
	if (board.matches(".pinball-stage")) {
		// The title shares this toolbar: keep it still and uncover the row below it.
		const height = options.offsetHeight + 8;
		for (const element of [options, board.querySelector(".picnic-sound")])
			if (element) play(element, { opacity: 0 }, { opacity: 1 });
		for (const element of board.children)
			if (
				!element.matches(".pinball-toolbar, .sr-only") &&
				!(stuck && element.contains(footer))
			)
				move(element, -height);
		return animations;
	}
	// Match the space each board gives back when its controls are folded.
	const height = board.matches(".slot-stage") ? 58 : 48;
	move(board, -height);
	if (stuck) move(footer, height);
	return animations;
}
