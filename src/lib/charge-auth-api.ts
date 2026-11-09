// 충전 인증(앱 푸시 / QR) API를 부르는 함수 모음. (java-goods-legacy 의 PEBChargeAuthController)
//
// 흐름: /pay/rechargePay 에서 [충전하기] → 인증 요청(서버가 앱 푸시 발송 + 인증 요청 저장, features/pay/rechargePay 의 useRequestChargeAuth) → /pay/rechargeAuth 화면으로 이동
//       → 그 화면이 getChargeAuthStatus 를 2초 간격으로 폴링해서 앱 인증이 끝났는지 확인합니다.
//       (서버는 인증 시작 후 3분 안에 이 고객의 간편인증 이력이 생겼는지로 인증 완료를 판단합니다.)
// 브라우저(클라이언트 컴포넌트)에서만 호출하는 함수들입니다.

import axios from "axios";

const JAVA_API_HOST = process.env.NEXT_PUBLIC_JAVA_API_HOST;
const CHARGE_AUTH_API_BASE = "/mmall/pe/peb";

// /pay/rechargePay → /pay/rechargeAuth 로 넘어갈 때 URL에 싣는 파라미터 이름. 두 화면이 같은 이름을 써야 해서 여기에 모았습니다.
// (모두 민감하지 않은 값입니다. 인증 요청번호 authId는 서버 메모리의 요청을 가리키는 번호일 뿐입니다.)
export const AUTH_ID_PARAM = "authId";
export const CHARGE_AMOUNT_PARAM = "chargeAmt";
// 충전에 쓸 연동계좌 순번. 은행명/계좌번호를 URL로 넘기지 않고, 서버가 이 순번으로 계좌 정보를 찾습니다.
export const ACNT_SEQ_PARAM = "acntSeq";
// 앱 푸시 발송 결과("Y"/"N"). 푸시가 실패했어도 QR로 인증할 수 있어서, 인증 화면이 안내 문구만 띄웁니다.
export const PUSH_YN_PARAM = "pushYn";

// 임시 확인 TODO 회원번호는 로그인 세션에서 받아야 하지만 지금은 로그인이 없어서 테스트용 고정값을 씁니다.
// (java-goods-legacy 의 다른 더미/테스트 API 와 같은 값)
export const TEST_MCUST_NO = "TEST0001";

// 자바 hmfrnt.web.ResultData<T> 응답과 같은 모양입니다.
interface ResultData<T> {
  result: "SUCCESS" | "FAIL";
  message: string;
  data: T | null;
}

// PENDING=앱 인증 대기, APPROVED=앱에서 승인됨, EXPIRED=시간 만료
export type ChargeAuthStatus = "PENDING" | "APPROVED" | "EXPIRED";

export interface ChargeAuthStatusResult {
  authId: string;
  status: ChargeAuthStatus;
  remainSec: number;
}

// 자바 API 호스트 환경변수가 없을 때 던지는 에러. 화면에서 이 문구를 그대로 보여줍니다.
function getApiUrl(apiName: string): string {
  if (!JAVA_API_HOST) {
    throw new Error("환경변수(NEXT_PUBLIC_JAVA_API_HOST)가 설정되지 않았습니다. .env.local을 확인해주세요.");
  }

  return `${JAVA_API_HOST}${CHARGE_AUTH_API_BASE}/${apiName}.nhd`;
}

// 응답이 FAIL이거나 data가 없으면 서버가 보낸 메시지로 에러를 던지고, 성공이면 data를 돌려줍니다.
function unwrapResult<T>(responseData: ResultData<T>, fallbackMessage: string): T {
  if (responseData.result !== "SUCCESS" || responseData.data === null) {
    throw new Error(responseData.message || fallbackMessage);
  }

  return responseData.data;
}

// 충전 인증 상태 조회(폴링). 요청이 도중에 취소되면 signal 로 끊을 수 있습니다.
export async function getChargeAuthStatus(authId: string, signal?: AbortSignal): Promise<ChargeAuthStatusResult> {
  const response = await axios.post<ResultData<ChargeAuthStatusResult>>(
    getApiUrl("chargeAuthStatus"),
    { authId },
    { signal },
  );

  return unwrapResult(response.data, "인증 상태를 확인하지 못했어요.");
}

// [테스트용] 앱 인증 없이 승인된 것으로 처리합니다. (개발 전용)
export async function approveChargeAuthForTest(authId: string): Promise<ChargeAuthStatusResult> {
  const response = await axios.post<ResultData<ChargeAuthStatusResult>>(getApiUrl("chargeAuthApproveTest"), { authId });

  return unwrapResult(response.data, "승인 처리에 실패했어요.");
}
