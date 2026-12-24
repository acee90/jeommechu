// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import WinnerMapLinks from "../src/components/features/WinnerMapLinks";
import { mapSearchLinks } from "../src/lib/mapSearch";

afterEach(cleanup);

it("escapes the winner's name so it stays one search term", () => {
	const name = " A/B 김밥&국수?#1 100% ";
	for (const { href } of mapSearchLinks(name)) {
		const url = new URL(href);
		expect(url.search + url.hash).toBe("");
		expect(decodeURIComponent(url.pathname.split("/").at(-1) ?? "")).toBe(
			name.trim(),
		);
	}
});

it("opens each map in a new tab", () => {
	render(<WinnerMapLinks name="을지로 국밥" />);
	const query = encodeURIComponent("을지로 국밥");
	for (const [label, href] of [
		["네이버지도", `https://map.naver.com/p/search/${query}`],
		["카카오맵", `https://map.kakao.com/link/search/${query}`],
	]) {
		const link = screen.getByRole("link", {
			name: `${label}에서 을지로 국밥 검색 (새 창)`,
		});
		expect(link.getAttribute("href")).toBe(href);
		expect(link.getAttribute("target")).toBe("_blank");
		expect(link.getAttribute("rel")).toContain("noopener");
	}
});
