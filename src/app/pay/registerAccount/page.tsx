"use client";
// [클라이언트 컴포넌트] "충전 계좌 관리" + "계좌 등록하기" 화면 (화면만 있는 샘플).
//
// 연동 가이드(docs/hpoint-charge-integration-guide.md)의 case1 "계좌등록"에서
// 계열사 주문서가 /pay/registerAccount?ptcdId=...&ptcoChId=...&clientEnv=... 로 호출하면 뜨는 화면입니다.
// 아래 주석의 ①~⑩ 번호는 가이드의 화면 설계(번호별 동작 표)에 붙은 번호와 같습니다.
//
// 지금은 화면 구성, "계좌 등록하기 → 토스 게이트 화면 → 취소/확인" 전환,
// ⑩ [확인] → /etc/toss-gate 로 같은 창 이동(location.href), 토스 인증이 끝나면 이 화면으로 돌아오고
// (?registerResult=SUCCESS|FAIL → 안내 문구 + 방금 등록한 계좌 한 줄), 그리고 ⑦ [확인]이
// 결과를 제휴사에 postMessage로 전달하고 창을 닫는 동작이 있습니다. (docs/postmessage-guide.md 참고)
// 나머지(계좌 목록 조회 API)는 아직 없어서, 돌아왔을 때 보이는 새 계좌는 샘플 한 줄입니다.
// ptcoOrigin 파라미터는 [확인]을 누를 때 읽고, ptcdId / ptcoChId / clientEnv는 지금은 읽지 않고
// 토스 게이트로 이동할 때 그대로 이어 붙이기만 합니다.

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import BankLogo from "@/components/bank-logo";
import HpointWebviewFrame from "@/components/hpoint-webview-frame";
import { describeSendFailReason, sendResultAndClose } from "@/lib/partner-message";
import { TOSS_GATE_URL } from "@/lib/app-hosts";
import { REGISTER_RESULT_PARAM } from "@/lib/register-account-flow";

interface ChargeAccount {
  accountSeq: number;
  bankName: string;
  // ④-2 은행명, 계좌번호(끝 4자리 제외 * 표시) - 이미 마스킹된 값이 내려온다고 가정합니다.
  maskedAccountNumber: string;
  // ④-3 계좌 관리 순위. 1/2순위가 "사용" 계좌이고, null이면 "미사용" 계좌입니다.
  priority: 1 | 2 | null;
  // 토스 인증을 마치고 돌아온 직후에 방금 등록한 계좌로 보여줄 때만 true입니다.
  isJustRegistered?: boolean;
}

// TODO(API): 가이드 화면 설계의 예시 데이터를 그대로 옮긴 샘플입니다. 실제로는 충전계좌 목록
// 조회 API로 받아오는 값입니다.
const sampleChargeAccounts: ChargeAccount[] = [
  { accountSeq: 1, bankName: "우리은행", maskedAccountNumber: "****7392", priority: 1 },
  { accountSeq: 2, bankName: "KB국민은행", maskedAccountNumber: "****3998", priority: 2 },
  { accountSeq: 3, bankName: "신한은행", maskedAccountNumber: "****9077", priority: null },
  { accountSeq: 4, bankName: "신한은행", maskedAccountNumber: "****1090", priority: null },
];

// TODO(API): 지금은 토스 인증 결과로 은행/계좌번호를 받아오지 않아서, 방금 등록했다는 걸 보여주기 위한 샘플 한 줄입니다.
// 실제로는 돌아온 화면이 충전계좌 목록 조회 API를 다시 호출해서 서버에 저장된 새 계좌를 받아옵니다.
const justRegisteredSampleAccount: ChargeAccount = {
  accountSeq: 5,
  bankName: "토스로 등록한 계좌",
  maskedAccountNumber: "****0000",
  priority: null,
  isJustRegistered: true,
};

function ChargeAccountRow({ account }: { account: ChargeAccount }) {
  const isActive = account.priority !== null;

  return (
    <li className="flex items-center gap-3 border-b border-zinc-200 py-4">
      {/* ④-1 충전계좌 은행 로고 / ④-4 미사용 계좌는 로고 컬러를 비활성(회색)으로 */}
      <BankLogo bankName={account.bankName} isActive={isActive} />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-zinc-900">
          {account.bankName}
          {account.isJustRegistered && (
            <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-semibold text-emerald-700">
              방금 등록
            </span>
          )}
        </p>
        <p className="mt-0.5 text-sm text-zinc-500">
          {account.maskedAccountNumber}
        </p>
      </div>

      <div className="shrink-0 text-right text-sm">
        {account.priority !== null ? (
          <>
            <p className="font-semibold text-zinc-900">{account.priority}순위</p>
            <p className="mt-0.5 text-zinc-500">사용</p>
          </>
        ) : (
          <p className="text-zinc-400">미사용</p>
        )}
      </div>
    </li>
  );
}

// ⑧ 토스페이먼츠 로고 자리. 공식 로고 에셋(SVG/PNG)이 준비되면 이 컴포넌트를 이미지로 교체하세요.
function TossPaymentsLogoPlaceholder() {
  return (
    <div aria-label="토스페이먼츠" className="text-[#0064ff]">
      <p className="text-6xl font-extrabold leading-none tracking-tight">toss</p>
      <p className="mt-1 text-2xl font-semibold">payments</p>
    </div>
  );
}

export default function RegisterAccountPage() {
  // useSearchParams는 Suspense 경계 안에서 써야 합니다 (다른 화면들과 같은 방식)
  return (
    <Suspense>
      <RegisterAccountContent />
    </Suspense>
  );
}

function RegisterAccountContent() {
  // 토스 인증을 마치고 돌아왔을 때 URL에 붙어 오는 결과("SUCCESS" | "FAIL"). 처음 열었을 땐 null입니다.
  const registerResult = useSearchParams().get(REGISTER_RESULT_PARAM);
  const displayedAccounts =
    registerResult === "SUCCESS"
      ? [...sampleChargeAccounts, justRegisteredSampleAccount]
      : sampleChargeAccounts;

  // [클라이언트 state] ⑧ 토스페이먼츠 게이트 화면을 보여줄지 여부.
  // ⑥ "+계좌 등록하기"를 누르면 true, ⑨ "취소"를 누르면 false가 됩니다.
  const [isTossGateOpen, setIsTossGateOpen] = useState(false);

  // [클라이언트 함수] ⑥ '+계좌 등록하기' 클릭 시 '토스페이먼츠 게이트' 화면 노출
  function handleOpenTossGate() {
    setIsTossGateOpen(true);
  }

  // [클라이언트 함수] ⑨ '취소' 버튼 클릭 시 창 닫기
  // 가이드의 "창 닫기"가 이 게이트 화면만 닫는 건지 팝업 전체를 닫는 건지 불분명해서,
  // 우선 게이트 화면만 닫고 충전 계좌 관리 화면으로 돌아가도록 만들었습니다.
  function handleCloseTossGate() {
    setIsTossGateOpen(false);
  }

  // [클라이언트 함수] ⑩ 토스 게이트의 '확인' 클릭 → 토스 계좌 인증 화면(/etc/toss-gate)으로 같은 창에서 이동
  // 팝업을 새로 열지 않고 지금 창을 그대로 이동시킵니다. (이 화면은 이미 제휴사가 연 팝업/웹뷰 안에 있음)
  // 현재 주소의 쿼리(ptcoOrigin, clientEnv 등)를 그대로 이어 붙여서, 이동한 뒤에도 값을 잃지 않게 합니다.
  // toss-gate 호스트는 NEXT_PUBLIC_APP_ENV(local/dev → localhost, 그 외 → 운영)에 따라 app-hosts.ts가 고릅니다.
  function handleMoveToTossGate() {
    // 상대 경로("/etc/toss-gate")든 전체 주소("https://호스트/etc/toss-gate")든 같은 코드로 처리되도록 URL 객체로 만듭니다.
    const tossGateUrl = new URL(TOSS_GATE_URL, window.location.origin);
    tossGateUrl.search = window.location.search;
    window.location.href = tossGateUrl.toString();
  }

  // [클라이언트 state] 결과를 제휴사에 전달하지 못했을 때 보여줄 안내 문구
  const [sendFailNotice, setSendFailNotice] = useState("");

  // [클라이언트 함수] ⑦ '확인' 버튼 클릭 → 변경내용(1순위 연동계좌)을 제휴사 주문서에 postMessage로 전달하고 창을 닫습니다.
  // (연동 가이드의 sendResultAndClose) 제휴사 주소는 제휴사가 팝업을 열 때 붙여 준 ptcoOrigin 파라미터입니다.
  function handleConfirm() {
    const partnerOrigin = new URLSearchParams(window.location.search).get("ptcoOrigin");
    const priorityOneAccount = sampleChargeAccounts.find((account) => account.priority === 1);

    const sendResult = sendResultAndClose(
      {
        action: "registerAccount",
        result: "SUCCESS",
        data: {
          linkedAccount: {
            bankName: priorityOneAccount?.bankName,
            // 계좌번호는 이미 마스킹된 "****7392" 형태에서 끝 4자리만 전달합니다.
            acntNoLast4: priorityOneAccount?.maskedAccountNumber.slice(-4),
          },
        },
      },
      partnerOrigin,
    );

    if (!sendResult.ok) {
      // 직접 접속했거나 허용되지 않은 ptcoOrigin이면 전달하지 못합니다. 조용히 아무 일도 안 일어나면 헷갈리니 안내합니다.
      setSendFailNotice(describeSendFailReason(sendResult.reason));
    }
  }

  return (
    <HpointWebviewFrame>
      {/* ③ 충전 계좌 관리 화면 */}
      <h1 className="mt-2 border-b border-zinc-300 pb-3 text-lg font-bold text-zinc-900">
        충전계좌 관리
      </h1>

      {/* 토스 인증을 마치고 돌아왔을 때의 결과 안내 */}
      {registerResult === "SUCCESS" && (
        <p className="mt-3 rounded-md bg-emerald-50 px-3 py-2 text-center text-sm text-emerald-700">
          계좌가 등록되었어요.
        </p>
      )}
      {registerResult === "FAIL" && (
        <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-center text-sm text-red-600">
          계좌 등록에 실패했거나 취소되었어요.
        </p>
      )}

      {/* ④ 충전계좌 관리 리스트 영역 */}
      <ul>
        {displayedAccounts.map((account) => (
          <ChargeAccountRow key={account.accountSeq} account={account} />
        ))}
      </ul>
      <p className="mt-4 text-center text-xs text-zinc-500">
        1순위 계좌 출금 실패 시, 2순위 계좌에서 충전됩니다.
      </p>

      {/* ⑤ 계좌 관련 주요 공지 (문구 고정, 하드코딩 영역) */}
      <p className="mt-6 bg-zinc-600 px-4 py-4 text-center text-sm leading-6 text-white">
        계좌 순위 변경 및 삭제는
        <br />
        H.Point 앱에서 진행할 수 있습니다.
      </p>

      <button
        type="button"
        onClick={handleOpenTossGate}
        className="mt-5 w-full rounded-md border border-indigo-600 py-4 text-base font-semibold text-indigo-700"
      >
        + 계좌 등록하기
      </button>

      {/* ⑦ '확인' 버튼 클릭 시 '이전 화면'(계열사 주문서)으로 이동(변경내용 적용)
          - 결과를 제휴사에 postMessage로 전달하고 창을 닫습니다. */}
      {sendFailNotice && (
        <p className="mt-auto pt-4 text-center text-xs text-red-500">{sendFailNotice}</p>
      )}
      <button
        type="button"
        onClick={handleConfirm}
        className={`${sendFailNotice ? "mt-2" : "mt-auto"} w-full rounded-md bg-indigo-600 py-4 text-base font-semibold text-white`}
      >
        확인
      </button>

      {/* ⑧ 토스페이먼츠 게이트 화면 */}
      {isTossGateOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tossGateTitle"
          className="fixed inset-0 z-50 bg-zinc-100"
        >
          <div className="mx-auto flex h-full w-full max-w-[500px] flex-col bg-white px-5 pb-8 pt-24">
            <p
              id="tossGateTitle"
              className="text-center text-xl font-medium leading-9 text-zinc-900"
            >
              계좌 자동충전을 위한 계좌 등록을 위해
              <br />
              토스페이먼츠로 잠시 이동합니다.
            </p>

            <div className="flex flex-1 items-center justify-center">
              <TossPaymentsLogoPlaceholder />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleCloseTossGate}
                className="flex-1 rounded-md bg-zinc-500 py-4 text-base font-semibold text-white"
              >
                취소
              </button>
              {/* ⑩ '확인' 버튼 클릭 시 '토스 결제 화면'으로 이동 (/etc/toss-gate, 같은 창에서 location.href 이동) */}
              <button
                type="button"
                onClick={handleMoveToTossGate}
                className="flex-1 rounded-md bg-indigo-600 py-4 text-base font-semibold text-white"
              >
                확인
              </button>
            </div>
          </div>
        </div>
      )}
    </HpointWebviewFrame>
  );
}
