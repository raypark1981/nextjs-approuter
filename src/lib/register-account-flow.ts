// 계좌 등록 흐름(registerAccount → toss-gate → direct-result → registerAccount)에서
// 세 화면이 같이 쓰는 규칙입니다. 화면마다 따로 적으면 서로 어긋나기 쉬워서 한 곳에 모았습니다.
//
// 이 파일의 함수 중 window를 쓰는 것은 브라우저에서만(클릭 핸들러/useEffect 안에서) 호출하세요.

// 돌아갈 화면의 주소는 URL 파라미터로 받지 않고 app-hosts.ts에 고정해 둡니다.
// (파라미터로 받으면 아무 사이트로나 보내는 open redirect가 됩니다.) 개발/운영 호스트는 NEXT_PUBLIC_APP_ENV로 고릅니다.
import { REGISTER_ACCOUNT_URL } from "@/lib/app-hosts";

// 돌아온 registerAccount가 결과를 알 수 있게 붙여 주는 파라미터 이름과 값.
// (authKey, customerKey, 빌링키 같은 민감한 값은 싣지 않습니다. 결과 표시만 싣습니다.)
export const REGISTER_RESULT_PARAM = "registerResult";
export type RegisterResult = "SUCCESS" | "FAIL";

// 흐름 내내 이어 붙여 가는 파라미터. 제휴사가 /pay/registerAccount를 열 때 붙여 준 값들입니다.
// 이 목록에 없는 파라미터(Toss가 붙이는 authKey, code, message 등)는 이어지지 않습니다.
// rsvChrgYn: "Y" 이면 예약충전 화면에서 시작한 계좌 등록. 자바 빌링키 발급 API 까지 전달되어 자동충전 1/2순위를 밀어내지 않고 계좌만 등록합니다.
const FLOW_PARAM_NAMES = ["ptcdId", "ptcoChId", "clientEnv", "ptcoOrigin", "rsvChrgYn"];

// source 중에서 흐름에 필요한 파라미터만 골라 새 URLSearchParams로 돌려줍니다.
export function
  pickFlowParams(source: URLSearchParams): URLSearchParams {
  const flowParams = new URLSearchParams();

  for (const paramName of FLOW_PARAM_NAMES) {
    const paramValue = source.get(paramName);

    if (paramValue !== null) {
      flowParams.set(paramName, paramValue);
    }
  }

  return flowParams;
}

// 계좌 등록이 끝났을 때 돌아갈 registerAccount 주소를 만듭니다. (흐름 파라미터 + 결과 표시)
export function buildRegisterAccountReturnUrl(
  source: URLSearchParams,
  result: RegisterResult,
): string {
  const returnUrl = new URL(REGISTER_ACCOUNT_URL, window.location.origin);
  returnUrl.search = pickFlowParams(source).toString();
  returnUrl.searchParams.set(REGISTER_RESULT_PARAM, result);

  return returnUrl.toString();
}
