import { useEffect, useRef, useState } from "react";
import type { DrawView } from "@/lib/drawView";
import {
	getDefaultSpinTuning,
	type SpinDrive,
	sampleSpinDrive,
} from "@/lib/spinDrive";
import "./spin-power.css";

/** Live speed of a spin, shown to the person holding the button and to viewers. */
export default function SpinPower({
	id,
	drive,
	mode,
	clockOffset,
	driverName,
	reduced,
}: {
	id?: string;
	drive: SpinDrive;
	mode: DrawView;
	clockOffset: number;
	/** Set for viewers. The driver reads instructions instead. */
	driverName?: string;
	reduced?: boolean;
}) {
	const fill = useRef<HTMLSpanElement>(null);
	const [full, setFull] = useState(false);
	useEffect(() => {
		const { maxSpeed } = drive.tuning ?? getDefaultSpinTuning(mode);
		function paint() {
			const { speed } = sampleSpinDrive(drive, Date.now() + clockOffset, mode);
			const power = Math.min(1, Math.max(0, speed / maxSpeed));
			if (fill.current) fill.current.style.transform = `scaleX(${power})`;
			setFull(drive.held && power > 0.99);
		}
		paint();
		if (reduced) {
			const timer = setInterval(paint, 500);
			return () => clearInterval(timer);
		}
		let frame = requestAnimationFrame(function tick() {
			paint();
			frame = requestAnimationFrame(tick);
		});
		return () => cancelAnimationFrame(frame);
	}, [drive, mode, clockOffset, reduced]);
	const text = drive.held
		? driverName
			? full
				? `${driverName}님이 최고 속도로 돌리는 중!`
				: `${driverName}님이 가속 중!`
			: full
				? "최고 속도!"
				: "더 빠르게!"
		: driverName
			? "곧 멈춰요"
			: "다시 누르면 더 빨라져요";
	return (
		<div className="spin-power" data-held={drive.held || undefined}>
			<span className="spin-power-track" aria-hidden="true">
				<span className="spin-power-fill" ref={fill} />
			</span>
			<p id={id}>{text}</p>
		</div>
	);
}
