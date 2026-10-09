"use client";
// [클라이언트 컴포넌트] 자바 PEAAutoChargeController#billingAuthResultPage가 빌링키 발급까지
// 마친 뒤 리다이렉트로 돌아오는 "최종 도착" 화면입니다.
//
// 역할이 비슷해 보이는 두 페이지 구분:
//  - ../result/page.tsx : Toss → 자바로 가는 "중간 경유지" (같은 origin으로 한 번 받아서
//    authKey/customerKey를 자바로 다시 넘겨줌. 자바가 아직 빌링키 발급 전)
//  - 이 페이지(complete)  : 자바 → 프론트로 돌아오는 "최종 도착지" (빌링키 발급까지 이미 끝난 뒤,
//    성공/실패 결과만 쿼리 파라미터로 받아서 보여줌. 여기서 더 이상 리다이렉트하지 않음)
//
// 빌링키 자체는 민감정보라 URL에 실려오지 않습니다 (자바 쪽에서 DB에만 저장).
// 등록된 계좌 정보를 화면에 보여주고 싶다면, mcustNo로 별도 조회 API(chrgAcntList.nhd 등)를
// 호출하는 방식을 추천합니다 - 지금은 성공/실패 여부만 안내합니다.

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

export default function TossGateCompletePage() {
  // useSearchParams는 프리렌더링 시 이 컴포넌트를 클라이언트 렌더링으로 전환시키기 때문에,
  // Next.js 문서(use-search-params.md)에서 권장하는 대로 Suspense 경계로 감싸서 사용합니다.
  return (
    <Suspense>
      <TossGateCompleteContent />
    </Suspense>
  );
}

function TossGateCompleteContent() {
  const searchParams = useSearchParams();

  // [클라이언트 state 아님] 자바가 리다이렉트하면서 붙여준 값을 한 번 읽기만 하면 되므로
  // useState 없이 useSearchParams로 매 렌더마다 읽어오는 것으로 충분합니다.
  const status = searchParams.get("status"); // "success" | "fail" | null(직접 URL로 들어온 경우)
  const mcustNo = searchParams.get("mcustNo");
  const message = searchParams.get("message");

  const isSuccess = status === "success";
  const isFail = status === "fail";

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 bg-zinc-50 px-6 py-24 text-center">
      {isSuccess && (
        <>
          <p className="text-lg font-bold text-zinc-900">
            계좌 등록이 완료되었습니다.
          </p>
          {mcustNo && (
            <p className="text-sm text-zinc-500">회원번호: {mcustNo}</p>
          )}
        </>
      )}

      {isFail && (
        <>
          <p className="text-lg font-bold text-zinc-900">
            계좌 등록에 실패했습니다.
          </p>
          {message && <p className="text-sm text-red-500">{message}</p>}
        </>
      )}

      {!isSuccess && !isFail && (
        <p className="text-sm text-zinc-400">
          잘못된 접근입니다. 계좌 등록 화면에서 다시 시도해주세요.
        </p>
      )}
    </div>
  );
}
