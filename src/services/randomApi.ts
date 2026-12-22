import { createServerFn } from "@tanstack/react-start";
import {
	drawLottery,
	type LotteryTicket,
	type RandomSource,
	validateLotteryRequest,
	validateRandomRequest,
} from "./randomCore";
import {
	consumeFromPool,
	consumeUniqueFromPool,
	createRequestSampler,
} from "./seedPool";

export type { LotteryTicket, LottoStrategy, RandomSource } from "./randomCore";

export interface RandomResult {
	numbers: number[];
	source: RandomSource;
}

/**
 * 난수 생성 API
 * 요청별 새 난수 취득 → 실패시 CSPRNG. 검증 오류는 그대로 반환합니다.
 */
export const generateRandomNumbers = createServerFn({ method: "POST" })
	.validator(validateRandomRequest)
	.handler(async ({ data }): Promise<RandomResult> => {
		const { min, max, count, unique } = data;

		if (unique) {
			return consumeUniqueFromPool(min, max, count);
		}
		return consumeFromPool(min, max, count);
	});

export interface LotteryResult {
	tickets: LotteryTicket[];
	source: RandomSource;
}

export const generateLotteryNumbers = createServerFn({ method: "POST" })
	.validator(validateLotteryRequest)
	.handler(async ({ data }): Promise<LotteryResult> => {
		const samplerCount =
			data.kind === "lotto" && data.strategy === "spread"
				? Math.max(
						data.count,
						Math.ceil(
							(data.count * (6 - (data.fixedNumbers?.length ?? 0))) / 4,
						),
					)
				: data.count;
		return drawLottery(data, createRequestSampler(samplerCount));
	});
