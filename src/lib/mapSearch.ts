/** Candidates only carry a name, so both links open that name as a map search. */
export function mapSearchLinks(name: string) {
	const query = encodeURIComponent(name.trim());
	return [
		{ label: "네이버지도", href: `https://map.naver.com/p/search/${query}` },
		{ label: "카카오맵", href: `https://map.kakao.com/link/search/${query}` },
	] as const;
}
