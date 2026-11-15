// 자동충전 앱 설치 게이트 화면이 쓰는 TanStack Query 훅. 화면(page.tsx)은 services 를 직접 부르지 않고 이 훅을 씁니다.

import { useQuery } from "@tanstack/react-query";
import { autoPayInviteApi } from "../services/autoPayInviteApi";

// 자동충전 사용 여부를 2초마다 확인합니다. data 가 "Y"가 되면(앱에서 설정 완료) 폴링이 멈춥니다.
export function useAutoChargeYnPolling(mcustNo: string) {
  return useQuery(autoPayInviteApi.getAutoChargeYnPollingQuery(mcustNo));
}
