// 충전 완료 화면(/pay/rechargePay/complete)의 API 호출을 모은 파일입니다. (rechargePayApi 와 같은 구조)

import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import { unwrapResult, type ResultData } from "@/lib/api/resultData";
import type { ChargeResult } from "../types";

export const rechargeCompleteApi = {
  allKey: () => ["rechargeComplete"] as const,
  resultKey: (mcustNo: string, aprvlLedgNo: string) => [...rechargeCompleteApi.allKey(), "result", mcustNo, aprvlLedgNo] as const,

  // 호출 함수: 승인원장번호로 충전된 포인트와 충전 전/후 포인트를 묻습니다.
  getChargeResult: async (mcustNo: string, aprvlLedgNo: string): Promise<ChargeResult> => {
    const response = await apiClient.post<ResultData<ChargeResult>>("/pe/peb/chargeResult.nhd", {
      mcustNo,
      aprvlLedgNo,
    });

    return unwrapResult(response, "충전 내역을 불러오지 못했어요.");
  },

  // 조회 옵션. 이미 끝난 충전의 내역이라 값이 바뀌지 않지만, 화면에 들어올 때마다 새로 읽습니다. (staleTime/gcTime 0)
  // 실패했을 때 자동 재시도는 끄고, 화면의 [다시 시도] 버튼으로만 다시 부릅니다.
  getChargeResultQuery: (mcustNo: string, aprvlLedgNo: string) =>
    queryOptions({
      queryKey: rechargeCompleteApi.resultKey(mcustNo, aprvlLedgNo),
      queryFn: () => rechargeCompleteApi.getChargeResult(mcustNo, aprvlLedgNo),
      staleTime: 0,
      gcTime: 0,
      retry: false,
    }),
};
