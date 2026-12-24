import { Button } from "@/components/ui/button";

/** Sits beside the spin button, which stays where the winner was drawn. */
export default function NextRoundButton({
	disabled,
	pending,
	onNext,
}: {
	disabled: boolean;
	pending: boolean;
	onNext: () => void;
}) {
	return (
		<Button
			variant="outline"
			size="touch"
			className="spin-next-round"
			disabled={disabled}
			aria-busy={pending || undefined}
			aria-label={pending ? "대기화면으로 이동 중…" : "대기화면으로 이동"}
			onClick={onNext}
		>
			{pending ? "이동 중…" : "대기화면"}
		</Button>
	);
}
