"use client";
// ↑ [파일 전체가 클라이언트 컴포넌트] 이 지시어 한 줄이 파일 전체의 성격을 정합니다.
//   - 있으면(이 파일): 브라우저에서 실행됨. useState/이벤트 핸들러(onClick 등)를 쓸 수 있음.
//   - 없으면(예: charge/page.tsx): Next.js 서버에서만 실행됨.
//
// [2026-09 변경] 예전엔 charge/page.tsx(서버 컴포넌트)가 서버에서 fetch로 미리 데이터를 받아와서
// props로 넘겨줬는데, 이제는 이 파일(클라이언트)이 마운트된 후 axios.post()로 브라우저에서
// 직접 자바 API를 호출하도록 바뀌었습니다. 그래서:
//   - 서버 fetch였을 때는 없던 "로딩 중" 화면이 필요해졌습니다 (첫 렌더 시점엔 아직 데이터가 없음).
//   - 브라우저 ↔ 자바 서버 간 직접 통신이라 자바 쪽 @CrossOrigin 설정이 실제로 쓰이는 지점입니다.
//   - fetch URL이 이제 "브라우저 기준"이어야 해서, Next.js 서버 env가 아니라 브라우저에 그대로
//     노출되는 값(NEXT_PUBLIC_ 접두사 없이 그냥 이 파일 안에 상수로 둠 - 로컬 개발 주소라 노출돼도 무방)

import { useEffect, useState } from "react";
import axios from "axios";
import AccordionCard from "@/components/accordion-card";
import ChargeConfirmPopup, {
  type ChargeConfirmationRequest,
  type GiftCardIssuerId,
  type PaymentMethodId,
} from "@/components/charge-confirm-popup";

// java-goods-legacy 프로젝트(mvn cargo:run)가 로컬에서 떠 있는 주소입니다.
// 이제 "브라우저"가 직접 호출하므로, 브라우저가 접속할 수 있는 주소여야 합니다.
// TODO(API): 운영/개발 서버 주소로 바뀔 수 있으니 나중에 환경변수(NEXT_PUBLIC_...)로 빼는 걸 추천합니다.
const JAVA_API_BASE_URL = "http://localhost:8080/mmall";

// 자바 API가 아직 응답에 안 내려주는 값이라 화면단에서 고정으로 둡니다.
const CHARGE_AMOUNT_UNIT = 1000;

// ── 자바 hmmbl.pe.peb.vo.PEBChargeResVO 와 1:1로 맞춘 타입들 ──────────────
// (2026-09 waslog_mobile 캡처 기준으로 실제 응답 모양을 그대로 옮김)

export interface TcndInfo {
  tcndTypeCd: string;
  tcndVerNo: string;
  tcndTypeNm: string;
  mndrAgrTcndYn: string;
  mktgUtlzMndrAgrYn: string;
}

// PC/모바일웹 각각 Ptc1(참여사1) 이미지 세트 + Ptc3(참여사3) 이미지 첨부파일번호
// (1과 3만 있고 2는 없음 - 2026-09 실캡처로 확인) + 전체 노출여부.
export interface BannerInfo {
  pcPtc1ImgAtchLinkUrl: string;
  pcPtc1ImgAtflNo: string;
  pcPtc1ImgDesc: string;
  pcPtc3ImgAtflNo: string;
  mblWebPtc1ImgLinkUrl: string;
  mblWebPtc1ImgAtflNo: string;
  mblWebPtc1ImgDesc: string;
  mblWebPtc3ImgAtflNo: string;
  webDispYn: string;
}

export interface ClientKeyInfo {
  card: string;
  simp: string;
}

export interface PosPgInfo {
  srvCd: string;
  srvCdNm: string;
  code: string;
  message: string;
}

export interface StlmBnftInfo {
  stlmGbcd: string;
  stlmGbcdNm: string;
  payGbcd: string; // TRANSFER / CARD / KAKAOPAY / NAVERPAY - PaymentMethodId로 매핑해서 씀
  imdtDcCntn: string | null;
  addAcmCntn: string | null;
}

export interface HdgmInfo {
  banner1: BannerInfo | null;
  banner2: BannerInfo | null;
  deviceType: string;
  clientKey: ClientKeyInfo;
  posPgInf: PosPgInfo;
  stlmBnftList: StlmBnftInfo[];
  avalPnt: number;
  waitPnt: number;
  chrgAvalPnt: number; // 충전가능포인트 - 기존 maxChargeAmount 역할을 대신함
  simpStlmIdYn: string;
  certYn: string;
  code: string;
  message: string;
  prepCrdNo: string;
}

export interface ChargeWebInfoData {
  tcndList: TcndInfo[];
  hdgm: HdgmInfo;
}

// 자바 응답 최상위 - ResultData(result/message/data)가 아니라 {code, data} 그대로.
interface ChargeWebInfoApiResponse {
  code: string;
  data: ChargeWebInfoData | null;
}

// 자바 API가 아직 안 떠있거나 호출에 실패했을 때 화면이 비어 보이지 않도록 쓰는 자리표시 값입니다.
const FALLBACK_CHARGE_WEB_INFO: ChargeWebInfoData = {
  tcndList: [],
  hdgm: {
    banner1: null,
    banner2: null,
    deviceType: "pc",
    clientKey: { card: "", simp: "" },
    posPgInf: { srvCd: "01", srvCdNm: "TOSS", code: "0000", message: "" },
    stlmBnftList: [
      { stlmGbcd: "96", stlmGbcdNm: "퀵계좌이체", payGbcd: "TRANSFER", imdtDcCntn: "결제 시 0.1% 즉시 할인", addAcmCntn: null },
      { stlmGbcd: "01", stlmGbcdNm: "신용카드", payGbcd: "CARD", imdtDcCntn: null, addAcmCntn: "카드사 정책에 따라 무이자 할부를 이용할 수 있습니다." },
      { stlmGbcd: "10", stlmGbcdNm: "카카오페이", payGbcd: "KAKAOPAY", imdtDcCntn: null, addAcmCntn: "카카오페이 포인트가 함께 적립됩니다." },
      { stlmGbcd: "11", stlmGbcdNm: "네이버페이", payGbcd: "NAVERPAY", imdtDcCntn: null, addAcmCntn: "네이버페이 포인트가 함께 적립됩니다." },
    ],
    avalPnt: 0,
    waitPnt: 0,
    chrgAvalPnt: 500000,
    simpStlmIdYn: "N",
    certYn: "N",
    code: "0000",
    message: "",
    prepCrdNo: "",
  },
};

// stlmBnftList의 payGbcd(자바 PayMethod와 동일 계열) → 기존 화면 로직이 쓰는 PaymentMethodId로 매핑.
// charge-confirm-popup.tsx는 안 건드리고, 여기서만 변환합니다.
const PAY_GBCD_TO_PAYMENT_METHOD_ID: Record<string, PaymentMethodId> = {
  TRANSFER: "quickTransfer",
  CARD: "creditCard",
  KAKAOPAY: "kakaoPay",
  NAVERPAY: "naverPay",
};

interface PaymentMethodOption {
  id: PaymentMethodId;
  label: string;
  benefitTitle: string;
  benefitItems: string[];
}

// stlmBnftList(자바 API 응답 그대로) → 화면에서 쓰기 편한 PaymentMethodOption[] 로 변환.
// imdtDcCntn(즉시할인)/addAcmCntn(추가적립) 문구가 있는 것만 benefitItems에 담습니다.
function toPaymentMethodOptions(stlmBnftList: StlmBnftInfo[]): PaymentMethodOption[] {
  return stlmBnftList
    .filter((stlmBnft) => PAY_GBCD_TO_PAYMENT_METHOD_ID[stlmBnft.payGbcd] !== undefined)
    .map((stlmBnft) => ({
      id: PAY_GBCD_TO_PAYMENT_METHOD_ID[stlmBnft.payGbcd],
      label: stlmBnft.stlmGbcdNm,
      benefitTitle: stlmBnft.stlmGbcdNm,
      benefitItems: [stlmBnft.imdtDcCntn, stlmBnft.addAcmCntn].filter(
        (benefitContent): benefitContent is string => !!benefitContent,
      ),
    }));
}

// ── H.Point 모바일 상품권 섹션에서 쓰는 값들 ─────────────────────────

interface GiftCardIssuerOption {
  id: GiftCardIssuerId;
  tabLabel: string;
  sellerDescription: string;
  hasAuthNumberField: boolean;
  issuerCustomerCenterLine: string;
}

// TODO(API): 모바일 상품권 발행사 탭 정보는 아직 대응하는 자바 API가 없어서 고정값으로 남겨뒀습니다.
const giftCardIssuerOptions: GiftCardIssuerOption[] = [
  {
    id: "nice",
    tabLabel: "나이스정보통신",
    sellerDescription: "판매처 : 이지웰, Hmall, 리바트 외",
    hasAuthNumberField: true,
    issuerCustomerCenterLine: "나이스정보통신 고객센터 1644-9760",
  },
  {
    id: "galaxia",
    tabLabel: "갤럭시아머니트리",
    sellerDescription: "판매처 : 베네피아, 네이버 스마트스토어, 띵샵 외",
    hasAuthNumberField: false,
    issuerCustomerCenterLine: "갤럭시아머니트리 고객센터 1566-0123",
  },
  {
    id: "gifticon",
    tabLabel: "기프티콘",
    sellerDescription: "판매처 : 카카오톡 선물하기, 기프티콘 제휴처 외",
    hasAuthNumberField: false,
    issuerCustomerCenterLine: "기프티콘 고객센터 안내는 추후 제공됩니다.",
  },
];

const GIFT_CARD_NUMBER_PART_COUNT = 4;
const GIFT_CARD_NUMBER_PART_MAX_LENGTH = 4;
const AUTH_NUMBER_MAX_LENGTH = 6;

function formatAmountInput(rawInputValue: string): string {
  const digitsOnly = rawInputValue.replace(/[^0-9]/g, "");

  if (digitsOnly === "") {
    return "";
  }

  const numberValue = Number(digitsOnly);
  return numberValue.toLocaleString("ko-KR");
}

function formatDigitsOnlyInput(rawInputValue: string, maxLength: number): string {
  return rawInputValue.replace(/[^0-9]/g, "").slice(0, maxLength);
}

type ChargeSectionId =
  | "payment"
  | "giftCard"
  | "changeSaving"
  | "hyundaiVoucher";

// [클라이언트 컴포넌트] 이제 props 없이 자체적으로 마운트 시 axios.post()로 데이터를 받아옵니다.
export default function ChargeForm() {
  // [클라이언트 state] 자바 API에서 받아온 충전방법 화면 데이터. 처음엔 없어서 null.
  const [chargeWebInfo, setChargeWebInfo] = useState<ChargeWebInfoData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // [클라이언트] 마운트 시 1회, 브라우저가 직접 자바 API를 axios POST로 호출합니다.
  useEffect(() => {
    let isCancelled = false;

    async function fetchChargeWebInfo() {
      try {
        const response = await axios.post<ChargeWebInfoApiResponse>(
          `${JAVA_API_BASE_URL}/pe/peb/chargeWebInfo.nhd`,
          { deviceType: "pc" },
        );

        if (isCancelled) {
          return;
        }

        if (response.data.code !== "0000" || response.data.data === null) {
          throw new Error(`chargeWebInfo API가 실패 코드를 반환했습니다: ${response.data.code}`);
        }

        setChargeWebInfo(response.data.data);
      } catch (error) {
        // 자바 서버가 꺼져 있어도 화면은 뜨도록 자리표시 값으로 대체합니다.
        // (로그는 브라우저 콘솔에 찍힙니다 - 이제 브라우저가 직접 호출하는 거라서요)
        console.error(
          "[브라우저] chargeWebInfo API 호출 실패 - 자리표시 값으로 대체합니다.",
          error,
        );
        if (!isCancelled) {
          setChargeWebInfo(FALLBACK_CHARGE_WEB_INFO);
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    fetchChargeWebInfo();

    return () => {
      isCancelled = true;
    };
  }, []);

  const [openSectionIds, setOpenSectionIds] = useState<
    Record<ChargeSectionId, boolean>
  >({
    payment: true,
    giftCard: false,
    changeSaving: false,
    hyundaiVoucher: false,
  });

  function toggleSection(sectionId: ChargeSectionId) {
    setOpenSectionIds((previousOpenSectionIds) => ({
      ...previousOpenSectionIds,
      [sectionId]: !previousOpenSectionIds[sectionId],
    }));
  }

  // ── 결제 충전하기 폼 상태 ────────────────────────────────────────
  const [paymentAmountText, setPaymentAmountText] = useState("");
  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState<PaymentMethodId>("quickTransfer");

  const paymentMethodOptions = chargeWebInfo
    ? toPaymentMethodOptions(chargeWebInfo.hdgm.stlmBnftList)
    : [];
  const maxChargeAmount = chargeWebInfo?.hdgm.chrgAvalPnt ?? 0;

  const paymentAmountValue =
    Number(paymentAmountText.replace(/,/g, "")) || 0;
  const selectedPaymentMethodBenefit =
    paymentMethodOptions.find(
      (paymentMethod) => paymentMethod.id === selectedPaymentMethod,
    ) ?? paymentMethodOptions[0];

  function handlePaymentAmountInputChange(
    changeEvent: React.ChangeEvent<HTMLInputElement>,
  ) {
    setPaymentAmountText(formatAmountInput(changeEvent.target.value));
  }

  function handleSubmitPaymentCharge() {
    if (paymentAmountValue <= 0) {
      window.alert("충전 금액을 입력해주세요.");
      return;
    }

    if (paymentAmountValue % CHARGE_AMOUNT_UNIT !== 0) {
      window.alert(
        `충전금액은 ${CHARGE_AMOUNT_UNIT.toLocaleString("ko-KR")}P 단위로 입력해주세요.`,
      );
      return;
    }

    if (paymentAmountValue > maxChargeAmount) {
      window.alert(
        `충전 가능 금액(${maxChargeAmount.toLocaleString("ko-KR")}P)을 초과했습니다.`,
      );
      return;
    }

    openChargeConfirmPopup({
      kind: "payment",
      amount: paymentAmountValue,
      paymentMethod: selectedPaymentMethod,
    });
  }

  // ── H.Point 모바일 상품권 폼 상태 ──────────────────────────────────
  const [selectedGiftCardIssuerId, setSelectedGiftCardIssuerId] =
    useState<GiftCardIssuerId>("nice");
  const [giftCardNumberParts, setGiftCardNumberParts] = useState<string[]>(
    Array(GIFT_CARD_NUMBER_PART_COUNT).fill(""),
  );
  const [authNumberText, setAuthNumberText] = useState("");
  const [isGiftCardConversionAgreed, setIsGiftCardConversionAgreed] =
    useState(false);

  const selectedGiftCardIssuer =
    giftCardIssuerOptions.find(
      (issuerOption) => issuerOption.id === selectedGiftCardIssuerId,
    ) ?? giftCardIssuerOptions[0];

  function handleGiftCardIssuerTabChange(issuerId: GiftCardIssuerId) {
    setSelectedGiftCardIssuerId(issuerId);
    setGiftCardNumberParts(Array(GIFT_CARD_NUMBER_PART_COUNT).fill(""));
    setAuthNumberText("");
    setIsGiftCardConversionAgreed(false);
  }

  function handleGiftCardNumberPartChange(
    partIndex: number,
    changeEvent: React.ChangeEvent<HTMLInputElement>,
  ) {
    const formattedValue = formatDigitsOnlyInput(
      changeEvent.target.value,
      GIFT_CARD_NUMBER_PART_MAX_LENGTH,
    );

    setGiftCardNumberParts((previousParts) =>
      previousParts.map((existingPart, existingIndex) =>
        existingIndex === partIndex ? formattedValue : existingPart,
      ),
    );
  }

  function handleAuthNumberInputChange(
    changeEvent: React.ChangeEvent<HTMLInputElement>,
  ) {
    setAuthNumberText(
      formatDigitsOnlyInput(changeEvent.target.value, AUTH_NUMBER_MAX_LENGTH),
    );
  }

  function handleSubmitGiftCardCharge() {
    const isAnyGiftCardNumberPartEmpty = giftCardNumberParts.some(
      (numberPart) => numberPart === "",
    );

    if (isAnyGiftCardNumberPartEmpty) {
      window.alert("상품권번호를 모두 입력해주세요.");
      return;
    }

    if (selectedGiftCardIssuer.hasAuthNumberField && authNumberText === "") {
      window.alert("인증번호를 입력해주세요.");
      return;
    }

    if (!isGiftCardConversionAgreed) {
      window.alert("전환동의 안내를 확인하고 체크해주세요.");
      return;
    }

    openChargeConfirmPopup({
      kind: "giftCard",
      issuer: selectedGiftCardIssuerId,
      giftCardNumber: giftCardNumberParts.join(""),
      authNumber: selectedGiftCardIssuer.hasAuthNumberField
        ? authNumberText
        : null,
    });
  }

  // ── 충전 확인 팝업 상태 ───────────────────────────────────────────
  const [chargeConfirmationRequest, setChargeConfirmationRequest] =
    useState<ChargeConfirmationRequest | null>(null);

  function openChargeConfirmPopup(request: ChargeConfirmationRequest) {
    setChargeConfirmationRequest(request);
  }

  function closeChargeConfirmPopup() {
    setChargeConfirmationRequest(null);
  }

  // [클라이언트] 데이터가 아직 안 왔으면(마운트 직후) 로딩 화면만 보여줍니다.
  // 서버 fetch였을 땐 이 상태가 아예 없었는데, 클라이언트 fetch로 바뀌면서 생긴 화면입니다.
  if (isLoading || chargeWebInfo === null) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-12">
        <p className="text-center text-sm text-zinc-500">
          충전방법 정보를 불러오는 중입니다...
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <h2 className="mb-4 text-xl font-bold text-zinc-900">충전방법</h2>

      <div className="space-y-4">
        {/* 결제 충전하기 */}
        <AccordionCard
          title="결제 충전하기"
          description="H.Point의 충전포인트는 ㈜나이스정보통신에서 발행 및 관리하는 선불형 포인트입니다."
          isOpen={openSectionIds.payment}
          onToggle={() => toggleSection("payment")}
          highlighted
        >
          <p className="text-sm text-zinc-700">
            충전금액을 입력하고 충전방법을 선택해주세요.
          </p>

          <div className="mt-4 flex items-center gap-4">
            <label
              htmlFor="chargeAmountInput"
              className="w-20 shrink-0 text-sm font-medium text-zinc-700"
            >
              충전금액
            </label>
            <input
              id="chargeAmountInput"
              type="text"
              inputMode="numeric"
              placeholder="1,000P 단위 입력 가능"
              value={paymentAmountText}
              onChange={handlePaymentAmountInputChange}
              className="w-full rounded-md border border-zinc-300 px-4 py-3 text-right text-lg focus:border-indigo-600 focus:outline-none"
            />
            <span className="shrink-0 whitespace-nowrap text-sm text-red-500">
              (충전 가능 금액: {maxChargeAmount.toLocaleString("ko-KR")} P)
            </span>
          </div>

          <div className="mt-6 flex items-center gap-6">
            <span className="w-20 shrink-0 text-sm font-medium text-zinc-700">
              충전방법
            </span>
            <div className="flex flex-wrap gap-6">
              {paymentMethodOptions.map((methodOption) => (
                <label
                  key={methodOption.id}
                  className="flex items-center gap-2 text-sm text-zinc-700"
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={methodOption.id}
                    checked={selectedPaymentMethod === methodOption.id}
                    onChange={() =>
                      setSelectedPaymentMethod(methodOption.id)
                    }
                    className="h-4 w-4 accent-indigo-600"
                  />
                  {methodOption.label}
                </label>
              ))}
            </div>
          </div>

          {selectedPaymentMethodBenefit && (
            <div className="mt-6 rounded-md bg-zinc-50 p-6">
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white">
                  혜택
                </span>
                <span className="text-base font-bold text-zinc-900">
                  {selectedPaymentMethodBenefit.benefitTitle}
                </span>
              </div>
              <ul className="mt-3 space-y-1 text-sm text-zinc-600">
                {selectedPaymentMethodBenefit.benefitItems.map((benefitItem) => (
                  <li key={benefitItem}>- {benefitItem}</li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="button"
            onClick={handleSubmitPaymentCharge}
            className="mt-8 w-full rounded-md bg-indigo-600 py-4 text-center text-base font-semibold text-white transition-colors hover:bg-indigo-700"
          >
            충전하기
          </button>
        </AccordionCard>

        {/* H.Point 모바일 상품권 */}
        <AccordionCard
          title="H.Point 모바일 상품권"
          description="H.Point의 충전포인트는 ㈜나이스정보통신에서 발행 및 관리하는 선불형 포인트입니다."
          isOpen={openSectionIds.giftCard}
          onToggle={() => toggleSection("giftCard")}
        >
          <div className="flex gap-3">
            {giftCardIssuerOptions.map((issuerOption) => {
              const isSelected = issuerOption.id === selectedGiftCardIssuerId;

              return (
                <button
                  key={issuerOption.id}
                  type="button"
                  onClick={() =>
                    handleGiftCardIssuerTabChange(issuerOption.id)
                  }
                  className={
                    isSelected
                      ? "rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
                      : "rounded-md px-4 py-2 text-sm text-zinc-400"
                  }
                >
                  {issuerOption.tabLabel}
                </button>
              );
            })}
          </div>

          <p className="mt-4 text-sm text-zinc-600">
            모바일상품권 발행사는 수신하신 문자메세지 또는 카카오톡 알림에
            명시되어 있습니다.
            <br />
            {selectedGiftCardIssuer.sellerDescription}
          </p>

          <div className="mt-6 flex items-start gap-4">
            <span className="w-24 shrink-0 pt-3 text-sm font-medium text-zinc-700">
              상품권번호
            </span>
            <div className="flex flex-wrap gap-3">
              {giftCardNumberParts.map((numberPart, partIndex) => (
                <input
                  key={partIndex}
                  type="text"
                  inputMode="numeric"
                  value={numberPart}
                  onChange={(changeEvent) =>
                    handleGiftCardNumberPartChange(partIndex, changeEvent)
                  }
                  className="w-24 rounded-md border border-zinc-300 px-3 py-3 text-center text-lg focus:border-indigo-600 focus:outline-none"
                />
              ))}
            </div>
            <span className="shrink-0 whitespace-nowrap pt-3 text-sm text-red-500">
              (충전 가능 금액: {maxChargeAmount.toLocaleString("ko-KR")} P)
            </span>
          </div>

          {selectedGiftCardIssuer.hasAuthNumberField && (
            <div className="mt-6 flex items-center gap-4">
              <label
                htmlFor="giftCardAuthNumberInput"
                className="w-24 shrink-0 text-sm font-medium text-zinc-700"
              >
                인증번호
              </label>
              <input
                id="giftCardAuthNumberInput"
                type="text"
                inputMode="numeric"
                placeholder="6자리 입력"
                value={authNumberText}
                onChange={handleAuthNumberInputChange}
                className="w-40 rounded-md border border-zinc-300 px-4 py-3 text-lg focus:border-indigo-600 focus:outline-none"
              />
            </div>
          )}

          <label className="mt-6 flex items-start gap-3 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={isGiftCardConversionAgreed}
              onChange={(changeEvent) =>
                setIsGiftCardConversionAgreed(changeEvent.target.checked)
              }
              className="mt-1 h-4 w-4 accent-indigo-600"
            />
            <span>
              전환 시 취소, 선물하기 및 제휴사포인트, 현대백화점상품권으로
              교환이 불가능하며, 전환된 모바일상품권은 H.Point 운영 약관에
              따릅니다.
            </span>
          </label>

          <div className="mt-6 space-y-2 rounded-md bg-zinc-50 p-6 text-sm text-zinc-600">
            <p>• 전환 비율은 1:1이며, 전환수수료는 없습니다.</p>
            <p>
              • 모바일 상품권번호, 인증번호 분실에 유의해 주시기 바랍니다.
            </p>
            <p>
              • 모바일 상품권 구매는 공식 판매처를 이용해주시기 바라며,
              개인간 거래 등 재판매에서 발생하는 부정거래에 유의하시기
              바랍니다.
            </p>
            <p>
              • 문의: {selectedGiftCardIssuer.issuerCustomerCenterLine}
            </p>
          </div>

          <button
            type="button"
            onClick={handleSubmitGiftCardCharge}
            className="mt-8 w-full rounded-md bg-indigo-600 py-4 text-center text-base font-semibold text-white transition-colors hover:bg-indigo-700"
          >
            충전하기
          </button>
        </AccordionCard>

        {/* 잔돈 적립 서비스 */}
        <AccordionCard
          title="잔돈 적립 서비스"
          description="H.Point의 충전포인트는 ㈜나이스정보통신에서 발행 및 관리하는 선불형 포인트입니다."
          isOpen={openSectionIds.changeSaving}
          onToggle={() => toggleSection("changeSaving")}
        >
          <div className="space-y-2 text-sm text-zinc-600">
            <p className="text-base font-bold text-zinc-900">
              애매하게 남는 거스름돈, H.Point로 알뜰하게 적립하세요
            </p>
            <p>
              • 현대백화점·현대아울렛 전점에서 현금 또는 상품권으로 결제
              시 발생하는 거스름돈을 포인트로 적립 받습니다.
            </p>
            <p>
              • 결제 시 계산원에게 &apos;H.Point 잔돈 적립&apos;을
              요청해주세요.
            </p>
            <p>※ H.Point 잔돈적립은 적립취소가 불가합니다.</p>
            <p>
              ※ 잔돈 적립 후 상품구매 취소 시, 잔돈 적립분을 제외한
              금액만 취소됩니다.
            </p>
          </div>
        </AccordionCard>

        {/* 현대백화점 상품권 */}
        <AccordionCard
          title="현대백화점 상품권"
          description="H.Point의 충전포인트는 ㈜나이스정보통신에서 발행 및 관리하는 선불형 포인트입니다."
          isOpen={openSectionIds.hyundaiVoucher}
          onToggle={() => toggleSection("hyundaiVoucher")}
        >
          <div className="space-y-2 text-sm text-zinc-600">
            <p className="text-base font-bold text-zinc-900">
              지갑 속 상품권을 포인트로 전환하세요
            </p>
            <p>
              • 현대백화점 전점 상품권데스크에서 현대백화점상품권을
              H.Point로 전환합니다.
            </p>
            <p>※ 현대백화점상품권 일반/증정용 모두 전환 가능합니다.</p>
            <p>
              ※ 현대백화점상품권은 충전 시 충전 취소, 환불이 불가합니다.
            </p>
            <p>
              ※ 충전된 포인트는 선물하기, 타제휴사 포인트로의 전환 및
              현대백화점상품권으로의 재전환이 불가합니다.
            </p>
            {/* TODO: 실제 상품권 데스크 안내 페이지 주소가 정해지면 href를 채워주세요. */}
            <a
              href="#"
              className="inline-block pt-1 text-indigo-600 underline"
            >
              상품권 데스크 안내
            </a>
          </div>
        </AccordionCard>
      </div>

      {/* 포인트 충전 유의사항 */}
      <div className="mt-10 rounded-lg bg-zinc-100 p-8">
        <h3 className="text-base font-bold text-zinc-900">
          포인트 충전 유의사항
        </h3>
        <p className="mt-1 text-sm text-zinc-400">
          H.Point의 충전포인트는 ㈜나이스정보통신에서 발행 및 관리하는
          선불형 포인트입니다.
        </p>

        <div className="mt-5 space-y-1 text-sm text-zinc-600">
          <p className="font-semibold text-zinc-800">서비스 안내</p>
          <p>• 충전 포인트의 유효기간은 충전 일로부터 5년입니다.</p>
          <p>
            • 충전 포인트의 보유 한도는 50만P이며, 충전한도는 월 500만P
            입니다. 충전한도는 매월 1일 갱신됩니다.
          </p>
          <p>• 충전 포인트 사용 시 현금영수증 발행이 가능합니다.</p>
        </div>

        <div className="mt-5 space-y-1 text-sm text-zinc-600">
          <p className="font-semibold text-zinc-800">유의사항</p>
          <p>
            • 충전 포인트는 선물하기, 타제휴사포인트로의 전환 및
            현대백화점 상품권으로 교환이 불가합니다.
          </p>
          <p>
            • 충전 취소/잔액 환불은 H.Point APP에서 진행할 수 있습니다.
          </p>
          <p>
            • 결제 충전으로 충전한 포인트에 한하여 충전일 포함 7일 이내에
            취소 가능합니다.
          </p>
        </div>
      </div>

      {chargeConfirmationRequest && (
        <ChargeConfirmPopup
          request={chargeConfirmationRequest}
          onClose={closeChargeConfirmPopup}
        />
      )}
    </main>
  );
}
