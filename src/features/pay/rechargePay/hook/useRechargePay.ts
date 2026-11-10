// 충전 화면이 쓰는 TanStack Query 훅 모음. 화면(page.tsx)은 services 를 직접 부르지 않고 이 훅을 씁니다.

import { useMutation, useQuery } from "@tanstack/react-query";
import { rechargePayApi } from "../services/rechargePayApi";

// 충전 화면 초기 설정값 조회
export function
  useChargeInit(mcustNo: string) {
  return useQuery(rechargePayApi.chargeInit(mcustNo));
}

// 충전 인증 요청(앱 푸시 발송). 호출은 mutateAsync(request).
export function useRequestChargeAuth() {
  return useMutation({
    mutationFn: rechargePayApi.requestChargeAuth,
  });
}
