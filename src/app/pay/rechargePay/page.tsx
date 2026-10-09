"use client";
// [클라이언트 컴포넌트] 충전 화면 (화면만 있는 샘플).
//
// 연동 가이드(docs/hpoint-charge-integration-guide.md)의 case2 "충전결제"에서
// 계열사 주문서의 [충전하기]가 /pay/rechargePay?ptcdId=...&ptcoChId=...&clientEnv=...&ptcoOrigin=... 로
// 호출하면 뜨는 화면입니다. 아래 주석의 ④~⑭ 번호는 가이드 화면 설계에 붙은 번호와 같습니다.
//
// 지금은 금액 입력(키패드, 빠른 금액 추가, 지우기), 충전 가능 금액 초과 안내,
// [충전하기] → 유의사항 팝업 열기/닫기만 동작합니다.
// 나머지(충전 한도/잔액/계좌 조회, 팝업 [확인] 이후의 인증 단계, URL 파라미터 처리)는 아직 없습니다.
// 그래서 ptcdId / ptcoChId / clientEnv / ptcoOrigin 파라미터도 지금은 읽지 않습니다.

import { useState } from "react";
import BankLogo from "@/components/bank-logo";
import HpointWebviewFrame from "@/components/hpoint-webview-frame";

// TODO(API): 가이드 화면 설계의 예시 값입니다. 실제로는 회원의 충전 한도/잔액 조회 API 값입니다.
const CHARGEABLE_AMOUNT = 1998000; // ⑤ 충전 가능 금액
const CURRENT_BALANCE = 2000; // ⑤ 현재 잔액

// 입력 상한. 충전 가능 금액을 넘으면 ⑨ 안내 문구로 막지만, 숫자가 화면 밖으로 넘치지 않도록 자릿수는 제한합니다.
const MAX_INPUT_AMOUNT = 99999999;

// ⑩ 빠른 금액 추가 버튼 (누른 만큼 현재 금액에 더함).
// 설계도 사진에서 읽은 값이라 정확한 금액 구성은 확인이 필요합니다.
const QUICK_ADD_AMOUNTS = [10000, 50000, 100000, 1000000];

// ⑪ 연동계좌(1순위 계좌) 샘플. TODO(API): 실제로는 충전계좌 조회 API 값입니다.
const SAMPLE_LINKED_ACCOUNT = {
  bankName: "우리은행",
  maskedAccountNumber: "****7392",
  priority: 1,
};

// ⑫ 숫자 키패드 (3열 x 4행)
const KEYPAD_KEYS = [
  "1", "2", "3",
  "4", "5", "6",
  "7", "8", "9",
  "00", "0", "backspace",
] as const;

type KeypadKey = (typeof KEYPAD_KEYS)[number];

function formatNumber(value: number): string {
  return value.toLocaleString("ko-KR");
}

// 10000 → "+1만", 1000000 → "+100만"
function formatQuickAddLabel(addAmount: number): string {
  return `+${addAmount / 10000}만`;
}

export default function RechargePayPage() {
  // [클라이언트 state] ⑦ 입력한 충전 금액 (원 단위 정수, 콤마 없는 순수 숫자)
  const [chargeAmount, setChargeAmount] = useState(0);

  // [클라이언트 state] ⑭ "포인트 충전 전, 확인해주세요" 팝업을 보여줄지 여부
  const [isNoticeOpen, setIsNoticeOpen] = useState(false);

  // [클라이언트 파생값] ⑨ 충전 가능 금액을 넘었는지 / ⑬ [충전하기]를 누를 수 있는지
  const isOverLimit = chargeAmount > CHARGEABLE_AMOUNT;
  const canCharge = chargeAmount > 0 && !isOverLimit;

  // [클라이언트 함수] ⑫ 키패드 버튼 클릭
  function handleKeypadPress(key: KeypadKey) {
    if (key === "backspace") {
      setChargeAmount(Math.floor(chargeAmount / 10));
      return;
    }

    // 현재 금액 뒤에 숫자를 이어 붙입니다. (0 상태에서 "5"는 "05"→5, "00"은 "000"→0)
    const nextAmount = Number(`${chargeAmount}${key}`);

    if (nextAmount > MAX_INPUT_AMOUNT) {
      return;
    }

    setChargeAmount(nextAmount);
  }

  // [클라이언트 함수] ⑩ 빠른 금액 추가 버튼 클릭
  function handleQuickAdd(addAmount: number) {
    setChargeAmount(Math.min(chargeAmount + addAmount, MAX_INPUT_AMOUNT));
  }

  // [클라이언트 함수] ⑧ 금액 지우기 버튼 클릭
  function handleClearAmount() {
    setChargeAmount(0);
  }

  // [클라이언트 함수] ⑬ [충전하기] 클릭 → ⑭ 유의사항 팝업 노출
  // 팝업을 언제 띄우는지(충전하기 클릭 시인지, 화면 진입 시인지)는 설계도만으로 확실하지 않아서
  // 우선 [충전하기]를 눌렀을 때 뜨도록 만들었습니다.
  function handleCharge() {
    setIsNoticeOpen(true);
  }

  // [클라이언트 함수] ⑭ 팝업 닫기(X / 확인)
  function handleCloseNotice() {
    setIsNoticeOpen(false);
  }

  return (
    <HpointWebviewFrame>
      {/* ⑤ 충전 가능 금액 / 현재 잔액 */}
      <div className="-mx-5 bg-zinc-100 px-5 py-3 text-center text-sm leading-6 text-zinc-700">
        <p>
          충전 가능 : <strong>{formatNumber(CHARGEABLE_AMOUNT)}P</strong>
        </p>
        <p>
          현재 잔액 : <strong>{formatNumber(CURRENT_BALANCE)}P</strong>
        </p>
      </div>

      {/* ⑥ 추가혜택 안내 배너 (두 번째 줄 문구는 사진에서 판독하지 못해 샘플 문구입니다) */}
      <div className="mt-3 rounded-2xl bg-indigo-600 px-4 py-3 text-xs leading-5 text-white">
        <p className="font-bold">h.point 5만원 이상 충전 시 5% 추가혜택 (6/14~6/20)</p>
        <p className="mt-0.5 opacity-90">
          계좌 충전으로 5만원 이상 충전 시, 충전 금액의 5%를 추가 적립해 드려요.
        </p>
      </div>

      {/* ④ 제목 */}
      <h1 className="mt-6 text-center text-xl font-bold text-zinc-900">
        얼마를 충전할까요?
      </h1>

      {/* ⑦ 입력한 금액 / ⑧ 지우기 */}
      <div className="mt-4 flex items-center justify-between border-b border-zinc-200 pb-2">
        <p
          className={`text-3xl font-bold ${
            chargeAmount > 0 ? "text-zinc-900" : "text-zinc-300"
          }`}
        >
          {formatNumber(chargeAmount)}원
        </p>
        <button
          type="button"
          onClick={handleClearAmount}
          aria-label="금액 지우기"
          className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-300 text-sm leading-none text-white"
        >
          ×
        </button>
      </div>

      {/* ⑨ 안내/오류 문구 자리 (충전 가능 금액 초과 시) */}
      <p className="mt-2 min-h-4 text-xs text-red-500">
        {isOverLimit
          ? `충전 가능 금액(${formatNumber(CHARGEABLE_AMOUNT)}P)을 초과했어요.`
          : ""}
      </p>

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

      {/* ⑪ 연동계좌 */}
      <div className="mt-5">
        <p className="text-sm font-semibold text-zinc-900">연동계좌</p>
        <div className="mt-2 flex items-center gap-3 rounded-lg border border-zinc-200 px-3 py-3">
          <BankLogo bankName={SAMPLE_LINKED_ACCOUNT.bankName} isActive />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-zinc-900">
              {SAMPLE_LINKED_ACCOUNT.bankName}
            </p>
            <p className="mt-0.5 text-sm text-zinc-500">
              {SAMPLE_LINKED_ACCOUNT.maskedAccountNumber}
            </p>
          </div>
          <p className="shrink-0 text-sm font-semibold text-zinc-900">
            {SAMPLE_LINKED_ACCOUNT.priority}순위
          </p>
        </div>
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

      {/* ⑬ 충전하기 */}
      <button
        type="button"
        onClick={handleCharge}
        disabled={!canCharge}
        className="mt-auto w-full rounded-md bg-indigo-600 py-4 text-base font-semibold text-white disabled:bg-zinc-300"
      >
        충전하기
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

            {/* 설계도의 유의사항 문구는 사진으로 판독하지 못해, 구조(소제목 + 문구)만 만들어 두었습니다.
                실제 안내 문구로 교체해 주세요. */}
            {[1, 2, 3].map((sectionNumber) => (
              <section key={sectionNumber} className="mt-5">
                <h3 className="text-sm font-semibold text-zinc-900">
                  안내 항목 {sectionNumber}
                </h3>
                <p className="mt-1 text-xs leading-5 text-zinc-500">
                  실제 안내 문구로 교체해 주세요.
                </p>
              </section>
            ))}

            {/* 설계도에는 닫기(X)만 보여서, 팝업을 닫는 용도로 [확인]을 추가했습니다.
                이후 인증 단계로 이어지는 동작은 아직 없습니다. */}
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
    </HpointWebviewFrame>
  );
}
