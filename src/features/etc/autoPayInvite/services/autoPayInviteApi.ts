// 자동충전 앱 설치 게이트 화면(/etc/autoPay-invite)의 API 호출을 모은 파일입니다. (rechargePayApi 와 같은 구조)

import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/apiClient";
import type { ResultData } from "@/lib/api/resultData";
import type { AutoChargeSettingResponse, AutoChargeYn } from "../types";

// 앱에서 자동충전 설정이 끝났는지 확인하는 주기. 연동 가이드: "자동충전결제 ON 여부 폴링 계속 진행(2초)"
const AUTO_CHARGE_POLLING_INTERVAL_MS = 2000;

export const autoPayInviteApi = {
  allKey: () => ["autoPayInvite"] as const,
  settingKey: (mcustNo: string) => [...autoPayInviteApi.allKey(), "setting", mcustNo] as const,

  // 호출 함수: 자동충전 사용 여부(AUTO_CHRG_YN)를 묻습니다.
  // 설정한 적이 없는 고객은 서버가 data 없이 성공을 돌려주는데, 이 화면에서는 그게 정상(아직 설정 전)이라 "N"으로 바꿔 돌려줍니다.
  // (공용 unwrapResult 는 data 가 없으면 에러로 보기 때문에 여기서는 쓰지 않습니다)
  getAutoChargeYn: async (mcustNo: string): Promise<AutoChargeYn> => {
    const response = await apiClient.post<ResultData<AutoChargeSettingResponse>>("/pe/pea/autoChargeInquiry.nhd", {
      mcustNo,
    });

    if (response.result !== "SUCCESS") {
      throw new Error(response.message || "자동충전 설정 여부를 확인하지 못했어요.");
    }

    return response.data?.autoChrgYn === "Y" ? "Y" : "N";
  },

  // 폴링 옵션. 2초마다 다시 묻다가 "Y"가 되면 멈춥니다.
  //  - refetchIntervalInBackground: 사용자가 H.Point 앱으로 넘어가 있는 동안 이 웹뷰는 뒤로 가 있습니다. 그래도 계속 물어야 해서 켭니다.
  //  - 한 번 실패해도(네트워크 순간 끊김 등) 다음 주기에 다시 묻도록 retry 는 끄고 주기에 맡깁니다.
  getAutoChargeYnPollingQuery: (mcustNo: string) =>
    queryOptions({
      queryKey: autoPayInviteApi.settingKey(mcustNo),
      queryFn: () => autoPayInviteApi.getAutoChargeYn(mcustNo),
      staleTime: 0,
      gcTime: 0,
      retry: false,
      refetchInterval: (query) => (query.state.data === "Y" ? false : AUTO_CHARGE_POLLING_INTERVAL_MS),
      refetchIntervalInBackground: true,
    }),
};
