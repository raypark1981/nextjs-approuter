// 충전 인증 화면(/pay/rechargeAuth)의 API 호출을 모은 파일입니다. (rechargePayApi 와 같은 구조)
// 인증 상태 조회는 화면이 2초마다 직접 부릅니다(폴링). 훅(useRechargeAuth)이 만든 refetch 를 폴링 함수가 호출합니다.

import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import { unwrapResult, type ResultData } from "@/lib/api/resultData";
import type { ChargeAuthResendResult, ChargeAuthStatusResult, ChargeExecuteResult } from "../types";

export const rechargeAuthApi = {
  allKey: () => ["rechargeAuth"] as const,
  statusKey: (authId: string) => [...rechargeAuthApi.allKey(), "status", authId] as const,

  // 호출 함수: 인증 요청번호(authId)의 현재 인증 상태를 서버에 묻습니다.
  getChargeAuthStatus: async (authId: string): Promise<ChargeAuthStatusResult> => {
    const response = await apiClient.post<ResultData<ChargeAuthStatusResult>>("/pe/peb/chargeAuthStatus.shd", {
      authId,
    });

    return unwrapResult(response, "인증 상태를 확인하지 못했어요.");
  },

  // 인증 다시 보내기: 이전 인증 요청번호(authId)만 보냅니다. 금액/계좌순번은 서버가 Redis 에 저장해 둔 값을 씁니다.
  // 이전 요청이 서버에서 이미 지워졌으면 status=EXPIRED 만 돌아오고, 화면이 충전하기 화면으로 돌아가 처음부터 다시 진행합니다.
  resendChargeAuth: async (authId: string): Promise<ChargeAuthResendResult> => {
    const response = await apiClient.post<ResultData<ChargeAuthResendResult>>("/pe/peb/chargeAuthResend.nhd", { authId });

    return unwrapResult(response, "인증 요청에 실패했어요.");
  },

  // 충전 실행: 인증이 끝난(APPROVED) 요청번호로 충전하고 승인원장번호를 받습니다.
  // 서버는 같은 authId로 여러 번 불러도 충전을 한 번만 하고 같은 승인원장번호를 돌려줍니다.
  executeCharge: async (authId: string): Promise<ChargeExecuteResult> => {
    const response = await apiClient.post<ResultData<ChargeExecuteResult>>("/pe/peb/chargeExecute.shd", { authId });

    return unwrapResult(response, "충전 처리에 실패했어요. 다시 시도해주세요.");
  },

  // 조회 옵션. 자동으로 부르지 않고(훅에서 enabled: false) 폴링 함수가 refetch() 로 부릅니다.
  // 주의: 여기에 retry / refetchInterval 을 넣으면 화면의 폴링과 실패 횟수 세기가 이중으로 돌아서 넣지 않습니다.
  getRequestAuthStatus: (authId: string) =>
    queryOptions({
      queryKey: rechargeAuthApi.statusKey(authId),
      queryFn: () => rechargeAuthApi.getChargeAuthStatus(authId),
      staleTime: 0,
      gcTime: 0,
      retry: false,
    }),
};
