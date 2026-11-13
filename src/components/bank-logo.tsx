"use client";

import { useState } from "react";

interface BankLogoProps {
  bankName: string;
  // false이면 은행 로고 컬러를 비활성(회색)으로 보여줍니다. (충전 계좌 관리의 "미사용" 계좌)
  isActive: boolean;
  // 서버(충전계좌 목록 API)가 내려주는 은행 로고. imgPath=이미지 경로(/upload/images_...), imgNm=로고 파일명.
  // imgPath가 있으면 그 이미지를 보여주고, 없거나 불러오지 못하면 아래 은행별 색깔 동그라미로 대신합니다.
  imgPath?: string | null;
  imgNm?: string | null;
}

// 충전계좌 은행 로고 자리. 서버가 로고 이미지(imgPath)를 주면 이미지를, 못 받으면 은행별 색깔 동그라미 + 글자로 대신합니다.
const BANK_LOGO_STYLES: Record<string, { mark: string; activeClassName: string }> = {
  우리은행: { mark: "우", activeClassName: "bg-sky-600 text-white" },
  KB국민은행: { mark: "KB", activeClassName: "bg-amber-400 text-zinc-900" },
  신한은행: { mark: "신", activeClassName: "bg-blue-700 text-white" },
};

const DEFAULT_BANK_LOGO_STYLE = {
  mark: "?",
  activeClassName: "bg-zinc-500 text-white",
};

export default function BankLogo({ bankName, isActive, imgPath, imgNm }: BankLogoProps) {
  // 이미지 주소가 틀렸거나 파일이 없어서 불러오지 못한 경로를 기억해 두고, 그 경로는 동그라미로 대신 보여줍니다.
  const [failedImgPath, setFailedImgPath] = useState<string | null>(null);

  if (imgPath && imgPath !== failedImgPath) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- 서버가 내려주는 외부 경로라 next/image 도메인 설정 없이 일반 img를 씁니다
      <img
        src={imgPath}
        alt={imgNm ?? bankName}
        onError={() => setFailedImgPath(imgPath)}
        // 미사용 계좌는 로고를 회색으로 (④-4)
        className={`h-11 w-11 shrink-0 rounded-full object-contain ${
          isActive ? "" : "opacity-50 grayscale"
        }`}
      />
    );
  }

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
