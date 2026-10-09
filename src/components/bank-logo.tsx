interface BankLogoProps {
  bankName: string;
  // false이면 은행 로고 컬러를 비활성(회색)으로 보여줍니다. (충전 계좌 관리의 "미사용" 계좌)
  isActive: boolean;
}

// 충전계좌 은행 로고 자리. 실제 은행 로고 이미지 대신 은행별 색깔 동그라미 + 글자로 대신합니다.
// 공식 로고 에셋이 준비되면 이 컴포넌트 안만 이미지로 교체하면 됩니다.
const BANK_LOGO_STYLES: Record<string, { mark: string; activeClassName: string }> = {
  우리은행: { mark: "우", activeClassName: "bg-sky-600 text-white" },
  KB국민은행: { mark: "KB", activeClassName: "bg-amber-400 text-zinc-900" },
  신한은행: { mark: "신", activeClassName: "bg-blue-700 text-white" },
};

const DEFAULT_BANK_LOGO_STYLE = {
  mark: "?",
  activeClassName: "bg-zinc-500 text-white",
};

export default function BankLogo({ bankName, isActive }: BankLogoProps) {
  const bankLogoStyle = BANK_LOGO_STYLES[bankName] ?? DEFAULT_BANK_LOGO_STYLE;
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
