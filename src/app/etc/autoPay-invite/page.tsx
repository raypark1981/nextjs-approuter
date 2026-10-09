"use client";
// [클라이언트 컴포넌트] 자동충전결제 전용 "앱 설치 게이트 페이지" (화면만 있는 샘플).
//
// 연동 가이드(docs/hpoint-charge-integration-guide.md)의 case1 "자동충전 설정하러 가기"에서
// 계열사 주문서가 /etc/autoPay-invite?scheme=autoChrgSettingPtnr 로 호출하면 뜨는 화면입니다.
//  - PC 브라우저   : H.Point 앱으로 이어지는 QR 코드를 보여줍니다.
//  - 모바일 브라우저: 앱스토어/구글플레이 링크 버튼을 보여줍니다.
// 실제 동작(앱 스키마 호출, 앱 미설치 판별, SSO 로그인, 2초 간격 자동충전 ON 폴링,
// 성공 시 postMessage + sendResultAndClose)은 아직 없고 화면 구성만 만들어 두었습니다.
// 그래서 URL의 scheme 파라미터도 지금은 읽지 않습니다 (실제 구현할 때 앱 스키마 호출에 사용).

import { useSyncExternalStore } from "react";
import HpointWebviewFrame from "@/components/hpoint-webview-frame";

type DeviceKind = "pc" | "mobile";

// TODO: 실제 스토어 주소가 정해지면 채워주세요. (지금은 화면만 있는 샘플이라 # 으로 둡니다)
const APP_STORE_URL = "#";
const GOOGLE_PLAY_URL = "#";

// 화면 "폭"이 아니라 User-Agent로 PC/모바일을 구분합니다.
// 가이드상 PC 팝업은 500px 폭이라, 폭 기준으로 나누면 PC 팝업이 모바일로 잘못 판별되기 때문입니다.
function detectDeviceKind(): DeviceKind {
  const isMobileUserAgent = /Android|iPhone|iPad|iPod|Mobile/i.test(
    navigator.userAgent,
  );

  return isMobileUserAgent ? "mobile" : "pc";
}

// 기기 정보(User-Agent)는 페이지를 보는 동안 바뀌지 않아서 "변경 알림을 구독"할 게 없습니다.
// useSyncExternalStore가 구독 함수를 요구하기 때문에, 아무것도 안 하는 함수를 넘깁니다.
function subscribeToNothing(): () => void {
  return () => {};
}

// 서버에서 렌더링할 때는 기기를 알 수 없어서 null(아직 모름)을 돌려주고,
// 브라우저에서는 실제 User-Agent로 판별한 값을 돌려줍니다.
// (useEffect + setState로 만들면 ESLint가 "effect 안에서 바로 setState"라며 막는 패턴입니다)
function useDeviceKind(): DeviceKind | null {
  return useSyncExternalStore(subscribeToNothing, detectDeviceKind, () => null);
}

// ── QR 자리표시 ──────────────────────────────────────────────────────
// 실제 QR이 아니라, 가이드 화면의 QR 위치를 보여주기 위한 모양만 QR처럼 만든 그림입니다.
// 스캔해도 아무것도 안 나옵니다. 실제 구현 시 QR 생성 라이브러리(qrcode.react 등)로 교체하세요.
const PLACEHOLDER_QR_SIZE = 21;
const FINDER_PATTERN_SIZE = 7;

function isInsideFinderArea(columnIndex: number, rowIndex: number): boolean {
  // QR의 세 모서리에 있는 큰 네모(파인더 패턴)와 그 주변 여백 영역(8칸)입니다.
  const isLeftSide = columnIndex < FINDER_PATTERN_SIZE + 1;
  const isRightSide = columnIndex >= PLACEHOLDER_QR_SIZE - FINDER_PATTERN_SIZE - 1;
  const isTopSide = rowIndex < FINDER_PATTERN_SIZE + 1;
  const isBottomSide = rowIndex >= PLACEHOLDER_QR_SIZE - FINDER_PATTERN_SIZE - 1;

  return (
    (isLeftSide && isTopSide) ||
    (isRightSide && isTopSide) ||
    (isLeftSide && isBottomSide)
  );
}

// 항상 같은 모양이 나오도록 시드를 고정한 간단한 난수로 검은 칸을 채웁니다.
function buildPlaceholderQrDarkCells(): { columnIndex: number; rowIndex: number }[] {
  const darkCells: { columnIndex: number; rowIndex: number }[] = [];
  let seed = 7;

  for (let rowIndex = 0; rowIndex < PLACEHOLDER_QR_SIZE; rowIndex += 1) {
    for (let columnIndex = 0; columnIndex < PLACEHOLDER_QR_SIZE; columnIndex += 1) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const isDark = seed % 100 < 48;

      if (isDark && !isInsideFinderArea(columnIndex, rowIndex)) {
        darkCells.push({ columnIndex, rowIndex });
      }
    }
  }

  return darkCells;
}

const PLACEHOLDER_QR_DARK_CELLS = buildPlaceholderQrDarkCells();

function FinderPattern({ x, y }: { x: number; y: number }) {
  return (
    <>
      <rect x={x} y={y} width={7} height={7} fill="#18181b" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="#ffffff" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="#18181b" />
    </>
  );
}

function PlaceholderQrCode() {
  return (
    <svg
      viewBox={`0 0 ${PLACEHOLDER_QR_SIZE} ${PLACEHOLDER_QR_SIZE}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="QR 코드 자리표시"
      className="h-44 w-44"
    >
      {PLACEHOLDER_QR_DARK_CELLS.map((darkCell) => (
        <rect
          key={`${darkCell.columnIndex}-${darkCell.rowIndex}`}
          x={darkCell.columnIndex}
          y={darkCell.rowIndex}
          width={1}
          height={1}
          fill="#18181b"
        />
      ))}
      <FinderPattern x={0} y={0} />
      <FinderPattern x={PLACEHOLDER_QR_SIZE - FINDER_PATTERN_SIZE} y={0} />
      <FinderPattern x={0} y={PLACEHOLDER_QR_SIZE - FINDER_PATTERN_SIZE} />
    </svg>
  );
}

export default function AutoPayInvitePage() {
  // [클라이언트] 접속 기기 종류. null이면 아직 모르는 상태라 QR/스토어 버튼 자리를 비워 둡니다.
  const deviceKind = useDeviceKind();

  return (
    <HpointWebviewFrame>
      <section className="mt-6 text-center">
        <h1 className="text-2xl font-bold leading-snug text-zinc-900">
          자동충전 설정은
          <br />
          H.Point 앱에서 진행돼요
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-500">
          잔액 부족 걱정 없이 자동 충전을 설정하고
          <br />
          편리하게 결제하세요.
        </p>
      </section>

      <section className="mt-10 flex flex-col items-center">
        {deviceKind === "pc" && (
          <>
            <div className="rounded-xl border border-zinc-200 bg-white p-4">
              <PlaceholderQrCode />
            </div>
            <p className="mt-5 text-base font-semibold text-zinc-900">
              휴대폰 카메라로 QR 코드를 스캔해 주세요
            </p>
            <p className="mt-2 text-sm leading-6 text-zinc-500">
              앱이 설치되어 있으면 자동충전 설정 화면으로,
              <br />
              설치되어 있지 않으면 앱 설치 안내 페이지로 이동합니다.
            </p>
          </>
        )}

        {deviceKind === "mobile" && (
          <>
            <div className="flex w-full flex-col gap-3">
              <a
                href={APP_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-zinc-900 py-4 text-center text-base font-semibold text-white"
              >
                App Store에서 받기
              </a>
              <a
                href={GOOGLE_PLAY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-xl bg-zinc-900 py-4 text-center text-base font-semibold text-white"
              >
                Google Play에서 받기
              </a>
            </div>
            <p className="mt-5 text-sm leading-6 text-zinc-500">
              앱을 설치한 뒤 자동충전 설정을 이어서 진행해 주세요.
            </p>
          </>
        )}
      </section>

      <p className="mt-auto pt-10 text-center text-xs text-zinc-400">
        앱에서 설정을 완료하면 이 화면은 자동으로 닫혀요.
      </p>
    </HpointWebviewFrame>
  );
}
