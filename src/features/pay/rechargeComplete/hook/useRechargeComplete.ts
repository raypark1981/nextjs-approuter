// 충전 완료 화면이 쓰는 TanStack Query 훅. 화면(page.tsx)은 services 를 직접 부르지 않고 이 훅을 씁니다.

import { useQuery } from "@tanstack/react-query";
import { rechargeCompleteApi } from "../services/rechargeCompleteApi";

// 충전 결과 조회. 승인원장번호가 없으면(주소를 직접 열었을 때 등) 서버를 부르지 않습니다.
export function useChargeResult(mcustNo: string, aprvlLedgNo: string | null) {
  return useQuery({
    ...rechargeCompleteApi.getChargeResultQuery(mcustNo, aprvlLedgNo ?? ""),
    enabled: aprvlLedgNo !== null && aprvlLedgNo !== "",
  });
}
