// 자동충전 앱 설치 게이트 화면(/etc/autoPay-invite)의 API 호출을 모은 파일입니다. (rechargePayApi 와 같은 구조)

import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import type { ResultData } from "@/lib/api/resultData";
import type { AutoChargeSettingResponse, AutoChargeYn } from "../types";

export const autoPayInviteApi = {
  allKey: () => ["autoPayInvite"] as const,
  settingKey: () => [...autoPayInviteApi.allKey(), "setting"] as const,

  // 호출 함수: 자동충전 사용 여부(AUTO_CHRG_YN)를 묻습니다.
  // 설정한 적이 없는 고객은 서버가 data 없이 성공을 돌려주는데, 이 화면에서는 그게 정상(아직 설정 전)이라 "N"으로 바꿔 돌려줍니다.
  // (공용 unwrapResult 는 data 가 없으면 에러로 보기 때문에 여기서는 쓰지 않습니다)
  // 회원번호는 보내지 않습니다. 서버가 로그인 정보에서 압니다.
  getAutoChargeYn: async (): Promise<AutoChargeYn> => {
    const response = await apiClient.post<ResultData<AutoChargeSettingResponse>>("/pe/pea/autoChargeInquiry.nhd", {});

    if (response.result !== "SUCCESS") {
      throw new Error(response.message || "자동충전 설정 여부를 확인하지 못했어요.");
    }

    return response.data?.autoChrgYn === "Y" ? "Y" : "N";
  },

  // 조회 옵션. 주기적으로 다시 묻는 폴링은 여기서 하지 않고 화면(page.tsx)이 setInterval 로 합니다.
  //  - staleTime/gcTime 0: 캐시를 믿지 않고 매번 서버에서 새로 받습니다.
  //  - retry 끔: 한 번 실패해도(네트워크 순간 끊김 등) 자동 재시도 없이 화면의 다음 주기에 다시 묻습니다.
  getAutoChargeYnQuery: () =>
    queryOptions({
      queryKey: autoPayInviteApi.settingKey(),
      queryFn: () => autoPayInviteApi.getAutoChargeYn(),
      staleTime: 0,
      gcTime: 0,
      retry: false,
    }),
};
