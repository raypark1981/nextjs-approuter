"use client";
// [클라이언트 컴포넌트] 자동충전결제 전용 "앱 설치 게이트 페이지".
//
// 연동 가이드(docs/hpoint-charge-integration-guide.md)의 case1 "자동충전 설정하러 가기"에서
// 계열사 주문서가 /etc/autoPay-invite?scheme=autoChrgSettingPtnr 로 호출하면 뜨는 화면입니다.
//  - PC 브라우저   : H.Point 앱으로 이어지는 QR 코드 화면   (components/auto-pay-invite/auto-pay-invite-pc-view.tsx)
//  - 모바일 브라우저: h.point앱으로 이동 + 스토어 버튼 화면 (components/auto-pay-invite/auto-pay-invite-mobile-view.tsx)
//
// 화면이 뜬 뒤에는 자동충전 사용 여부(AUTO_CHRG_YN)를 2초마다 확인하고, 앱에서 설정이 끝나 "Y"가 되면
// 결과(autoChargeSetting / SUCCESS)를 제휴사에 postMessage로 보낸 뒤 창을 닫습니다. (sendResultAndClose, docs/postmessage-guide.md)
//
// 아직 없는 것(정해지면 채울 곳):
//  - 앱 딥링크 / 스토어 주소 (모바일 화면 버튼)  - URL 의 scheme 파라미터로 앱 스키마 호출, 앱 미설치 판별
//  - 웹뷰 로그인 SSO 처리 (회원번호는 요청에 싣지 않고 서버가 로그인 정보로 압니다. 테스트 서버는 자바에 고정값)

import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import AutoPayInviteMobileView from "@/components/auto-pay-invite/auto-pay-invite-mobile-view";
import AutoPayInvitePcView from "@/components/auto-pay-invite/auto-pay-invite-pc-view";
import HpointWebviewFrame from "@/components/hpoint-webview-frame";
import { useAutoChargeYn } from "@/features/etc/autoPayInvite/hook/useAutoPayInvite";
import { NO_RECEIVER_NOTICE, sendResultAndClose } from "@/lib/partner-message";

type DeviceKind = "pc" | "mobile";

// 앱에서 자동충전 설정이 끝났는지 확인하는 주기. 연동 가이드: "자동충전결제 ON 여부 폴링 계속 진행(2초)"
const AUTO_CHARGE_POLLING_INTERVAL_MS = 2000;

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

export default function AutoPayInvitePage() {
  // useSearchParams는 Suspense 경계 안에서 써야 합니다 (다른 화면들과 같은 방식)
  return (
    <Suspense>
      <AutoPayInviteContent />
    </Suspense>
  );
}

function AutoPayInviteContent() {
  // [클라이언트] 접속 기기 종류. null이면 아직 모르는 상태라 PC/모바일 화면 자리를 비워 둡니다.
  const deviceKind = useDeviceKind();

  // 회원번호는 보내지 않습니다. 로그인한 상태로 호출하므로 서버가 로그인 정보에서 압니다.
  // 훅은 enabled: false 라서 저절로 묻지 않고, 아래 폴링 effect 가 refetch 를 부릅니다.
  const { data: autoChargeYn, refetch: refetchAutoChargeYn } = useAutoChargeYn();

  // [클라이언트 state] 결과를 제휴사에 전달하지 못했을 때 보여줄 안내 문구
  const [sendFailNotice, setSendFailNotice] = useState("");

  // 앱에서 설정이 끝나 결과를 이미 보냈는지. 같은 결과를 두 번 보내지 않게 합니다. (개발 모드는 effect 를 두 번 실행합니다)
  const hasSentResultRef = useRef(false);

  // [클라이언트 함수] 자동충전이 켜졌을 때(앱에서 설정 완료) → 제휴사에 결과를 보내고 창을 닫습니다.
  function sendAutoChargeSettingSuccess() {
    // 임시 확인 TODO payload 의 action / result / data 값은 연동 가이드에서 확인된 값이 아니라 임의로 정한 값입니다.
    // 계열사와 약속된 형식을 확인하면 맞춰야 합니다. (확인된 것은 "payload 를 sendResultAndClose 로 보낸다"는 것뿐)
    const sendChannel = sendResultAndClose({ action: "autoChargeSetting", result: "SUCCESS", data: { autoChrgYn: "Y" } });

    if (sendChannel === "NONE") {
      // 직접 접속해서 전달할 곳이 없습니다. 조용히 아무 일도 안 일어나면 헷갈리니 안내합니다.
      setSendFailNotice(NO_RECEIVER_NOTICE);
    }
  }

  // [클라이언트 함수] 우측 상단 X → 설정하지 않고 닫기. 제휴사에는 CANCEL 을 알립니다.
  function handleClose() {
    // 임시 확인 TODO 이 payload(action / result)도 확인되지 않은 임의의 값입니다. X(닫기)를 눌렀을 때 CANCEL 을 보낸다는 것 자체도 임의로 정했습니다.
    const sendChannel = sendResultAndClose({ action: "autoChargeSetting", result: "CANCEL" });

    if (sendChannel === "NONE") {
      setSendFailNotice(NO_RECEIVER_NOTICE);
    }
  }

  // [폴링] 화면이 떠 있는 동안 2초마다 자동충전 사용 여부를 묻고, "Y"가 되면(앱에서 설정 완료) 멈춥니다.
  // 사용자가 H.Point 앱으로 넘어가 이 웹뷰가 뒤에 있어도 타이머는 계속 돕니다. (브라우저가 뒤 탭의 타이머를 늦출 수는 있습니다)
  useEffect(() => {
    let isRequesting = false;
    let isStopped = false;

    // 이전 요청이 끝나기 전에는 다음 요청을 보내지 않습니다. 서버가 느릴 때 요청이 쌓이는 것을 막습니다.
    // refetch 는 실패해도 예외를 던지지 않아서, 한 번 실패해도 다음 주기에 다시 묻습니다.
    async function checkAutoChargeYn() {
      if (isRequesting || isStopped) {
        return;
      }

      isRequesting = true;

      try {
        const refetchResult = await refetchAutoChargeYn();

        if (refetchResult.data === "Y") {
          isStopped = true;
          clearInterval(timerId);
        }
      } finally {
        isRequesting = false;
      }
    }

    const timerId = setInterval(checkAutoChargeYn, AUTO_CHARGE_POLLING_INTERVAL_MS);

    // 첫 확인은 2초를 기다리지 않고 바로 합니다.
    void checkAutoChargeYn();

    // 화면을 떠나면 타이머를 반드시 정리합니다. (개발 모드는 effect 를 두 번 실행하므로 정리가 없으면 타이머가 두 개 돕니다)
    return () => {
      isStopped = true;
      clearInterval(timerId);
    };
  }, [refetchAutoChargeYn]);

  // 폴링 결과가 "Y"로 바뀌면 한 번만 결과를 보냅니다.
  useEffect(() => {
    if (autoChargeYn !== "Y" || hasSentResultRef.current) {
      return;
    }

    hasSentResultRef.current = true;
    sendAutoChargeSettingSuccess();
  }, [autoChargeYn]);

  return (
    <HpointWebviewFrame>
      <button
        type="button"
        onClick={handleClose}
        aria-label="닫기"
        className="-mt-12 ml-auto h-8 w-8 text-2xl leading-none text-zinc-500"
      >
        ×
      </button>

      {deviceKind === "pc" && <AutoPayInvitePcView />}
      {deviceKind === "mobile" && <AutoPayInviteMobileView />}

      {sendFailNotice && <p className="mt-auto pt-6 text-center text-xs text-red-500">{sendFailNotice}</p>}
      <p className={`${sendFailNotice ? "mt-2" : "mt-auto pt-10"} text-center text-xs text-zinc-400`}>
        앱에서 설정을 완료하면 이 화면은 자동으로 닫혀요.
      </p>
    </HpointWebviewFrame>
  );
}
