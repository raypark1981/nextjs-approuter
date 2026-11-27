// 충전 인증 화면이 쓰는 TanStack Query 훅. 화면(page.tsx)은 services 를 직접 부르지 않고 이 훅을 씁니다.

import { useMutation, useQuery } from "@tanstack/react-query";
import { rechargeAuthApi } from "../services/rechargeAuthApi";

// 인증 상태 조회. enabled: false 라서 저절로 호출되지 않고, 화면이 refetch() 를 부를 때만 서버에 묻습니다.
// (폴링 주기와 실패 횟수 처리는 화면이 정합니다) authId 가 없으면 호출할 일이 없어서 빈 문자열을 넣어 둡니다.
export function useRechargeAuth(authId: string | null) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    ...rechargeAuthApi.getRequestAuthStatus(authId ?? ""),
    enabled: false,
  });

  return {
    data,
    isLoading,
    isError,
    error,
    refetch,
  };
}

// 인증 다시 보내기. mutateAsync(이전 authId) → 새 인증 요청 결과(또는 status=EXPIRED)를 돌려줍니다.
export function useResendChargeAuth() {
  return useMutation({
    mutationFn: rechargeAuthApi.resendChargeAuth,
  });
}

// 충전 실행. 인증이 끝난 뒤 호출은 mutateAsync(authId) → 승인원장번호(aprvlLedgNo)를 돌려줍니다.
export function useExecuteCharge() {
  return useMutation({
    mutationFn: rechargeAuthApi.executeCharge,
  });
}
