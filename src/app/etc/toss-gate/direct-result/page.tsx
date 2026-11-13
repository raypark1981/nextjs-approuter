"use client";
// [클라이언트 컴포넌트] Toss 결제창(iframe)이 계좌 인증을 마치고 돌아오는 착지 페이지 - "실험판".
//
// 기존 ../result/page.tsx는 authKey/customerKey를 받아서 자바 페이지(billingAuthResult.nhd)로
// 다시 리다이렉트하고, 그 자바가 또 ../complete로 리다이렉트해주는 "페이지 이동 2번" 구조였습니다.
// 여기서는 리다이렉트 없이, 이 페이지가 axios로 자바의 JSON API(billingAuthComplete.nhd)를
// 직접 호출해서 응답을 그 자리에서 받고, 같은 페이지 안에서 바로 성공/실패를 보여줍니다.
// 이건 "네비게이션"이 아니라 "데이터 요청"이라 CORS(자바 쪽 @CrossOrigin)로 정상 허용되고,
// cross-origin iframe의 top-frame navigation 제약과는 아예 무관합니다.
//
// 결과가 나오면 원래 화면(/pay/registerAccount)으로 같은 창에서 돌아갑니다.
//  - 성공: 바로 돌아가고(location.replace라서 뒤로가기로 이 화면에 다시 오지 않음), 돌아간 화면이 새로 로드되며
//          "계좌 등록 완료"를 보여줍니다.
//  - 실패/취소: 이유를 보여주고 [계좌 관리로 돌아가기] 버튼을 누르면 돌아갑니다.
// 돌아갈 주소는 URL 파라미터로 받지 않고 register-account-flow.ts에 고정해 둡니다. (open redirect 방지)
//
// [되돌리는 방법] 이 방식이 잘 안 되면 src/lib/toss-billing-auth.ts의 TOSS_RESULT_LANDING_PATH 상수만
// "/etc/toss-gate/result"로 되돌리세요 - 그러면 기존에 검증된 리다이렉트 경유 방식
// (result/complete 페이지 + 자바 billingAuthResult.nhd)으로 바로 복귀됩니다. 그 파일들은
// 전부 그대로 남겨뒀습니다.

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import axios from "axios";
import { buildRegisterAccountReturnUrl } from "@/lib/register-account-flow";

// authKey를 실제 빌링키로 교환하는 자바 백엔드(hmfrnt)의 호스트.
const JAVA_API_HOST = process.env.NEXT_PUBLIC_JAVA_API_HOST;
const BILLING_AUTH_COMPLETE_PATH = "/mmall/pe/pea/billingAuthComplete.nhd";

// PEAAutoChargeController#billingAuthResultPage와 동일한 이유로 쓰는 테스트용 고정값.
// (TODO: 나중에 로그인 세션값으로 교체)
const DEFAULT_MCUST_NO = "TEST0001";

// 자바 hmfrnt.web.ResultData<PEAAutoChargeResVO> 응답과 동일한 모양입니다.
// 지금 이 화면에서 실제로 쓰는 필드(mcustNo)만 타입을 달아뒀습니다.
interface BillingAuthCompleteApiResponse {
  result: "SUCCESS" | "FAIL";
  message: string;
  data: { mcustNo: string } | null;
}

export default function TossGateDirectResultPage() {
  // useSearchParams는 프리렌더링 시 이 컴포넌트를 클라이언트 렌더링으로 전환시키기 때문에,
  // Next.js 문서(use-search-params.md)에서 권장하는 대로 Suspense 경계로 감싸서 사용합니다.
  return (
    <Suspense>
      <TossGateDirectResultContent />
    </Suspense>
  );
}

function TossGateDirectResultContent() {
  const searchParams = useSearchParams();

  // [클라이언트 state] 화면에 보여줄 상태 문구.
  const [statusMessage, setStatusMessage] = useState(
    "인증 결과를 확인하는 중입니다...",
  );
  // [클라이언트 state] 문구 색을 성공/실패로 구분하기 위한 값. null이면 "처리 중"으로 취급합니다.
  const [isSuccess, setIsSuccess] = useState<boolean | null>(null);

  // [클라이언트 함수] 실패했을 때 [계좌 관리로 돌아가기] 버튼 클릭 → 결과(FAIL)를 붙여 registerAccount로 이동
  function handleReturnToRegisterAccount() {
    window.location.replace(buildRegisterAccountReturnUrl(searchParams, "FAIL"));
  }

  // 자바 API를 이미 호출했는지. authKey 는 한 번만 쓸 수 있는 값이라 두 번 호출하면 두 번째가 실패합니다.
  // 개발 모드(React StrictMode)는 effect 를 일부러 두 번 실행하는데, 그때도 한 번만 호출하도록 막는 용도입니다.
  const hasRequestedRef = useRef(false);

  // [클라이언트] 이 페이지가 뜨자마자, Toss가 붙여준 authKey/customerKey로 자바 JSON API를
  // "딱 한 번" 호출합니다. (charge-form.tsx 의 isCancelled 패턴을 쓰지 않은 이유: 이 요청은 취소하고 다시 보내면 안 되는
  // 일회성 요청이라, effect 가 다시 실행돼도 새로 보내지 않고 처음 요청의 결과를 그대로 화면에 반영합니다.)
  useEffect(() => {
    if (hasRequestedRef.current) {
      return;
    }
    hasRequestedRef.current = true;

    const authKey = searchParams.get("authKey");
    const customerKey = searchParams.get("customerKey");
    const failMessage = searchParams.get("message");
    const mcustNo = searchParams.get("mcustNo") ?? DEFAULT_MCUST_NO;
    // 예약충전 화면에서 시작한 계좌 등록이면 "Y". 자바가 자동충전 1/2순위를 밀어내지 않고 계좌만 등록합니다.
    // (없으면 보내지 않아서 기존 자동충전 화면 동작 그대로입니다)
    const rsvChrgYn = searchParams.get("rsvChrgYn");

    if (!authKey || !customerKey) {
      setIsSuccess(false);
      setStatusMessage(`인증 실패: ${failMessage ?? "알 수 없는 오류"}`);
      return;
    }

    if (!JAVA_API_HOST) {
      setIsSuccess(false);
      setStatusMessage(
        "환경변수(NEXT_PUBLIC_JAVA_API_HOST)가 설정되지 않았습니다. .env.local을 확인해주세요.",
      );
      return;
    }

    async function completeBillingAuth() {
      try {
        const response = await axios.post<BillingAuthCompleteApiResponse>(
          `${JAVA_API_HOST}${BILLING_AUTH_COMPLETE_PATH}`,
          {
            authKey,
            customerKey,
            mcustNo,
            // billingAuth.jsp/원본 흐름과 동일하게 TRANSFER로 고정합니다.
            payMethod: "TRANSFER",
            ...(rsvChrgYn !== null && { rsvChrgYn }),
          },
        );

        if (response.data.result !== "SUCCESS" || response.data.data === null) {
          setIsSuccess(false);
          setStatusMessage(`빌링키 발급 실패: ${response.data.message}`);
          return;
        }

        setIsSuccess(true);
        setStatusMessage(
          `계좌 등록이 완료되었습니다. 계좌 관리 화면으로 돌아갑니다... (회원번호: ${response.data.data.mcustNo})`,
        );
        window.location.replace(buildRegisterAccountReturnUrl(searchParams, "SUCCESS"));
      } catch (error) {
        console.error("[클라이언트] billingAuthComplete 호출 실패", error);
        setIsSuccess(false);
        setStatusMessage("빌링키 발급 요청 중 오류가 발생했습니다.");
      }
    }

    completeBillingAuth();
  }, [searchParams]);

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 bg-zinc-50 px-6 py-24 text-center">
      <p
        className={
          isSuccess === false ? "text-sm text-red-500" : "text-sm text-zinc-500"
        }
      >
        {statusMessage}
      </p>

      {isSuccess === false && (
        <button
          type="button"
          onClick={handleReturnToRegisterAccount}
          className="rounded-md border border-indigo-600 px-6 py-3 text-sm font-semibold text-indigo-700"
        >
          계좌 관리로 돌아가기
        </button>
      )}
    </div>
  );
}
