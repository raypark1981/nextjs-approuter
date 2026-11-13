// Toss 빌링(자동결제) 인증창을 여는 공용 코드입니다. (java-goods-legacy 의 billingAuth.jsp 를 옮긴 것)
// 계좌 등록 화면(/pay/registerAccount)과 토스 게이트 화면(/etc/toss-gate)이 같이 씁니다.
//
// 쓰는 순서
//   1. 화면에 <Script src={TOSS_SDK_URL} onReady={...} onError={...} /> 를 둡니다. (SDK 가 window.TossPayments 를 심어 줍니다)
//   2. 사용자가 누른 버튼의 클릭 핸들러 안에서 startTossBillingAuth(...) 를 부릅니다.
//      → 자동 호출(useEffect/onReady)은 브라우저가 막습니다. Toss 인증창(iframe)이 나중에 successUrl 로 최상위 창을
//        이동시키려면 "진짜 사용자 클릭에서 시작된 흐름"이어야 하기 때문입니다. (자세한 시행착오: /etc/toss-gate/page.tsx 상단 주석)
//   3. 인증이 끝나면 Toss 가 TOSS_RESULT_LANDING_PATH 로 보내고, 그 화면이 빌링키 발급 API 를 부른 뒤 registerAccount 로 돌아갑니다.
//
// 이 파일의 함수는 브라우저에서만(클릭 핸들러 안에서) 호출하세요.

import { pickFlowParams } from "@/lib/register-account-flow";

// Toss Payments v2 SDK 주소 (<Script src> 에 그대로 씁니다)
export const TOSS_SDK_URL = "https://js.tosspayments.com/v2/standard";

// Toss Payments v2 SDK가 <script> 로드 후 전역(window)에 심어주는 함수입니다.
// SDK 자체가 타입 정의를 안 주는 순수 스크립트라서, 우리가 쓰는 부분만 최소한으로 타입을 달아둡니다.
declare global {
  interface Window {
    TossPayments?: (clientKey: string) => TossPaymentsInstance;
  }
}

interface TossPaymentsInstance {
  payment: (options: { customerKey: string }) => TossPaymentInstance;
}

interface TossPaymentInstance {
  requestBillingAuth: (options: {
    method: string;
    successUrl: string;
    failUrl: string;
    customerEmail?: string;
    customerName?: string;
  }) => Promise<void>;
}

// requestBillingAuth가 실패(사용자 취소 등)했을 때 .catch(...)로 넘어오는 에러 모양입니다.
// Toss 문서 기준으로 사용자가 인증창을 취소하면 code가 "USER_CANCEL"로 내려옵니다.
interface TossPaymentsError {
  code: string;
  message: string;
}

// 개발/운영마다 다른 값(test_ck_... / live_ck_...)을 쓰는 공개 키입니다. 값은 .env.local 에 두고, 필요한 키 목록은 .env.example 을 참고하세요.
// TODO(API): 나중엔 /pe/peb/chargeWebInfo.nhd가 내려주는 hdgm.clientKey 값을 쓰는 걸 추천합니다.
const TOSS_CLIENT_KEY = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY;

// successUrl/failUrl로 쓸 이 앱 안의 착지 경로. Toss iframe이 리다이렉트할 목적지는 반드시
// "인증창을 연 페이지와 같은 origin"이어야 하므로 자바 백엔드 주소가 아니라 이 Next.js 라우트를 씁니다.
// 지금은 자바 리다이렉트 없이 axios로 바로 결과를 받는 "실험판"(direct-result)을 가리킵니다.
// 문제가 생기면 이 상수만 "/etc/toss-gate/result"로 되돌리면 기존 리다이렉트 경유 방식으로 복귀됩니다.
const TOSS_RESULT_LANDING_PATH = "/etc/toss-gate/direct-result";

// PEAAutoChargeController#billingAuthResultPage가 지금은 mcustNo를 세션이 아니라 이 값으로 받고 있어서(TODO: 로그인 세션값으로 교체),
// 프론트에서도 같은 기본값을 둡니다. 화면 주소에 ?mcustNo=... 가 있으면 그 값을 씁니다.
const DEFAULT_MCUST_NO = "TEST0001";

// SDK가 로드됐는지 확인합니다. <Script onReady> 에서 부르세요.
export function isTossSdkLoaded(): boolean {
  return typeof window !== "undefined" && window.TossPayments !== undefined;
}

// Toss 빌링 인증창을 엽니다. 반드시 사용자 클릭 핸들러 안에서 부르세요(첫 await 전에 requestBillingAuth 까지 동기로 도달해야 클릭이 인정됩니다).
//
// searchParams: 지금 화면 주소의 파라미터. ptcoOrigin/clientEnv/rsvChrgYn 등 흐름 값만 골라 착지 주소에 이어 붙여서,
//               인증이 끝나 registerAccount 로 돌아간 뒤에도 값을 잃지 않습니다. (register-account-flow.ts 의 pickFlowParams)
//
// 성공하면 Toss 가 이 페이지를 착지 주소로 이동시키므로 Promise 는 사실상 거기서 끝납니다.
// 실패/취소하면 화면에 그대로 보여줘도 되는 문구를 담은 Error 로 reject 합니다.
export async function startTossBillingAuth(searchParams: URLSearchParams): Promise<void> {
  if (!isTossSdkLoaded() || window.TossPayments === undefined) {
    throw new Error("Toss SDK가 아직 준비되지 않았습니다.");
  }

  if (!TOSS_CLIENT_KEY) {
    throw new Error("환경변수(NEXT_PUBLIC_TOSS_CLIENT_KEY)가 설정되지 않았습니다. .env.local을 확인해주세요.");
  }

  // billingAuth.jsp와 동일: customerKey는 매 시도마다 새로 발급합니다.
  const customerKey = `customer_${Date.now()}`;
  const tossPayments = window.TossPayments(TOSS_CLIENT_KEY);
  const payment = tossPayments.payment({ customerKey });

  const landingParams = pickFlowParams(searchParams);
  landingParams.set("mcustNo", searchParams.get("mcustNo") ?? DEFAULT_MCUST_NO);
  const landingUrl = `${window.location.origin}${TOSS_RESULT_LANDING_PATH}?${landingParams.toString()}`;

  try {
    await payment.requestBillingAuth({
      method: "TRANSFER",
      successUrl: landingUrl,
      failUrl: landingUrl,
      customerEmail: "test@example.com",
      customerName: "테스트",
    });
  } catch (error) {
    const tossError = error as TossPaymentsError;

    if (tossError.code === "USER_CANCEL") {
      throw new Error("사용자가 인증을 취소했습니다.");
    }

    console.error("[클라이언트] Toss 빌링 인증창 호출 실패", error);
    throw new Error(tossError.message ?? "빌링 인증창을 여는 중 오류가 발생했습니다.");
  }
}
