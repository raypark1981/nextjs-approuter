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
import { isTossSdkLoaded, startTossBillingAuth, TOSS_SDK_URL } from "@/lib/toss-billing-auth";

// SDK 타입(window.TossPayments), clientKey, 착지 경로(successUrl/failUrl), 기본 mcustNo 는 계좌 등록 화면과 같이 쓰도록
// src/lib/toss-billing-auth.ts 로 옮겼습니다. 이 화면은 그걸 불러 쓰기만 합니다.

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
  // [클라이언트 state 아님] 이 페이지 URL(ptcoOrigin, mcustNo 등)은 인증창을 열 때 한 번 읽어서 쓰기만 하면 되므로
  // useSearchParams로 매 렌더마다 읽어오는 것으로 충분합니다. (mcustNo 기본값 처리는 startTossBillingAuth 안에 있습니다)
  const searchParams = useSearchParams();

  // [클라이언트 state] Toss SDK(<script>) 로드가 끝났는지 여부. 로드되기 전엔 버튼을
  // 눌러도 window.TossPayments가 없어서 아무 일도 못 하므로, 버튼 비활성화에 씁니다.
  const [isTossSdkReady, setIsTossSdkReady] = useState(false);

  // [클라이언트 state] 화면에 보여줄 상태 문구. 결제창이 뜨기 전까지 빈 화면만 보이면
  // 안 되니까, 지금 뭘 하고 있는지/실패했는지를 잠깐 보여주는 용도입니다.
  const [statusMessage, setStatusMessage] = useState(
    "Toss 결제 SDK를 불러오는 중입니다...",
  );

  // [클라이언트 함수] Toss SDK(<script>)가 로드를 마치면 자동으로 호출됩니다.
  // 여기서는 "이제 버튼을 눌러도 된다"는 상태만 바꿔줄 뿐, 인증창은 여기서 열지 않습니다 -
  // 자동 호출은 브라우저 정책에 막힌다는 걸 확인했습니다(위 설명 참고).
  function handleTossScriptReady() {
    if (!isTossSdkLoaded()) {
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
  async function handleStartBillingAuthClick() {
    setStatusMessage("빌링 인증창을 여는 중입니다...");

    try {
      await startTossBillingAuth(searchParams);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "빌링 인증창을 여는 중 오류가 발생했습니다.");
    }
  }

  return (
    <>
      <Script
        src={TOSS_SDK_URL}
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
