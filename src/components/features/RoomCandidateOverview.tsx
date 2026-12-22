import { useId, useState } from "react";
import { CategoryFilterChips } from "@/components/ui/category-filter";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { RoomCandidate } from "@/lib/lunchRoom";

const minimumSearchable = 10;

/** Read-only candidates, numbered the same way as the board. */
export default function RoomCandidateOverview({
	candidates,
	numbers,
	probability,
	eligibleIds,
	describeStatus,
}: {
	candidates: readonly RoomCandidate[];
	numbers: ReadonlyMap<string, number>;
	probability: string;
	eligibleIds: ReadonlySet<string>;
	describeStatus: (candidate: RoomCandidate) => string;
}) {
	const id = useId();
	const [query, setQuery] = useState("");
	const [category, setCategory] = useState<string | null>(null);
	const counts = new Map<string, number>();
	for (const candidate of candidates)
		counts.set(candidate.category, (counts.get(candidate.category) ?? 0) + 1);
	const searchable = candidates.length >= minimumSearchable;
	// Live edits can remove the chosen category or shrink the list below the controls.
	const activeCategory =
		searchable && category !== null && counts.has(category) ? category : null;
	const needle = searchable
		? query.normalize("NFKC").trim().toLocaleLowerCase("ko-KR")
		: "";
	const visible = candidates.filter(
		(candidate) =>
			(activeCategory === null || candidate.category === activeCategory) &&
			(!needle ||
				candidate.name
					.normalize("NFKC")
					.toLocaleLowerCase("ko-KR")
					.includes(needle) ||
				String(numbers.get(candidate.id) ?? "") === needle),
	);
	return (
		<div className="room-candidate-overview">
			{searchable && (
				<>
					<Label className="sr-only" htmlFor={`${id}-search`}>
						후보 이름이나 번호 검색
					</Label>
					<Input
						id={`${id}-search`}
						type="search"
						value={query}
						placeholder="이름이나 번호 검색"
						onChange={(event) => setQuery(event.currentTarget.value)}
					/>
					{counts.size > 1 && (
						<CategoryFilterChips
							legend="후보 분류"
							options={Array.from(counts, ([value, count]) => ({
								value,
								count,
							}))}
							selected={activeCategory === null ? [] : [activeCategory]}
							allSelected={activeCategory === null}
							total={candidates.length}
							onSelect={setCategory}
						/>
					)}
					<output className="sr-only">후보 {visible.length}개 표시</output>
				</>
			)}
			{visible.length ? (
				<ul className="room-options-readonly">
					{visible.map((candidate) => {
						const number = numbers.get(candidate.id);
						return (
							<li key={candidate.id}>
								<strong>
									{number !== undefined && (
										<span className="room-candidate-board-number">
											<span className="sr-only">번호 </span>
											{number}
										</span>
									)}
									{candidate.name}
								</strong>
								<span>{describeStatus(candidate)}</span>
								<small>
									{candidate.ownerName
										? `${candidate.ownerName} 추천`
										: candidate.category}
								</small>
								<small>
									추첨 확률 {eligibleIds.has(candidate.id) ? probability : "0%"}
								</small>
							</li>
						);
					})}
				</ul>
			) : (
				<p className="room-candidate-overview-empty">
					조건에 맞는 후보가 없습니다.
				</p>
			)}
		</div>
	);
}
