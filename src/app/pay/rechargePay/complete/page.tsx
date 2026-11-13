"use client";
// [클라이언트 컴포넌트] 충전 완료 화면 ("포인트 충전이 완료되었습니다. 다시 주문서로 돌아갑니다." / H_ETC_CHA1_170).
//
// 충전 인증 화면(/pay/rechargeAuth)이 충전 API를 부르고 받은 승인원장번호(aprvlLedgNo)를 주소에 붙여 이 화면으로 보냅니다.
// 이 화면은 그 번호로 서버에 충전 결과를 물어서 아래 값을 보여줍니다.
//   - 충전된 포인트   : AP_TRAN_LEDG_PTC_DTL.OCRN_PNT
//   - 충전 전 포인트  : AP_TRAN_LEDG_DTL.BEF_RMND_PNT
//   - 충전 후 포인트  : 충전 전 + 충전된 포인트
// [확인]을 누르면 제휴사 창에 결과(recharge/SUCCESS, 충전 금액)를 postMessage로 전달하고 창을 닫습니다. (docs/postmessage-guide.md)
//
// URL 파라미터: aprvlLedgNo(승인원장번호), ptcoOrigin 등 제휴사가 붙여 준 값. 정의는 src/lib/charge-auth-api.ts 참고.

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import HpointWebviewFrame from "@/components/hpoint-webview-frame";
import { useChargeResult } from "@/features/pay/rechargeComplete/hook/useRechargeComplete";
import { APRVL_LEDG_NO_PARAM, TEST_MCUST_NO } from "@/lib/charge-auth-api";
import { describeSendFailReason, sendResultAndClose } from "@/lib/partner-message";

// 포인트를 "100,000P" 모양으로 바꿉니다.
function formatPoint(point: number): string {
  return `${point.toLocaleString("ko-KR")}P`;
}

export default function RechargeCompletePage() {
  // useSearchParams는 Suspense 경계 안에서 써야 합니다 (다른 화면들과 같은 방식)
  return (
    <Suspense>
      <RechargeCompleteContent />
    </Suspense>
  );
}

function RechargeCompleteContent() {
  const searchParams = useSearchParams();
  const aprvlLedgNo = searchParams.get(APRVL_LEDG_NO_PARAM);

  // 임시 확인 TODO 회원번호는 로그인 세션에서 받아야 하지만 지금은 로그인이 없어서 테스트용 고정값을 씁니다.
  const chargeResultQuery = useChargeResult(TEST_MCUST_NO, aprvlLedgNo);

  // [클라이언트 state] [확인] 클릭 후 제휴사에 결과를 못 보냈을 때 보여줄 안내 문구
  const [noticeMessage, setNoticeMessage] = useState("");

  // [클라이언트 함수] [확인] 클릭 → 결과를 제휴사에 postMessage로 전달하고 창을 닫습니다.
  function handleConfirm() {
    if (chargeResultQuery.data === undefined) {
      return;
    }

    const partnerOrigin = searchParams.get("ptcoOrigin");

    const sendResult = sendResultAndClose(
      { action: "recharge", result: "SUCCESS", data: { chargeAmount: chargeResultQuery.data.chargeAmount } },
      partnerOrigin,
    );

    if (!sendResult.ok) {
      // 직접 접속했거나 허용되지 않은 ptcoOrigin이면 전달하지 못합니다. 조용히 아무 일도 안 일어나면 헷갈리니 안내합니다.
      setNoticeMessage(describeSendFailReason(sendResult.reason));
    }
  }

  // 승인원장번호가 없으면(주소를 직접 열었을 때 등) 조회할 수 없습니다.
  if (aprvlLedgNo === null || aprvlLedgNo === "") {
    return (
      <HpointWebviewFrame>
        <section className="mt-24 text-center">
          <h1 className="text-xl font-bold leading-8 text-zinc-900">충전 내역을 확인할 수 없어요</h1>
          <p className="mt-3 text-sm leading-6 text-zinc-500">승인 번호가 없어요. 충전 화면에서 다시 시작해주세요.</p>
        </section>
      </HpointWebviewFrame>
    );
  }

  const chargeResult = chargeResultQuery.data;

  // 아직 불러오는 중이거나 불러오지 못했을 때
  if (chargeResult === undefined) {
    return (
      <HpointWebviewFrame>
        <section className="mt-24 text-center">
          <h1 className="text-xl font-bold leading-8 text-zinc-900">
            {chargeResultQuery.isError ? "충전 내역을 불러오지 못했어요" : "충전 내역을 불러오고 있어요"}
          </h1>
          {chargeResultQuery.isError && (
            <p className="mt-3 text-sm leading-6 text-red-500">{chargeResultQuery.error.message}</p>
          )}
        </section>

        {chargeResultQuery.isError && (
          <button
            type="button"
            onClick={() => chargeResultQuery.refetch()}
            className="mt-auto w-full rounded-md bg-indigo-600 py-4 text-base font-semibold text-white"
          >
            다시 시도
          </button>
        )}
      </HpointWebviewFrame>
    );
  }

  return (
    <HpointWebviewFrame>
      <section className="mt-10 text-center">
        <h1 className="text-xl font-bold leading-8 text-zinc-900">
          포인트 충전이 완료되었습니다.
          <br />
          다시 주문서로 돌아갑니다.
        </h1>
        <p className="mt-3 text-xs leading-5 text-zinc-500">
          만약 주문서로 돌아가지 않는다면
          <br />
          뒤로가기를 눌러 이동해 주세요.
        </p>
      </section>

      {/* 임시 확인 TODO 디자인의 P+ 포인트 아이콘 이미지가 없어 자리표시(보라색 원)로 둡니다. */}
      <section className="mt-10 flex flex-col items-center">
        <div
          aria-hidden="true"
          className="flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-violet-700 text-6xl font-bold text-white shadow-lg"
        >
          P
        </div>
        <p aria-label="충전된 포인트" className="mt-6 text-2xl font-bold text-indigo-700">
          + {formatPoint(chargeResult.chargeAmount)}
        </p>
      </section>

      <section className="mt-8 rounded-md bg-zinc-100 px-4 py-4 text-center text-sm leading-6 text-zinc-700">
        <p>충전 전 : {formatPoint(chargeResult.beforePnt)}</p>
        <p>충전 후 : {formatPoint(chargeResult.afterPnt)}</p>
      </section>

      {noticeMessage && <p className="mt-auto pt-4 text-center text-xs text-red-500">{noticeMessage}</p>}
      <button
        type="button"
        onClick={handleConfirm}
        className={`${noticeMessage ? "mt-2" : "mt-auto"} w-full rounded-md bg-indigo-600 py-4 text-base font-semibold text-white`}
      >
        확인
      </button>
    </HpointWebviewFrame>
  );
}
