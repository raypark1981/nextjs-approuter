"use client";
// [클라이언트 컴포넌트] Toss 결제창(iframe)이 계좌 인증을 마치고 최상위 창을 리다이렉트로
// 돌려보내는 "착지" 페이지입니다.
//
// 왜 이 페이지가 필요한가:
// ../page.tsx(billingAuth 화면)에서 successUrl/failUrl을 자바 백엔드(localhost:8080) 주소로
// 직접 넣었더니, 브라우저가 "Unsafe attempt to initiate navigation"으로 막았습니다.
// Toss iframe이 "자기 자신과도, 최상위 페이지와도 다른 제3의 origin"으로 최상위 창을
// 이동시키려 하면 브라우저가 차단하기 때문입니다 (Toss 공식 문서에도 리다이렉트 URL을
// 결제 요청 페이지와 같은 origin으로 맞추라고 안내되어 있습니다).
//
// 그래서 successUrl/failUrl을 이 페이지(= billingAuth 화면과 같은 origin)로 먼저 받습니다.
// 이 페이지에 도착한 시점부터는 "Toss iframe이 남의 origin으로 리다이렉트하는 것"이 아니라
// "우리 페이지 자신의 스크립트가 스스로를 리다이렉트하는 것"이 되므로 origin 제약이 없습니다.
// 그 다음 authKey/customerKey를 그대로 들고 자바 백엔드(billingAuthResult.nhd)로 다시
// 리다이렉트합니다 - authKey를 실제 빌링키로 교환하는 로직은 이미 그 자바 엔드포인트에
// 구현되어 있어서, 여기서는 값만 이어서 넘겨줄 뿐 새로 구현하지 않습니다.

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

// authKey를 실제 빌링키로 교환하는 자바 백엔드(hmfrnt)의 호스트.
// 경로(billingAuthResult.nhd)는 이 화면 전용이라 코드에 직접 두고, 호스트만 환경변수로 뺐습니다.
const JAVA_API_HOST = process.env.NEXT_PUBLIC_JAVA_API_HOST;
const BILLING_AUTH_RESULT_PATH = "/mmall/pe/pea/billingAuthResult.nhd";

// Toss가 successUrl/failUrl에 붙여서 돌려주는 값 + 우리가 앞 페이지에서 실어보낸 mcustNo 중,
// 자바 결과 페이지(billingAuthResultPage)로 그대로 이어서 넘겨줄 파라미터 목록입니다.
const FORWARDED_PARAM_NAMES = [
  // 예약충전 화면에서 시작한 계좌 등록이면 "Y" (자바가 자동충전 1/2순위를 밀어내지 않고 계좌만 등록)
  "rsvChrgYn",
  "authKey",
  "customerKey",
  "code",
  "message",
  "mcustNo",
] as const;

export default function TossGateResultPage() {
  // useSearchParams는 프리렌더링 시 이 컴포넌트를 클라이언트 렌더링으로 전환시키기 때문에,
  // Next.js 문서(use-search-params.md)에서 권장하는 대로 Suspense 경계로 감싸서 사용합니다.
  return (
    <Suspense>
      <TossGateResultContent />
    </Suspense>
  );
}

function TossGateResultContent() {
  const searchParams = useSearchParams();

  // [클라이언트 state] 화면에 보여줄 상태 문구. 이 페이지는 사람이 오래 머무르는 화면이
  // 아니라 곧바로 자바 쪽으로 다시 넘어가는 중간 경유지라, 잠깐 보일 안내 문구만 있으면 됩니다.
  const [statusMessage, setStatusMessage] = useState(
    "인증 결과를 확인하는 중입니다...",
  );

  // [클라이언트] 이 페이지가 뜨자마자 자바 결과 페이지로 다시 리다이렉트합니다.
  // 여기서 하는 리다이렉트는 "우리 페이지 자신"이 자기 자신을 이동시키는 것이라
  // (Toss의 cross-origin iframe이 시키는 게 아니라) origin 제약과 무관하게 항상 허용됩니다.
  useEffect(() => {
    if (!JAVA_API_HOST) {
      setStatusMessage(
        "환경변수(NEXT_PUBLIC_JAVA_API_HOST)가 설정되지 않았습니다. .env.local을 확인해주세요.",
      );
      return;
    }

    const forwardedParams = new URLSearchParams();
    for (const paramName of FORWARDED_PARAM_NAMES) {
      const value = searchParams.get(paramName);
      if (value !== null) {
        forwardedParams.set(paramName, value);
      }
    }

    setStatusMessage("인증이 완료되어 결과 처리 화면으로 이동합니다...");
    window.location.href = `${JAVA_API_HOST}${BILLING_AUTH_RESULT_PATH}?${forwardedParams.toString()}`;
  }, [searchParams]);

  return (
    <div className="flex min-h-full items-center justify-center bg-zinc-50 px-6 py-24 text-center">
      <p className="text-sm text-zinc-500">{statusMessage}</p>
    </div>
  );
}
