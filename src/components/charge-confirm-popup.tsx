"use client";

export type PaymentMethodId =
  | "quickTransfer"
  | "creditCard"
  | "kakaoPay"
  | "naverPay";

export type GiftCardIssuerId = "nice" | "galaxia" | "gifticon";

// "결제 충전하기" 폼에서 만들어지는 충전 신청 데이터.
// 충전하기 버튼을 눌러 유효성 검사를 통과하면 이 형태로 팝업에 전달됩니다.
export interface PaymentChargeRequest {
  kind: "payment";
  amount: number; // 충전 신청 금액 (원/포인트 단위 정수, 콤마 없는 순수 숫자)
  paymentMethod: PaymentMethodId; // 선택된 충전방법 라디오 값
}

// "H.Point 모바일 상품권" 폼에서 만들어지는 충전 신청 데이터.
export interface GiftCardChargeRequest {
  kind: "giftCard";
  issuer: GiftCardIssuerId; // 선택된 발행사 탭
  giftCardNumber: string; // 4칸 입력을 이어붙인 상품권 번호 전체
  authNumber: string | null; // 발행사에 인증번호 입력칸이 없으면 null
}

// 결제 팝업이 받게 될 데이터의 전체 모양.
// 추후 잔돈적립/현대백화점상품권 등 다른 충전 방식이 늘어나면 이 union에 타입을 추가하면 됩니다.
export type ChargeConfirmationRequest =
  | PaymentChargeRequest
  | GiftCardChargeRequest;

const paymentMethodLabels: Record<PaymentMethodId, string> = {
  quickTransfer: "퀵계좌이체",
  creditCard: "신용카드",
  kakaoPay: "카카오페이",
  naverPay: "네이버페이",
};

const giftCardIssuerLabels: Record<GiftCardIssuerId, string> = {
  nice: "나이스정보통신",
  galaxia: "갤럭시아머니트리",
  gifticon: "기프티콘",
};

interface ChargeConfirmPopupProps {
  request: ChargeConfirmationRequest;
  onClose: () => void;
}

// ⚠️ 자리표시(placeholder) 컴포넌트입니다.
// 실제 서비스에는 이미 만들어져 있는 결제 팝업이 있다고 하셔서, 그 컴포넌트가 연결되기 전까지
// "충전하기 버튼 -> 유효성 검사 통과 -> 팝업에 어떤 데이터가 넘어가는지" 흐름만 확인할 수 있도록
// 최소한의 확인 화면만 만들어 두었습니다.
// 실제 팝업으로 교체할 때는 charge/page.tsx 에서 이 컴포넌트 대신 실제 팝업 컴포넌트를 렌더링하고,
// 동일한 ChargeConfirmationRequest 값을 props로 넘겨주시면 됩니다.
export default function ChargeConfirmPopup({
  request,
  onClose,
}: ChargeConfirmPopupProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl">
        <h2 className="text-lg font-bold text-zinc-900">충전 신청 내용 확인</h2>
        <p className="mt-1 text-sm text-zinc-500">
          (실제 결제 팝업이 아직 연결되지 않아 임시로 보여주는 화면입니다)
        </p>

        <dl className="mt-5 space-y-3 text-sm">
          {request.kind === "payment" ? (
            <>
              <div className="flex justify-between">
                <dt className="text-zinc-500">충전금액</dt>
                <dd className="font-semibold text-zinc-900">
                  {request.amount.toLocaleString("ko-KR")} P
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-zinc-500">충전방법</dt>
                <dd className="font-semibold text-zinc-900">
                  {paymentMethodLabels[request.paymentMethod]}
                </dd>
              </div>
            </>
          ) : (
            <>
              <div className="flex justify-between">
                <dt className="text-zinc-500">상품권 발행사</dt>
                <dd className="font-semibold text-zinc-900">
                  {giftCardIssuerLabels[request.issuer]}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-zinc-500">상품권번호</dt>
                <dd className="font-semibold text-zinc-900">
                  {request.giftCardNumber}
                </dd>
              </div>
              {request.authNumber && (
                <div className="flex justify-between">
                  <dt className="text-zinc-500">인증번호</dt>
                  <dd className="font-semibold text-zinc-900">
                    {request.authNumber}
                  </dd>
                </div>
              )}
            </>
          )}
        </dl>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-md bg-indigo-600 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          닫기
        </button>
      </div>
    </div>
  );
}
