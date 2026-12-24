// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import RoomChatMessages from "../src/components/features/RoomChatMessages";
import { MessageScrollerProvider } from "../src/components/ui/message-scroller";
import type { RoomSystemEvent } from "../src/lib/lunchRoom";

afterEach(cleanup);

it("does not read draw notices twice, but still announces who joins", () => {
	const notice = (event: RoomSystemEvent) => ({
		id: event,
		participantId: "system",
		name: "",
		text: event,
		timestamp: 0,
		event,
	});
	render(
		<MessageScrollerProvider>
			<RoomChatMessages
				messages={[notice("joined"), notice("draw-finished")]}
				isMine={() => false}
				hasDraft={false}
				onRestore={vi.fn()}
				onDismiss={vi.fn()}
			/>
		</MessageScrollerProvider>,
	);
	const row = (text: string) => screen.getByText(text).closest("[role]");
	expect(row("draw-finished")?.getAttribute("aria-live")).toBe("off");
	expect(row("joined")?.hasAttribute("aria-live")).toBe(false);
});
