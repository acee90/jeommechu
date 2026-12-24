// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import SpinPower from "../src/components/features/SpinPower";
import { startSpinDrive } from "../src/lib/spinDrive";

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(1_000_000);
});
afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

const show = (drive = startSpinDrive(1_000_000, "slot-v1"), name?: string) => (
	<SpinPower
		drive={drive}
		mode="slot-v1"
		clockOffset={0}
		driverName={name}
		reduced
	/>
);

it("fills as the button is held and announces top speed", () => {
	const { container } = render(show());
	const fill = container.querySelector<HTMLElement>(".spin-power-fill");
	const start = fill?.style.transform;
	expect(screen.getByText("더 빠르게!")).toBeTruthy();
	act(() => vi.advanceTimersByTime(500));
	expect(fill?.style.transform).not.toBe(start);
	act(() => vi.advanceTimersByTime(5000));
	expect(fill?.style.transform).toBe("scaleX(1)");
	expect(screen.getByText("최고 속도!")).toBeTruthy();
});

it("tells viewers who is speeding up, and the driver how to go again", () => {
	const held = startSpinDrive(1_000_000, "slot-v1");
	const view = render(show(held, "민지"));
	expect(screen.getByText("민지님이 가속 중!")).toBeTruthy();
	const braking = {
		...held,
		held: false,
		stopAt: 1_004_000,
		target: held.position + 30,
	};
	view.rerender(show(braking, "민지"));
	expect(screen.getByText("곧 멈춰요")).toBeTruthy();
	view.rerender(show(braking));
	expect(screen.getByText("다시 누르면 더 빨라져요")).toBeTruthy();
});
