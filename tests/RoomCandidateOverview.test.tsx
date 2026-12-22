// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import RoomCandidateOverview from "../src/components/features/RoomCandidateOverview";

afterEach(cleanup);

const candidates = Array.from({ length: 12 }, (_, index) => ({
	id: `c${index}`,
	name: `식당 ${String.fromCharCode(65 + index)}`,
	category: index % 2 ? "일식" : "한식",
}));

function overview(list = candidates) {
	return (
		<RoomCandidateOverview
			candidates={list}
			numbers={new Map(list.map(({ id }, index) => [id, index + 1]))}
			probability="8.33%"
			eligibleIds={new Set(list.map(({ id }) => id))}
			describeStatus={() => "추첨 포함"}
		/>
	);
}

it("finds a candidate by its board number or name", () => {
	render(overview());
	const search = screen.getByRole("searchbox");
	fireEvent.change(search, { target: { value: "1" } });
	expect(screen.getAllByRole("listitem")).toHaveLength(1);
	expect(screen.getByRole("listitem").textContent).toContain("식당 A");
	fireEvent.change(search, { target: { value: "식당 b" } });
	expect(screen.getByRole("listitem").textContent).toContain("식당 B");
	fireEvent.change(search, { target: { value: "없음" } });
	expect(screen.getByText("조건에 맞는 후보가 없습니다.")).toBeTruthy();
});

it("drops a category filter when a live edit removes that category", () => {
	const view = render(overview());
	fireEvent.click(screen.getByRole("button", { name: "일식 6" }));
	expect(screen.getAllByRole("listitem")).toHaveLength(6);
	view.rerender(
		overview(candidates.map((entry) => ({ ...entry, category: "한식" }))),
	);
	expect(screen.getAllByRole("listitem")).toHaveLength(12);
});

it("shows every candidate when a live edit shrinks the list below the search controls", () => {
	const view = render(overview());
	fireEvent.change(screen.getByRole("searchbox"), { target: { value: "L" } });
	expect(screen.getAllByRole("listitem")).toHaveLength(1);
	view.rerender(overview(candidates.slice(0, 3)));
	expect(screen.queryByRole("searchbox")).toBeNull();
	expect(screen.getAllByRole("listitem")).toHaveLength(3);
});
