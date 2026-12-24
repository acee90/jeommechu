import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { mapSearchLinks } from "@/lib/mapSearch";

export default function WinnerMapLinks({ name }: { name: string }) {
	return (
		<nav
			className="winner-map-links flex flex-wrap justify-center gap-2 p-3 relative"
			aria-label="당첨 음식점 지도"
		>
			{mapSearchLinks(name).map(({ label, href }) => (
				<Button key={label} asChild variant="outline" size="touch">
					<a
						href={href}
						target="_blank"
						rel="noopener noreferrer"
						aria-label={`${label}에서 ${name} 검색 (새 창)`}
					>
						<MapPin size={16} aria-hidden="true" />
						{label}
					</a>
				</Button>
			))}
		</nav>
	);
}
