/**
 * Preset names whose note in parentheses is not part of the registered place
 * name, so searching the full name finds nothing or a far-away place. Other
 * notes ("동해식당(선릉)") narrow the search to the right branch: keep them.
 */
const searchTerms = new Map([
	["봉은집(강남밥상)", "봉은집"],
	["일루(한식뷔페)", "일루 삼성동"],
	["고향집(르네상스)", "고향집 역삼동"],
	["생활맥주(한식뷔페)", "생활맥주 선릉역"],
]);

/** Candidates only carry a name, so both links open a map search for it. */
export function mapSearchLinks(name: string) {
	const term = name.trim();
	const query = encodeURIComponent(searchTerms.get(term) ?? term);
	return [
		{ label: "네이버지도", href: `https://map.naver.com/p/search/${query}` },
		{ label: "카카오맵", href: `https://map.kakao.com/link/search/${query}` },
	] as const;
}
