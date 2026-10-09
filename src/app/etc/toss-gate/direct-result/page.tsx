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
// [되돌리는 방법] 이 방식이 잘 안 되면 ../page.tsx의 TOSS_RESULT_LANDING_PATH 상수만
// "/etc/toss-gate/result"로 되돌리세요 - 그러면 기존에 검증된 리다이렉트 경유 방식
// (result/complete 페이지 + 자바 billingAuthResult.nhd)으로 바로 복귀됩니다. 그 파일들은
// 전부 그대로 남겨뒀습니다.

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import axios from "axios";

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

  // [클라이언트] 이 페이지가 뜨자마자, Toss가 붙여준 authKey/customerKey로 자바 JSON API를
  // 직접 호출합니다. 언마운트 중 응답이 늦게 와서 state를 잘못 덮어쓰는 걸 막기 위해
  // isCancelled 플래그를 씁니다 (charge-form.tsx의 fetchChargeWebInfo와 같은 패턴).
  useEffect(() => {
    let isCancelled = false;

    const authKey = searchParams.get("authKey");
    const customerKey = searchParams.get("customerKey");
    const failMessage = searchParams.get("message");
    const mcustNo = searchParams.get("mcustNo") ?? DEFAULT_MCUST_NO;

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
          },
        );

        if (isCancelled) {
          return;
        }

        if (response.data.result !== "SUCCESS" || response.data.data === null) {
          setIsSuccess(false);
          setStatusMessage(`빌링키 발급 실패: ${response.data.message}`);
          return;
        }

        setIsSuccess(true);
        setStatusMessage(
          `계좌 등록이 완료되었습니다. (회원번호: ${response.data.data.mcustNo})`,
        );
      } catch (error) {
        if (isCancelled) {
          return;
        }
        console.error("[클라이언트] billingAuthComplete 호출 실패", error);
        setIsSuccess(false);
        setStatusMessage("빌링키 발급 요청 중 오류가 발생했습니다.");
      }
    }

    completeBillingAuth();

    return () => {
      isCancelled = true;
    };
  }, [searchParams]);

  return (
    <div className="flex min-h-full items-center justify-center bg-zinc-50 px-6 py-24 text-center">
      <p
        className={
          isSuccess === false ? "text-sm text-red-500" : "text-sm text-zinc-500"
        }
      >
        {statusMessage}
      </p>
    </div>
  );
}
