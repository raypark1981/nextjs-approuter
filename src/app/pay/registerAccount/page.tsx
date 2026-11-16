"use client";
// [클라이언트 컴포넌트] "충전 계좌 관리" + "계좌 등록하기" 화면 (화면만 있는 샘플).
//
// 연동 가이드(docs/hpoint-charge-integration-guide.md)의 case1 "계좌등록"에서
// 계열사 주문서가 /pay/registerAccount?ptcdId=...&ptcoChId=...&clientEnv=... 로 호출하면 뜨는 화면입니다.
// 아래 주석의 ①~⑩ 번호는 가이드의 화면 설계(번호별 동작 표)에 붙은 번호와 같습니다.
//
// 지금은 화면 구성, "계좌 등록하기 → 토스 게이트 화면 → 취소/확인" 전환,
// ⑥ [+계좌 등록하기]로 토스 게이트 화면이 뜨면 Toss SDK를 불러오고(<Script>), SDK가 준비되는 즉시 별도 화면(/etc/toss-gate)을 거치지 않고
// 바로 Toss 빌링 인증창을 엽니다. 게이트의 [확인]은 인증창을 취소/실패한 뒤 다시 시도하는 버튼으로 남아 있습니다.
// (둘 다 [+계좌 등록하기] 클릭에서 이어진 호출이라 브라우저가 막지 않는지는 src/lib/toss-billing-auth.ts 설명 참고)
// 토스 인증이 끝나면 이 화면으로 돌아오고
// (?registerResult=SUCCESS|FAIL → 안내 문구 + 방금 등록한 계좌 한 줄), 그리고 ⑦ [확인]이
// 결과를 제휴사에 postMessage로 전달하고 창을 닫는 동작이 있습니다. (docs/postmessage-guide.md 참고)
// 나머지(계좌 목록 조회 API)는 아직 없어서, 돌아왔을 때 보이는 새 계좌는 샘플 한 줄입니다.
// ptcoOrigin 파라미터는 [확인]을 누를 때 읽고, ptcdId / ptcoChId / clientEnv 는 지금은 읽지 않고
// 토스 인증이 끝나고 돌아올 주소에 그대로 이어 붙이기만 합니다.

import { Suspense, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Script from "next/script";
import BankLogo from "@/components/bank-logo";
import HpointWebviewFrame from "@/components/hpoint-webview-frame";
import { NO_RECEIVER_NOTICE, sendResultAndClose } from "@/lib/partner-message";
import { REGISTER_RESULT_PARAM } from "@/lib/register-account-flow";
import { isTossSdkLoaded, startTossBillingAuth, TOSS_SDK_URL } from "@/lib/toss-billing-auth";

interface ChargeAccount {
  accountSeq: number;
  bankName: string;
  // ④-1 은행 로고. 서버(충전계좌 목록)가 imgPath(이미지 경로)/imgNm(파일명)로 내려줍니다. 없으면 색깔 동그라미로 대신합니다.
  imgPath?: string | null;
  imgNm?: string | null;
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
      <BankLogo bankName={account.bankName} isActive={isActive} imgPath={account.imgPath} imgNm={account.imgNm} />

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

interface TossGateViewProps {
  notice: string;
  canRetry: boolean;
  onSdkReady: () => void;
  onSdkError: () => void;
  onCancel: () => void;
  onRetry: () => void;
}

// ⑧ 토스페이먼츠 게이트 화면. 뜨자마자 Toss 인증창이 열리고(부모가 처리), 이 화면의 [확인]은 취소/실패 뒤 다시 여는 버튼입니다.
function TossGateView({ notice, canRetry, onSdkReady, onSdkError, onCancel, onRetry }: TossGateViewProps) {
  return (
    <div className="min-h-dvh bg-zinc-100">
      {/* Toss 빌링 인증용 SDK. 이 화면이 뜰 때(⑥ '+계좌 등록하기' 클릭) 불러옵니다. 이미 불러왔으면 다시 받지 않습니다. */}
      <Script src={TOSS_SDK_URL} onReady={onSdkReady} onError={onSdkError} />

      <section className="mx-auto flex min-h-dvh w-full max-w-[500px] flex-col bg-white px-5 pb-8 pt-24">
        <p className="text-center text-xl font-medium leading-9 text-zinc-900">
          계좌 자동충전을 위한 계좌 등록을 위해
          <br />
          토스페이먼츠로 잠시 이동합니다.
        </p>

        <div className="flex flex-1 items-center justify-center">
          <TossPaymentsLogoPlaceholder />
        </div>

        {notice && <p className="mb-3 text-center text-sm text-red-500">{notice}</p>}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-md bg-zinc-500 py-4 text-base font-semibold text-white"
          >
            취소
          </button>
          {/* ⑩ '확인' = Toss 빌링 인증창 다시 열기. SDK 로드 전/여는 중에는 비활성화 */}
          <button
            type="button"
            onClick={onRetry}
            disabled={!canRetry}
            className="flex-1 rounded-md bg-indigo-600 py-4 text-base font-semibold text-white disabled:cursor-not-allowed disabled:bg-zinc-300"
          >
            확인
          </button>
        </div>
      </section>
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
  const searchParams = useSearchParams();
  const registerResult = searchParams.get(REGISTER_RESULT_PARAM);
  const displayedAccounts =
    registerResult === "SUCCESS"
      ? [...sampleChargeAccounts, justRegisteredSampleAccount]
      : sampleChargeAccounts;

  // [클라이언트 state] ⑧ 토스페이먼츠 게이트 화면을 보여줄지 여부.
  // ⑥ "+계좌 등록하기"를 누르면 true, ⑨ "취소"를 누르면 false가 됩니다.
  const [isTossGateOpen, setIsTossGateOpen] = useState(false);

  // [클라이언트 state] Toss SDK(<Script>) 로드가 끝났는지 여부. 끝나기 전엔 게이트의 [확인]을 눌러도 인증창을 못 열어서 비활성화합니다.
  const [isTossSdkReady, setIsTossSdkReady] = useState(false);

  // [클라이언트 state] 게이트 화면에 보여줄 안내 문구 (SDK 로드 실패, 인증창 열기 실패, 사용자 취소 등)
  const [tossGateNotice, setTossGateNotice] = useState("");

  // [클라이언트 state] 인증창을 여는 중인지 여부. 여는 동안 [확인]을 또 누르지 못하게 막습니다.
  const [isOpeningBillingAuth, setIsOpeningBillingAuth] = useState(false);

  // [클라이언트 ref] [+계좌 등록하기]를 눌렀을 때 SDK가 아직 안 와서, SDK가 준비되면 인증창을 바로 열어야 하는 상태인지.
  // ref인 이유: 화면에 보여주는 값이 아니고, <Script onReady> 가 다시 불려도(게이트를 닫았다 다시 열 때) 인증창이 두 번 열리면 안 되기 때문입니다.
  const startAuthWhenSdkReadyRef = useRef(false);

  // [클라이언트 함수] Toss SDK(<Script>) 로드가 끝나면 부릅니다. [+계좌 등록하기]에서 기다리고 있었다면 인증창을 바로 엽니다.
  function handleTossScriptReady() {
    if (!isTossSdkLoaded()) {
      setTossGateNotice("Toss SDK 로드에 실패했습니다. 새로고침 해주세요.");
      return;
    }

    setIsTossSdkReady(true);

    if (startAuthWhenSdkReadyRef.current) {
      startAuthWhenSdkReadyRef.current = false;
      void handleStartBillingAuth();
    }
  }

  function handleTossScriptError() {
    setTossGateNotice("Toss SDK 스크립트를 불러오지 못했습니다. 네트워크 상태를 확인해주세요.");
  }

  // [클라이언트 함수] ⑥ '+계좌 등록하기' 클릭 시 '토스페이먼츠 게이트' 화면 노출 + Toss 인증창 바로 열기
  // SDK가 이미 있으면(두 번째부터) 이 클릭 안에서 바로 열고, 아직 없으면 로드가 끝나는 순간(handleTossScriptReady) 엽니다.
  function handleOpenTossGate() {
    setTossGateNotice("");
    setIsTossGateOpen(true);

    if (isTossSdkLoaded()) {
      void handleStartBillingAuth();
    } else {
      startAuthWhenSdkReadyRef.current = true;
    }
  }

  // [클라이언트 함수] ⑨ '취소' 버튼 클릭 시 창 닫기
  // 가이드의 "창 닫기"가 이 게이트 화면만 닫는 건지 팝업 전체를 닫는 건지 불분명해서,
  // 우선 게이트 화면만 닫고 충전 계좌 관리 화면으로 돌아가도록 만들었습니다.
  function handleCloseTossGate() {
    startAuthWhenSdkReadyRef.current = false;
    setIsTossGateOpen(false);
  }

  // [클라이언트 함수] Toss 빌링 인증창을 엽니다. 게이트가 뜰 때 자동으로, 그리고 ⑩ 게이트의 '확인'(다시 시도) 클릭 때 부릅니다.
  // 인증이 끝나면 Toss 가 착지 화면(/etc/toss-gate/direct-result)으로 보내고,
  // 그 화면이 빌링키를 발급한 뒤 이 화면으로 돌아옵니다. (ptcoOrigin, clientEnv 등 현재 주소의 흐름 값은 startTossBillingAuth 가 이어 붙임)
  async function handleStartBillingAuth() {
    setTossGateNotice("");
    setIsOpeningBillingAuth(true);

    try {
      await startTossBillingAuth(searchParams);
    } catch (error) {
      setTossGateNotice(error instanceof Error ? error.message : "빌링 인증창을 여는 중 오류가 발생했습니다.");
    } finally {
      setIsOpeningBillingAuth(false);
    }
  }

  // [클라이언트 state] 결과를 제휴사에 전달하지 못했을 때 보여줄 안내 문구
  const [sendFailNotice, setSendFailNotice] = useState("");

  // [클라이언트 함수] 우측 상단 X → 변경 없이 닫기. 제휴사에는 CANCEL 을 알립니다.
  function handleClose() {
    // 임시 확인 TODO 이 payload(registerAccount / CANCEL)도 확인되지 않은 임의의 값입니다. X(닫기)를 누르면 CANCEL 을 보낸다는 동작 자체도 임의로 정했습니다.
    const sendChannel = sendResultAndClose({ action: "registerAccount", result: "CANCEL" });

    if (sendChannel === "NONE") {
      setSendFailNotice(NO_RECEIVER_NOTICE);
    }
  }

  // [클라이언트 함수] ⑦ '확인' 버튼 클릭 → 변경내용(1순위 연동계좌)을 제휴사 주문서에 postMessage로 전달하고 창을 닫습니다.
  // (연동 가이드의 sendResultAndClose) 제휴사 주소는 sendResultAndClose 가 URL 의 ptcoOrigin 파라미터에서 직접 읽습니다.
  function handleConfirm() {
    // 토스 계좌 인증이 실패하거나 취소되어 돌아온 상태(?registerResult=FAIL)에서 [확인]을 누르면 실패를 알립니다.
    // 임시 확인 TODO 이 payload(registerAccount / FAIL)도 확인되지 않은 임의의 값이고, 실패 상태에서 [확인]이 FAIL 을 보낸다는 동작도 임의로 정했습니다.
    if (registerResult === "FAIL") {
      const failSendChannel = sendResultAndClose({ action: "registerAccount", result: "FAIL" });

      if (failSendChannel === "NONE") {
        setSendFailNotice(NO_RECEIVER_NOTICE);
      }
      return;
    }

    const priorityOneAccount = sampleChargeAccounts.find((account) => account.priority === 1);

    // 임시 확인 TODO payload 의 action / result / data(linkedAccount: bankName, acntNoLast4) 값은 연동 가이드에서 확인된 값이 아니라 임의로 정한 값입니다.
    // (주문서가 "연동계좌 | 우리은행(7932)"를 보여준다는 화면 구성을 보고 은행명과 끝 4자리를 담았을 뿐입니다) 계열사와 약속된 형식을 확인하면 맞춰야 합니다.
    const sendChannel = sendResultAndClose({
      action: "registerAccount",
      result: "SUCCESS",
      data: {
        linkedAccount: {
          bankName: priorityOneAccount?.bankName,
          // 계좌번호는 이미 마스킹된 "****7392" 형태에서 끝 4자리만 전달합니다.
          acntNoLast4: priorityOneAccount?.maskedAccountNumber.slice(-4),
        },
      },
    });

    if (sendChannel === "NONE") {
      // 직접 접속해서 전달할 곳이 없습니다. 조용히 아무 일도 안 일어나면 헷갈리니 안내합니다.
      setSendFailNotice(NO_RECEIVER_NOTICE);
    }
  }

  // ⑥ "+계좌 등록하기"를 누르면 ⑧ 토스페이먼츠 게이트 화면이 충전계좌 관리 화면 자리에 들어오고, ⑨ "취소"를 누르면 다시 돌아옵니다.
  if (isTossGateOpen) {
    return (
      <   TossGateView
        notice={tossGateNotice}
        canRetry={isTossSdkReady && !isOpeningBillingAuth}
        onSdkReady={handleTossScriptReady}
        onSdkError={handleTossScriptError}
        onCancel={handleCloseTossGate}
        onRetry={handleStartBillingAuth}
      />
    );
  }

  return (
    <HpointWebviewFrame onClose={handleClose}>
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
    </HpointWebviewFrame>
  );
}
