// 충전 인증(앱 푸시 / QR) API를 부르는 함수 모음. (java-goods-legacy 의 PEBChargeAuthController)
//
// 흐름: /pay/rechargePay 에서 [충전하기] → 인증 요청(서버가 앱 푸시 발송 + 인증 요청 저장, features/pay/rechargePay 의 useRequestChargeAuth) → /pay/rechargeAuth 화면으로 이동
//       → 그 화면이 인증 상태를 2초 간격으로 폴링해서 앱 인증이 끝났는지 확인합니다. (features/pay/rechargeAuth 의 useRechargeAuth)
//       (서버는 인증 시작 후 3분 안에 이 고객의 간편인증 이력이 생겼는지로 인증 완료를 판단합니다.)
// 브라우저(클라이언트 컴포넌트)에서만 호출하는 함수들입니다.

import axios from "axios";
import { unwrapResult, type ResultData } from "@/lib/api/resultData";
import type { ChargeAuthStatusResult } from "@/features/pay/rechargeAuth/types";

const JAVA_API_HOST = process.env.NEXT_PUBLIC_JAVA_API_HOST;
const CHARGE_AUTH_API_BASE = "/mmall/pe/peb";

// /pay/rechargePay → /pay/rechargeAuth 로 넘어갈 때 URL에 싣는 파라미터 이름. 두 화면이 같은 이름을 써야 해서 여기에 모았습니다.
// (모두 민감하지 않은 값입니다. 인증 요청번호 authId는 서버 메모리의 요청을 가리키는 번호일 뿐입니다.)
export const AUTH_ID_PARAM = "authId";
// 충전 금액/연동계좌 순번은 URL에 싣지 않습니다. 첫 인증 요청 때만 서버에 보내고, 서버가 Redis 에 저장해 둔 값으로
// [인증 다시 보내기]/결제를 처리합니다. (그래서 인증 화면 이후로는 authId 만 주고받습니다)
// 앱 푸시 발송 결과("Y"/"N"). 푸시가 실패했어도 QR로 인증할 수 있어서, 인증 화면이 안내 문구만 띄웁니다.
export const PUSH_YN_PARAM = "pushYn";

// [인증 다시 보내기]를 눌렀는데 서버에서 이전 인증 요청이 이미 지워졌을 때, 충전하기 화면으로 돌려보내며 붙이는 파라미터.
// 충전하기 화면이 이 값을 보고 "처음부터 다시 진행해주세요" 안내를 띄웁니다.
export const AUTH_EXPIRED_PARAM = "authExpired";

// 충전이 끝난 뒤 /pay/rechargeAuth → /pay/rechargePay/complete 로 넘어갈 때 URL에 싣는 승인원장번호 파라미터 이름.
// 충전 완료 화면이 이 번호로 충전 전/후 포인트를 조회합니다.
export const APRVL_LEDG_NO_PARAM = "aprvlLedgNo";

// 회원번호(mcustNo)는 API 요청에 싣지 않습니다. 로그인한 상태로 호출하므로 서버가 로그인 정보(세션)에서 알고 있고,
// 요청에 실어 보내도 서버는 무시합니다. (java-goods-legacy 의 PELoginCustUtil)

// 자바 API 호스트 환경변수가 없을 때 던지는 에러. 화면에서 이 문구를 그대로 보여줍니다.
function getApiUrl(apiName: string): string {
  if (!JAVA_API_HOST) {
    throw new Error("환경변수(NEXT_PUBLIC_JAVA_API_HOST)가 설정되지 않았습니다. .env.local을 확인해주세요.");
  }

  return `${JAVA_API_HOST}${CHARGE_AUTH_API_BASE}/${apiName}.nhd`;
}

// [테스트용] 앱 인증 없이 승인된 것으로 처리합니다. (개발 전용)
export async function approveChargeAuthForTest(authId: string): Promise<ChargeAuthStatusResult> {
  const response = await axios.post<ResultData<ChargeAuthStatusResult>>(getApiUrl("chargeAuthApproveTest"), { authId });

  return unwrapResult(response.data, "승인 처리에 실패했어요.");
}
