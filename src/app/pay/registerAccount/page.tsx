"use client";
// [클라이언트 컴포넌트] "충전 계좌 관리" + "계좌 등록하기" 화면 (화면만 있는 샘플).
//
// 연동 가이드(docs/hpoint-charge-integration-guide.md)의 case1 "계좌등록"에서
// 계열사 주문서가 /pay/registerAccount?ptcdId=...&ptcoChId=...&clientEnv=... 로 호출하면 뜨는 화면입니다.
// 아래 주석의 ①~⑩ 번호는 가이드의 화면 설계(번호별 동작 표)에 붙은 번호와 같습니다.
//
// 지금은 화면 구성과 "계좌 등록하기 → 토스 게이트 화면 → 취소" 전환만 동작합니다.
// 나머지(계좌 목록 조회, 확인 버튼의 이전 화면 이동, 토스 게이트의 확인 → 토스 결제 화면 이동,
// URL 파라미터 처리)는 아직 없습니다.
// 그래서 ptcdId / ptcoChId / clientEnv / ptcoOrigin 파라미터도 지금은 읽지 않습니다.

import { useState } from "react";
import HpointWebviewFrame from "@/components/hpoint-webview-frame";

interface ChargeAccount {
  accountSeq: number;
  bankName: string;
  // ④-2 은행명, 계좌번호(끝 4자리 제외 * 표시) - 이미 마스킹된 값이 내려온다고 가정합니다.
  maskedAccountNumber: string;
  // ④-3 계좌 관리 순위. 1/2순위가 "사용" 계좌이고, null이면 "미사용" 계좌입니다.
  priority: 1 | 2 | null;
}

// TODO(API): 가이드 화면 설계의 예시 데이터를 그대로 옮긴 샘플입니다. 실제로는 충전계좌 목록
// 조회 API로 받아오는 값입니다.
const sampleChargeAccounts: ChargeAccount[] = [
  { accountSeq: 1, bankName: "우리은행", maskedAccountNumber: "****7392", priority: 1 },
  { accountSeq: 2, bankName: "KB국민은행", maskedAccountNumber: "****3998", priority: 2 },
  { accountSeq: 3, bankName: "신한은행", maskedAccountNumber: "****9077", priority: null },
  { accountSeq: 4, bankName: "신한은행", maskedAccountNumber: "****1090", priority: null },
];

// ④-1 충전계좌 은행 로고 자리. 실제 은행 로고 이미지 대신 은행별 색깔 동그라미 + 글자로 대신합니다.
const BANK_LOGO_STYLES: Record<string, { mark: string; activeClassName: string }> = {
  우리은행: { mark: "우", activeClassName: "bg-sky-600 text-white" },
  KB국민은행: { mark: "KB", activeClassName: "bg-amber-400 text-zinc-900" },
  신한은행: { mark: "신", activeClassName: "bg-blue-700 text-white" },
};

const DEFAULT_BANK_LOGO_STYLE = {
  mark: "?",
  activeClassName: "bg-zinc-500 text-white",
};

function BankLogo({ bankName, isActive }: { bankName: string; isActive: boolean }) {
  const bankLogoStyle = BANK_LOGO_STYLES[bankName] ?? DEFAULT_BANK_LOGO_STYLE;
  // ④-4 미사용 계좌는 은행 로고 컬러를 비활성(회색)으로 보여줍니다.
  const colorClassName = isActive
    ? bankLogoStyle.activeClassName
    : "bg-zinc-200 text-zinc-400";

  return (
    <div
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold ${colorClassName}`}
    >
      {bankLogoStyle.mark}
    </div>
  );
}

function ChargeAccountRow({ account }: { account: ChargeAccount }) {
  const isActive = account.priority !== null;

  return (
    <li className="flex items-center gap-3 border-b border-zinc-200 py-4">
      <BankLogo bankName={account.bankName} isActive={isActive} />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-zinc-900">
          {account.bankName}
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

  return (
    <HpointWebviewFrame>
      {/* ③ 충전 계좌 관리 화면 */}
      <h1 className="mt-2 border-b border-zinc-300 pb-3 text-lg font-bold text-zinc-900">
        충전계좌 관리
      </h1>

      {/* ④ 충전계좌 관리 리스트 영역 */}
      <ul>
        {sampleChargeAccounts.map((account) => (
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
          - 화면만 있는 샘플이라 아직 동작이 없습니다. */}
      <button
        type="button"
        className="mt-auto w-full rounded-md bg-indigo-600 py-4 text-base font-semibold text-white"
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
              {/* ⑩ '확인' 버튼 클릭 시 '토스 결제 화면'으로 이동
                  - 화면만 있는 샘플이라 아직 동작이 없습니다. (이동 대상은 /etc/toss-gate 와 같은 토스 빌링 인증) */}
              <button
                type="button"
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
