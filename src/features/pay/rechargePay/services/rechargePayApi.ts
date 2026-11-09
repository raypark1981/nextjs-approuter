// 충전 화면(/pay/rechargePay)의 API 호출을 한곳에 모은 파일입니다.
// - 조회(GET 성격)는 TanStack Query 의 queryOptions 로 정의하고, 화면은 useQuery(rechargePayApi.chargeInit(...)) 로 씁니다.
// - 저장/요청(POST 성격)은 호출 함수만 두고, hook/ 의 useMutation 이 이 함수를 씁니다.
// 서버 응답이 FAIL 이면 서버가 준 메시지로 Error 를 던져서, 화면은 error.message 만 보여주면 됩니다.

import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import type { ChargeAuthPushRequest, ChargeAuthPushResult, ChargeInit, ResultData } from "../types";

// 응답이 FAIL 이거나 data 가 없으면 에러를 던지고, 성공이면 data 를 돌려줍니다.
function unwrapResult<TData>(response: ResultData<TData>, fallbackMessage: string): TData {
  if (response.result !== "SUCCESS" || response.data === null) {
    throw new Error(response.message || fallbackMessage);
  }

  return response.data;
}

// 값이 오래 같아도 되는 정도. 잔액/한도는 자주 바뀔 수 있어서 짧게 둡니다.
const CHARGE_INIT_STALE_TIME_MS = 1000 * 30;

export const rechargePayApi = {
  allKey: () => ["rechargePay"] as const,
  chargeInitKey: (mcustNo: string) => [...rechargePayApi.allKey(), "chargeInit", mcustNo] as const,

  // 충전 화면 초기 설정값 조회 (충전 가능 금액, 현재 잔액,  배너, 연동계좌, 유의사항)
  chargeInit: (mcustNo: string) =>
    queryOptions({
      queryKey: rechargePayApi.chargeInitKey(mcustNo),
      queryFn: async () => {
        const response = await apiClient.post<ResultData<ChargeInit>>("/pe/peb/chargeInit.nhd", { mcustNo });

        return unwrapResult(response, "충전 화면 정보를 불러오지 못했어요.");
      },
      staleTime: CHARGE_INIT_STALE_TIME_MS,
    }),

  // 충전 인증 요청: 서버가 앱 푸시를 (가상으로) 보내고 인증 요청번호(authId)를 돌려줍니다.
  requestChargeAuth: async (request: ChargeAuthPushRequest): Promise<ChargeAuthPushResult> => {
    const response = await apiClient.post<ResultData<ChargeAuthPushResult>>("/pe/peb/chargeAuthPush.nhd", {
      mcustNo: request.mcustNo,
      chrgAmt: request.chargeAmount,
      acntSeq: request.acntSeq,
    });

    return unwrapResult(response, "인증 요청에 실패했어요.");
  },
};
