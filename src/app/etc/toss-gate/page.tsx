"use client";
// 이 파일 전체가 [클라이언트 컴포넌트]입니다. Toss SDK는 브라우저 window 객체에만 붙고,
// 결제/빌링 인증창을 여는 것도 브라우저에서만 할 수 있는 동작이라 서버 컴포넌트로는 못 만듭니다.
//
// java-goods-legacy의 src/main/webapp/WEB-INF/jsp/pe/pea/billingAuth.jsp 를 그대로 옮긴 화면입니다.
//
// [중요 - 시행착오 기록]
// 1) 처음엔 페이지 로드 후 자동으로 requestBillingAuth()를 호출했는데, 브라우저가
//    "The current window does not have permission to navigate the target frame" 오류로
//    막았습니다. Toss 인증창(iframe)이 나중에 successUrl로 최상위 창을 리다이렉트하려면
//    "이 흐름이 진짜 사용자 클릭에서 시작됐는지(user activation)"가 필요한데, onReady/useEffect처럼
//    프로그램이 스스로 호출한 코드는 이 조건을 만족 못 합니다. → 버튼 클릭 방식으로 변경.
// 2) 버튼 클릭으로 바꾼 뒤에도 같은 에러가 났는데, 원인이 하나 더 있었습니다: successUrl이
//    자바 백엔드(localhost:8080, 이 페이지와 다른 origin)를 직접 가리키고 있었던 것.
//    Toss 공식 문서에 "결제창을 iframe으로 띄울 때는 리다이렉트 URL을 결제 요청 페이지와
//    같은 origin으로 맞추라"는 안내가 있습니다 - Toss iframe이 "자신과도, 최상위 페이지와도
//    다른 제3의 origin"으로 최상위 창을 이동시키는 걸 브라우저가 막기 때문입니다.
//    그래서 successUrl/failUrl을 이 Next.js 앱 안의 같은 origin 경로(/etc/toss-gate/result)로
//    먼저 받고, 거기서(=이미 최상위 프레임 "자기 자신"의 코드라 origin 제약이 없음)
//    자바 백엔드로 다시 리다이렉트하는 구조로 바꿨습니다. 자바 쪽 코드는 그대로 재사용합니다.

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Script from "next/script";
import { pickFlowParams } from "@/lib/register-account-flow";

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

// billingAuth.jsp에 하드코딩돼 있던 clientKey를 환경변수로 뺐습니다. 개발/운영마다 다른 값
// (test_ck_... / live_ck_...)을 써야 해서이며, 클라이언트 컴포넌트에서 그대로 노출되는 공개 키라
// NEXT_PUBLIC_ 접두사가 필요합니다. 실제 값은 .env.local / 배포 환경변수에서 설정하고,
// 필요한 키 목록은 .env.example을 참고하세요.
// TODO(API): 나중엔 /pe/peb/chargeWebInfo.nhd가 내려주는 hdgm.clientKey 값을 쓰는 걸 추천합니다.
const TOSS_CLIENT_KEY = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY;

// successUrl/failUrl로 쓸 이 앱 안의 착지 경로. Toss iframe이 리다이렉트할 목적지는
// 반드시 "이 페이지(toss-gate)와 같은 origin"이어야 하므로, 자바 백엔드 주소를 직접 넣지 않고
// 이 Next.js 라우트를 넣습니다.
//
// 지금은 "실험판"인 direct-result(자바 리다이렉트 없이 axios로 바로 결과 받기)를 가리킵니다.
// 문제가 생기면 이 상수만 "/etc/toss-gate/result"로 되돌리세요 - 그러면 기존에 검증된
// 리다이렉트 경유 방식(result → 자바 billingAuthResult.nhd → complete)으로 바로 복귀됩니다.
// 두 경로 다 파일이 그대로 남아있어서 이 한 줄만 바꾸면 됩니다.
const TOSS_RESULT_LANDING_PATH = "/etc/toss-gate/direct-result";

// PEAAutoChargeController#billingAuthResultPage가 지금은 mcustNo를 세션이 아니라 이 값으로
// 하드코딩해서 받고 있어서(TODO: 나중에 로그인 세션값으로 교체 예정), 프론트에서도 같은 기본값을
// 맞춰뒀습니다. 실제로는 이 페이지 URL에 ?mcustNo=... 를 붙여서 넘어오면 그 값을 그대로 씁니다.
const DEFAULT_MCUST_NO = "TEST0001";

export default function TossGatePage() {
  // useSearchParams는 프리렌더링 시 이 컴포넌트를 클라이언트 렌더링으로 전환시키기 때문에,
  // Next.js 문서(use-search-params.md)에서 권장하는 대로 Suspense 경계로 감싸서 사용합니다.
  return (
    <Suspense>
      <TossGateContent />
    </Suspense>
  );
}

function TossGateContent() {
  // [클라이언트 state 아님] mcustNo는 화면에 보여지거나 사용자가 바꾸는 값이 아니라
  // "이 페이지 URL에 이미 들어있는 값을 한 번 읽어서 쓰기"만 하면 되므로 useState 없이
  // useSearchParams로 매 렌더마다 읽어오는 것으로 충분합니다.
  const searchParams = useSearchParams();
  const mcustNo = searchParams.get("mcustNo") ?? DEFAULT_MCUST_NO;

  // [클라이언트 state] Toss SDK(<script>) 로드가 끝났는지 여부. 로드되기 전엔 버튼을
  // 눌러도 window.TossPayments가 없어서 아무 일도 못 하므로, 버튼 비활성화에 씁니다.
  const [isTossSdkReady, setIsTossSdkReady] = useState(false);

  // [클라이언트 state] 화면에 보여줄 상태 문구. 결제창이 뜨기 전까지 빈 화면만 보이면
  // 안 되니까, 지금 뭘 하고 있는지/실패했는지를 잠깐 보여주는 용도입니다.
  const [statusMessage, setStatusMessage] = useState(
    "Toss 결제 SDK를 불러오는 중입니다...",
  );

  // [클라이언트 함수] Toss SDK(<script>)가 로드를 마치면 자동으로 호출됩니다.
  // 여기서는 "이제 버튼을 눌러도 된다"는 상태만 바꿔줄 뿐, requestBillingAuth()는
  // 여기서 부르지 않습니다 - 자동 호출은 브라우저 정책에 막힌다는 걸 확인했습니다(위 설명 참고).
  function handleTossScriptReady() {
    if (typeof window === "undefined" || !window.TossPayments) {
      setStatusMessage("Toss SDK 로드에 실패했습니다. 새로고침 해주세요.");
      return;
    }

    setIsTossSdkReady(true);
    setStatusMessage("아래 버튼을 눌러 계좌 인증을 시작해주세요.");
  }

  function handleErrorFromScript() {
    setStatusMessage(
      "Toss SDK 스크립트를 불러오지 못했습니다. 네트워크 상태를 확인해주세요.",
    );
  }

  // [클라이언트 함수] "계좌 등록하기" 버튼 클릭 핸들러. billingAuth.jsp의 버튼 클릭
  // 이벤트 리스너와 같은 위치입니다 - 진짜 클릭 이벤트 안에서 호출해야 브라우저가
  // 이후의 successUrl 리다이렉트를 허용합니다.
  function handleStartBillingAuthClick() {
    if (typeof window === "undefined" || !window.TossPayments) {
      setStatusMessage("Toss SDK가 아직 준비되지 않았습니다.");
      return;
    }

    if (!TOSS_CLIENT_KEY) {
      setStatusMessage(
        "환경변수(NEXT_PUBLIC_TOSS_CLIENT_KEY)가 설정되지 않았습니다. .env.local을 확인해주세요.",
      );
      return;
    }

    setStatusMessage("빌링 인증창을 여는 중입니다...");

    try {
      // billingAuth.jsp와 동일: customerKey는 매 시도마다 새로 발급합니다.
      const customerKey = `customer_${Date.now()}`;
      const tossPayments = window.TossPayments(TOSS_CLIENT_KEY);
      const payment = tossPayments.payment({ customerKey });

      // 같은 origin(window.location.origin)의 착지 페이지로 보냅니다.
      // mcustNo는 그 페이지가 자바로 다시 넘겨줄 때 그대로 이어붙일 값입니다.
      // 계좌 등록 흐름에서 넘어온 값(ptcoOrigin, clientEnv 등)도 같이 이어 붙여야, 인증이 끝난 착지 페이지가
      // 원래 화면(registerAccount)으로 돌아갈 때 그 값들을 잃지 않습니다.
      // 예약충전 화면에서 시작했다면(rsvChrgYn=Y) 그 값도 같이 가서, 착지 페이지가 자바 계좌 등록 API 에 전달합니다.
      const billingAuthResultParams = pickFlowParams(searchParams);
      billingAuthResultParams.set("mcustNo", mcustNo);
      const billingAuthResultUrl = `${window.location.origin}${TOSS_RESULT_LANDING_PATH}?${billingAuthResultParams.toString()}`;

      // billingAuth.jsp의 payment.requestBillingAuth(...) 호출부와 동일합니다.
      // requestBillingAuth는 Promise를 리턴하고, 사용자가 인증창을 취소하면
      // resolve/reject 없이 예외를 던지는 게 아니라 Promise를 reject하는 방식으로 알려줍니다.
      payment
        .requestBillingAuth({
          method: "TRANSFER",
          successUrl: billingAuthResultUrl,
          failUrl: billingAuthResultUrl,
          customerEmail: "test@example.com",
          customerName: "테스트",
        })
        .catch((error: TossPaymentsError) => {
          if (error.code === "USER_CANCEL") {
            setStatusMessage("사용자가 인증을 취소했습니다.");
          } else {
            console.error("[클라이언트] Toss 빌링 인증창 호출 실패", error);
            setStatusMessage(error.message);
          }
        });
    } catch (error) {
      console.error("[클라이언트] Toss 빌링 인증창 호출 실패", error);
      setStatusMessage("빌링 인증창을 여는 중 오류가 발생했습니다.");
    }
  }

  return (
    <>
      <Script
        src="https://js.tosspayments.com/v2/standard"
        onReady={handleTossScriptReady}
        onError={handleErrorFromScript}
      />

      <div className="flex min-h-full flex-col items-center justify-center gap-6 bg-zinc-50 px-6 py-24 text-center">
        <p className="text-sm text-zinc-500">{statusMessage}</p>

        <button
          type="button"
          onClick={handleStartBillingAuthClick}
          disabled={!isTossSdkReady}
          autoFocus
          className="rounded-md bg-indigo-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
        >
          계좌 등록하기 (빌링 인증)
        </button>
      </div>
    </>
  );
}
