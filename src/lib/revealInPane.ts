/**
 * On narrow screens the game scrolls in its own pane above the chat, so the next
 * thing to use can start hidden. Bring it into view with the least movement.
 */
export function revealInPane(
	element: Element | null | undefined,
	reducedMotion = false,
) {
	if (!element || !window.matchMedia?.("(max-width: 900px)").matches) return;
	if (!element.closest(".room-primary-column")) return;
	element.scrollIntoView?.({
		block: "nearest",
		behavior: reducedMotion ? "instant" : "smooth",
	});
}
