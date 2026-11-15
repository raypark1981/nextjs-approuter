// 자동충전 앱 설치 게이트 화면이 쓰는 TanStack Query 훅. 화면(page.tsx)은 services 를 직접 부르지 않고 이 훅을 씁니다.

import { useQuery } from "@tanstack/react-query";
import { autoPayInviteApi } from "../services/autoPayInviteApi";

// 자동충전 사용 여부 조회. enabled: false 라서 저절로 호출되지 않고, 화면이 refetch() 를 부를 때만 서버에 묻습니다.
// (폴링 주기와 멈추는 조건은 화면이 정합니다. refetch 는 실패해도 예외를 던지지 않으니 isError 로 확인합니다)
export function useAutoChargeYn() {
  const { data, isError, error, refetch } = useQuery({
    ...autoPayInviteApi.getAutoChargeYnQuery(),
    enabled: false,
  });

  return {
    data,
    isError,
    error,
    refetch,
  };
}
