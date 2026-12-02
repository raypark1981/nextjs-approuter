"use client";
// [클라이언트 컴포넌트] 충전 화면 (화면만 있는 샘플).
//
// 연동 가이드(docs/hpoint-charge-integration-guide.md)의 case2 "충전결제"에서
// 계열사 주문서의 [충전하기]가 /pay/rechargePay?ptcdId=...&ptcoChId=...&clientEnv=...&ptcoOrigin=... 로
// 호출하면 뜨는 화면입니다. 아래 주석의 ④~⑭ 번호는 가이드 화면 설계에 붙은 번호와 같습니다.
//
// 지금은 금액 입력(키패드, 빠른 금액 추가, 지우기), 충전 가능 금액 초과 안내,
// ④ [?] → 유의사항 팝업 열기/닫기, ⑬ [충전하기] → 서버에 인증 요청(앱 푸시 발송) 후
// 인증 화면(/pay/rechargeAuth)으로 이동이 동작합니다. (설계도 13번: 충전하기 클릭 시 서버에서 APP PUSH 발송 + 16번 화면 이동)
// 충전 가능 금액/현재 잔액/캠페인 배너/연동계좌/유의사항은 화면이 열릴 때 서버(chargeInit.nhd, 지금은 더미)에서
// 한 번 받아옵니다. ptcdId / ptcoChId / clientEnv / ptcoOrigin 파라미터는
// 읽지 않고, 인증 화면으로 이동할 때 그대로 이어 붙이기만 합니다.
// 받아온 값에서 자동충전이 설정돼 있지 않으면(autoChrgYn=N) 안내 팝업을 띄우고, [확인]을 누르면
// 팝업/새 탭으로 열린 경우에는 창을 닫고, 그냥 페이지 이동으로 들어온 경우에는 대표 호스트로 이동합니다.

import { useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import BankLogo from "@/components/bank-logo";
import HpointWebviewFrame from "@/components/hpoint-webview-frame";
import { AUTH_EXPIRED_PARAM, AUTH_ID_PARAM, PUSH_YN_PARAM } from "@/lib/charge-auth-api";
import { useChargeInit, useRequestChargeAuth } from "@/features/pay/rechargePay/hook/useRechargePay";
import type { ChargeInit } from "@/features/pay/rechargePay/types";
import { closePopupOrGoToMainHost } from "@/lib/leave-screen";
import { NO_RECEIVER_NOTICE, buildResultPayload, sendResultAndClose } from "@/lib/partner-message";
import { pickFlowParams } from "@/lib/register-account-flow";

// 입력 상한. 충전 가능 금액을 넘으면 ⑨ 안내 문구로 막지만, 숫자가 화면 밖으로 넘치지 않도록 자릿수는 제한합니다.
// 서버에서 받지 않고 프론트에 고정합니다.
const MAX_INPUT_AMOUNT = 99999999;

// 충전 단위이자 최소 충전 금액(원). [충전하기]를 눌렀을 때 이 단위가 아니면 ⑨ 자리에 안내합니다.
// 서버(자바)도 같은 기준으로 막으니, 값을 바꿀 때는 서버와 같이 맞춥니다.
const CHARGE_UNIT = 1000;

// ⑩ 빠른 금액 추가 버튼 (누른 만큼 현재 금액에 더함). 서버에서 받지 않고 프론트에 고정합니다.
// 설계도 사진에서 읽은 값이라 정확한 금액 구성은 확인이 필요합니다.
const QUICK_ADD_AMOUNTS = [10000, 30000, 50000, 100000];

// ⑫ 숫자 키패드 (3열 x 4행)
const KEYPAD_KEYS = [
  "1", "2", "3",
  "4", "5", "6",
  "7", "8", "9",
  "00", "0", "backspace",
] as const;

type KeypadKey = (typeof KEYPAD_KEYS)[number];

// ▶ 옮기는 순서 1. formatNumber (의존하는 것이 없는 순수 함수)
function formatNumber(value: number): string {
  return value.toLocaleString("ko-KR");
}

// ▶ 옮기는 순서 2. formatQuickAddLabel (순수 함수)
// 10000 → "+1만", 100000 → "+10만"
function formatQuickAddLabel(addAmount: number): string {
  return `+${addAmount / 10000}만`;
}

// 인증 화면(QR / 앱 푸시 인증)의 경로. 같은 앱 안의 화면이라 router.push 로 이동합니다.
const RECHARGE_AUTH_PATH = "/pay/rechargeAuth";

interface RechargePayContentProps {
  chargeInit: ChargeInit;
}

// ▶ 옮기는 순서 (함수 기준. 파일 안의 위치는 아래 번호 순서와 다를 수 있습니다)
//   0. 먼저 상수(MAX_INPUT_AMOUNT, QUICK_ADD_AMOUNTS, KEYPAD_KEYS)와 useState(chargeAmount, isNoticeOpen, isRequestingAuth, authRequestError)를 만든다
//   1. formatNumber   2. formatQuickAddLabel   3. handleKeypadPress   4. handleQuickAdd   5. handleClearAmount
//   6. handleOpenNotice   7. handleCloseNotice   8. handleCharge (API 훅이 필요해서 맨 마지막)
//   9. RechargePayPage(맨 아래 부모): useChargeInit → 로딩/에러 분기 → RechargePayContent 그리기
function RechargePayContent({ chargeInit }: RechargePayContentProps) {
  const router = useRouter();
  const requestChargeAuthMutation = useRequestChargeAuth();

  // 서버가 내려준 초기 설정값을 이 화면에서 쓰는 이름으로 풀어 둡니다.
  const chargeableAmount = chargeInit.chrgAvalPnt; // ⑤ 충전 가능 금액
  const currentBalance = chargeInit.avalPnt; // ⑤ 현재 잔액
  const linkedAccount = chargeInit.linkedAcnt; // ⑪ 연동계좌(1순위 계좌). 없으면 null
  const campaignList = chargeInit.campaignList ?? []; // ⑥ 캠페인 배너 (여러 건이면 반복 노출)
  const noticeList = chargeInit.noticeList ?? []; // ⑭ 유의사항
  const isAutoChargeOff = chargeInit.autoChrgYn === "N"; // 자동충전 미설정이면 안내 팝업으로 화면을 막습니다

  // [클라이언트 state] ⑦ 입력한 충전 금액 (원 단위 정수, 콤마 없는 순수 숫자)
  const [chargeAmount, setChargeAmount] = useState(0);

  // [클라이언트 state] ⑭ "포인트 충전 전, 확인해주세요" 팝업을 보여줄지 여부
  const [isNoticeOpen, setIsNoticeOpen] = useState(false);

  // [클라이언트 state] ⑬ 앱 푸시 요청을 보내는 중인지(중복 클릭 방지) / 요청이 실패했을 때 보여줄 안내 문구
  const [isRequestingAuth, setIsRequestingAuth] = useState(false);
  // 인증 화면에서 [인증 다시 보내기]를 눌렀는데 서버에서 이전 인증 요청이 이미 지워져서 돌아온 경우(authExpired=1)에는 처음부터 다시 하라는 안내를 먼저 보여줍니다.
  // (이 컴포넌트는 충전 화면 정보를 받은 뒤 브라우저에서만 그려져서, 렌더링 중에 window 를 읽어도 서버/브라우저 화면이 달라지지 않습니다)
  const [authRequestError, setAuthRequestError] = useState(() =>
    new URLSearchParams(window.location.search).get(AUTH_EXPIRED_PARAM) === "1"
      ? "인증 시간이 지났어요. 금액을 입력하고 처음부터 다시 진행해주세요."
      : "",
  );

  // [클라이언트 state] ⑨ [충전하기]를 눌렀는데 1,000원 단위가 아니라서 막혔는지. 금액을 바꾸면 changeChargeAmount 가 false 로 되돌립니다.
  const [isInputError, setIsInputError] = useState(false);

  // [클라이언트 파생값] ⑨ 충전 가능 금액을 넘었는지 / ⑬ [충전하기]를 누를 수 있는지
  const isOverLimit = chargeAmount > chargeableAmount;
  const canCharge = chargeAmount > 0 && !isOverLimit && linkedAccount != null;

  // [클라이언트 파생값] ⑨ 자리에 보여줄 안내 문구. 한도 초과가 우선이고, 둘 다 아니면 빈 문자열(= 자리 자체를 그리지 않음)입니다.
  let amountGuideMessage = "";
  if (isOverLimit) {
    amountGuideMessage = `충전 가능 금액(${formatNumber(chargeableAmount)}P)을 초과했어요.`;
  } else if (isInputError) {
    amountGuideMessage = `충전 금액은 ${formatNumber(CHARGE_UNIT)}원 단위로 입력해주세요.`;
  }

  // [클라이언트 함수] 충전 금액을 바꾸는 모든 곳(입력/키패드/빠른추가/지우기)이 이 함수를 거칩니다. 금액이 바뀌면 입력 오류 안내는 지웁니다.
  function changeChargeAmount(nextAmount: number) {
    setChargeAmount(nextAmount);
    setIsInputError(false);
  }

  // ▶ 옮기는 순서 3. handleKeypadPress
  // [클라이언트 함수] ⑫ 키패드 버튼 클릭
  function handleKeypadPress(key: KeypadKey) {
    if (key === "backspace") {
      changeChargeAmount(Math.floor(chargeAmount / 10));
      return;
    }

    // 현재 금액 뒤에 숫자를 이어 붙입니다. (0 상태에서 "5"는 "05"→5, "00"은 "000"→0)
    const nextAmount = Number(`${chargeAmount}${key}`);

    if (nextAmount > MAX_INPUT_AMOUNT) {
      return;
    }

    changeChargeAmount(nextAmount);
  }

  // ▶ 옮기는 순서 4. handleQuickAdd
  // [클라이언트 함수] ⑩ 빠른 금액 추가 버튼 클릭
  function handleQuickAdd(addAmount: number) {
    changeChargeAmount(Math.min(chargeAmount + addAmount, MAX_INPUT_AMOUNT));
  }

  // [클라이언트 함수] ⑦ 금액 입력칸에 직접 입력 (키패드와 같은 chargeAmount 를 바꿉니다)
  // 숫자가 아닌 글자(콤마 포함)는 버리고, 비우면 0, 입력 가능한 최대 금액을 넘는 입력은 무시합니다.
  function handleAmountInputChange(event: ChangeEvent<HTMLInputElement>) {
    const onlyDigits = event.target.value.replace(/\D/g, "");
    const nextAmount = onlyDigits === "" ? 0 : Number(onlyDigits);

    if (nextAmount > MAX_INPUT_AMOUNT) {
      return;
    }

    changeChargeAmount(nextAmount);
  }

  // ▶ 옮기는 순서 5. handleClearAmount
  // [클라이언트 함수] ⑧ 금액 지우기 버튼 클릭
  function handleClearAmount() {
    changeChargeAmount(0);
  }

  // ▶ 옮기는 순서 6. handleOpenNotice
  // [클라이언트 함수] ④ [?] 클릭 → ⑭ 유의사항 팝업 노출 (설계도 4번: '?' 버튼 클릭 시 관련 주의사항 팝업 노출)
  function handleOpenNotice() {
    setIsNoticeOpen(true);
  }

  // ▶ 옮기는 순서 8. handleCharge (useRequestChargeAuth 훅, rechargePayApi.requestChargeAuth, pickFlowParams가 먼저 있어야 함)
  // [클라이언트 함수] ⑬ [충전하기] 클릭 → 서버에 인증 요청(앱 푸시 발송) → 인증 화면으로 이동
  // 푸시를 먼저 보내고 화면을 옮기는 순서입니다. (이동한 화면이 곧바로 인증 상태를 폴링하므로 요청번호가 필요)
  async function handleCharge() {
    if (linkedAccount == null) {
      return;
    }

    // 1,000원 미만이거나 1,000원 단위가 아니면 인증을 요청하지 않고 ⑨ 자리에 안내합니다.
    if (chargeAmount < CHARGE_UNIT || chargeAmount % CHARGE_UNIT !== 0) {
      setIsInputError(true);
      return;
    }

    setIsRequestingAuth(true);
    setAuthRequestError("");

    try {
      const authResult = await requestChargeAuthMutation.mutateAsync({
        chargeAmount: chargeAmount,
        acntSeq: linkedAccount.acntSeq,
      });

      // 제휴사가 붙여 준 값(ptcoOrigin 등)은 그대로 이어 붙이고, 인증 화면이 필요로 하는 값을 더합니다.
      // 충전 금액/연동계좌 순번은 URL에 싣지 않습니다. 방금 요청으로 서버(Redis)에 저장됐고, 이후 [인증 다시 보내기]/결제는 authId 로만 처리합니다.
      const authScreenParams = pickFlowParams(new URLSearchParams(window.location.search));
      authScreenParams.set(AUTH_ID_PARAM, authResult.authId);
      authScreenParams.set(PUSH_YN_PARAM, authResult.pushYn);

      router.push(`${RECHARGE_AUTH_PATH}?${authScreenParams.toString()}`);
    } catch (error) {
      console.error("[클라이언트] 충전 인증 요청 실패", error);
      setAuthRequestError(
        error instanceof Error ? error.message : "인증 요청 중 오류가 발생했어요. 잠시 후 다시 시도해주세요.",
      );
      setIsRequestingAuth(false);
    }
  }

  // ▶ 옮기는 순서 7. handleCloseNotice (6번과 한 쌍)
  // [클라이언트 함수] 우측 상단 X → 충전하지 않고 닫기. 제휴사에는 CANCEL 을 알립니다.
  function handleClose() {
    // payload 모양(event/status/resultCode)은 연동 가이드 형식입니다. 임시 확인 TODO X(닫기)를 누르면 CANCEL 을 보낸다는 동작은 임의로 정했습니다.
    const sendChannel = sendResultAndClose(buildResultPayload("rechargePay", "CANCEL"));

    if (sendChannel === "NONE") {
      setAuthRequestError(NO_RECEIVER_NOTICE);
    }
  }

  // [클라이언트 함수] ⑭ 팝업 닫기(X / 확인)
  function handleCloseNotice() {
    setIsNoticeOpen(false);
  }

  return (
    <HpointWebviewFrame onClose={handleClose}>
      {/* ⑤ 충전 가능 금액 / 현재 잔액 */}
      <div className="-mx-5 bg-zinc-100 px-5 py-3 text-center text-sm leading-6 text-zinc-700">
        <p>
          충전 가능 : <strong>{formatNumber(chargeableAmount)}P</strong>
        </p>
        <p>
          현재 잔액 : <strong>{formatNumber(currentBalance)}P</strong>
        </p>
      </div>

      {/* ⑥ 캠페인 배너. 진행 중인 캠페인 건수만큼 반복해서 보여주고, 한 건도 없으면 영역 자체를 숨깁니다. */}
      {campaignList.length > 0 && (
        <ul className="mt-3 space-y-2">
          {campaignList.map((campaign) => (
            <li
              key={campaign.campId}
              className="rounded-2xl bg-indigo-600 px-4 py-3 text-xs font-bold leading-5 text-white"
            >
              {campaign.campCntn} {campaign.campDate}
            </li>
          ))}
        </ul>
      )}

      {/* ④ 제목 */}
      <div className="mt-6 flex items-center justify-center gap-1.5">
        <h1 className="text-xl font-bold text-zinc-900">얼마를 충전할까요?</h1>
        {/* ④ [?] 버튼: 충전 관련 주의사항 팝업 */}
        <button
          type="button"
          onClick={handleOpenNotice}
          aria-label="충전 유의사항 보기"
          className="flex h-5 w-5 items-center justify-center rounded-full border border-zinc-400 text-xs leading-none text-zinc-500"
        >
          ?
        </button>
      </div>

      {/* ⑦ 입력한 금액 / ⑧ 지우기 */}
      <div className="mt-4 flex items-center justify-between border-b border-zinc-200 pb-2">
        {/* 키패드와 직접 입력을 같이 씁니다. 입력칸 너비는 글자 수(ch)에 맞춰 "원"이 숫자 바로 옆에 붙게 합니다. */}
        <div
          className={`flex min-w-0 items-baseline text-3xl font-bold ${
            chargeAmount > 0 ? "text-zinc-900" : "text-zinc-300"
          }`}
        >
          <input
            type="text"
            inputMode="numeric"
            value={chargeAmount > 0 ? formatNumber(chargeAmount) : ""}
            placeholder="0"
            onChange={handleAmountInputChange}
            aria-label="충전 금액"
            style={{ width: `${Math.max(formatNumber(chargeAmount).length, 1)}ch` }}
            className="min-w-0 bg-transparent placeholder:text-zinc-300 focus:outline-none"
          />
          <span>원</span>
        </div>
        <button
          type="button"
          onClick={handleClearAmount}
          aria-label="금액 지우기"
          className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-300 text-sm leading-none text-white"
        >
          ×
        </button>
      </div>

      {/* ⑨ 안내/오류 문구 자리 (충전 가능 금액 초과 시 / [충전하기]를 눌렀을 때 1,000원 단위가 아닐 때) */}
      {amountGuideMessage !== "" && (
        <p className="mt-2 text-xs text-red-500">{amountGuideMessage}</p>
      )}

      {/* ⑩ 빠른 금액 추가 */}
      <div className="mt-2 grid grid-cols-4 gap-2">
        {QUICK_ADD_AMOUNTS.map((addAmount) => (
          <button
            key={addAmount}
            type="button"
            onClick={() => handleQuickAdd(addAmount)}
            className="rounded-full border border-zinc-300 py-2 text-sm text-zinc-700"
          >
            {formatQuickAddLabel(addAmount)}
          </button>
        ))}
      </div>

      {/* ⑪ 연동계좌. 등록된 계좌가 없으면 안내만 보여주고 [충전하기]는 막습니다. */}
      <div className="mt-5">
        <p className="text-sm font-semibold text-zinc-900">연동계좌</p>
        {linkedAccount ? (
          <div className="mt-2 flex items-center gap-3 rounded-lg border border-zinc-200 px-3 py-3">
            <BankLogo bankName={linkedAccount.bankName} isActive />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-zinc-900">{linkedAccount.bankName}</p>
              <p className="mt-0.5 text-sm text-zinc-500">{linkedAccount.maskedAcntNo}</p>
            </div>
            <p className="shrink-0 text-sm font-semibold text-zinc-900">{linkedAccount.priority}순위</p>
          </div>
        ) : (
          <p className="mt-2 rounded-lg border border-dashed border-zinc-300 px-3 py-4 text-center text-sm text-zinc-500">
            연동된 충전계좌가 없어요. 계좌를 먼저 등록해주세요.
          </p>
        )}
      </div>

      {/* ⑫ 숫자 키패드 */}
      <div className="mt-4 grid grid-cols-3">
        {KEYPAD_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => handleKeypadPress(key)}
            aria-label={key === "backspace" ? "한 글자 지우기" : key}
            className="py-3 text-xl font-medium text-zinc-800 active:bg-zinc-100"
          >
            {key === "backspace" ? "⌫" : key}
          </button>
        ))}
      </div>

      {/* ⑬ 충전하기 (누르면 앱 푸시 가상 발송 → 인증 화면으로 이동) */}
      {authRequestError && (
        <p className="mt-auto pt-4 text-center text-xs text-red-500">{authRequestError}</p>
      )}
      <button
        type="button"
        onClick={handleCharge}
        disabled={!canCharge || isRequestingAuth}
        className={`${authRequestError ? "mt-2" : "mt-auto"} w-full rounded-md bg-indigo-600 py-4 text-base font-semibold text-white disabled:bg-zinc-300`}
      >
        {isRequestingAuth ? "인증 요청 중..." : "충전하기"}
      </button>

      {/* ⑭ 포인트 충전 유의사항 팝업 */}
      {isNoticeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="chargeNoticeTitle"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-5"
        >
          <div className="max-h-[85dvh] w-full max-w-[460px] overflow-y-auto rounded-xl bg-white p-6">
            <div className="flex items-start justify-between">
              <h2
                id="chargeNoticeTitle"
                className="text-lg font-bold leading-7 text-zinc-900"
              >
                포인트 충전 전,
                <br />
                확인해주세요
              </h2>
              <button
                type="button"
                onClick={handleCloseNotice}
                aria-label="닫기"
                className="text-2xl leading-none text-zinc-500"
              >
                ×
              </button>
            </div>

            {/* 소제목 + 문구 목록은 서버(chargeInit)가 내려줍니다. */}
            {noticeList.map((notice) => (
              <section key={notice.title} className="mt-5">
                <h3 className="text-sm font-semibold text-zinc-900">{notice.title}</h3>
                <p className="mt-1 text-xs leading-5 text-zinc-500">{notice.content}</p>
              </section>
            ))}

            {/* 설계도에는 닫기(X)만 보여서, 팝업을 닫는 용도로 [확인]을 추가했습니다. */}
            <button
              type="button"
              onClick={handleCloseNotice}
              className="mt-6 w-full rounded-md bg-indigo-600 py-3 text-base font-semibold text-white"
            >
              확인
            </button>
          </div>
        </div>
      )}

      {/* 자동충전 미설정 안내 팝업. 뒤의 화면을 쓸 수 없게 닫기(X) 없이 [확인]만 두고, [확인]은 화면을 벗어납니다. */}
      {/* 임시 확인 TODO 팝업 제목/문구는 임의로 정했습니다. 기획 문구가 있으면 바꿉니다. */}
      {isAutoChargeOff && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="autoChargeOffTitle"
          aria-describedby="autoChargeOffMessage"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-5"
        >
          <div className="w-full max-w-[460px] rounded-xl bg-white p-6 text-center">
            <h2 id="autoChargeOffTitle" className="text-lg font-bold leading-7 text-zinc-900">
              자동충전이 설정되어 있지 않아요
            </h2>
            <p id="autoChargeOffMessage" className="mt-2 text-sm leading-6 text-zinc-500">
              자동충전을 설정한 뒤 이용해주세요.
            </p>
            <button
              type="button"
              onClick={closePopupOrGoToMainHost}
              autoFocus
              className="mt-6 w-full rounded-md bg-indigo-600 py-3 text-base font-semibold text-white"
            >
              확인
            </button>
          </div>
        </div>
      )}
    </HpointWebviewFrame>
  );
}

// ▶ 옮기는 순서 9. RechargePayPage (위 함수들이 다 끝난 뒤 마지막에. useChargeInit 훅이 필요)
// [클라이언트 컴포넌트] 화면이 열릴 때 초기 설정값을 받아오고(useChargeInit), 받아오면 본 화면(RechargePayContent)을 그립니다.
export default function RechargePayPage() {
  const chargeInitQuery = useChargeInit();

  if (chargeInitQuery.data === undefined) {
    const loadErrorMessage = chargeInitQuery.error ? chargeInitQuery.error.message : "";

    return (
      <HpointWebviewFrame>
        <div className="mt-24 text-center text-sm text-zinc-500">
          {loadErrorMessage ? (
            <>
              <p className="text-red-500">{loadErrorMessage}</p>
              <button
                type="button"
                onClick={() => chargeInitQuery.refetch()}
                className="mt-4 rounded-md bg-indigo-600 px-6 py-3 text-sm font-semibold text-white"
              >
                다시 시도
              </button>
            </>
          ) : (
            <p>불러오는 중...</p>
          )}
        </div>
      </HpointWebviewFrame>
    );
  }

  return <RechargePayContent chargeInit={chargeInitQuery.data} />;
}
