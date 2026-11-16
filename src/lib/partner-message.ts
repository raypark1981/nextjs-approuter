// H.Point 화면이 작업 결과(계좌등록/충전/자동충전 설정)를 제휴사 주문서(또는 앱)에 알리는 함수 모음입니다.
// 연동 가이드의 sendResultAndClose(payload) 를 그대로 옮겼습니다. 자세한 설명은 docs/postmessage-guide.md 를 참고하세요.
//
// 제휴사 쪽 사본은 nextjs-sample 의 lib/hpointMessage.ts (받는 쪽). 두 사이트는 별도 프로젝트라 코드를 공유할 수 없어서,
// payload 모양(action/result/data)을 양쪽에 각각 적어 둡니다.

// 지금 이 프로젝트가 보내는 결과 메시지 전체 목록입니다. (전부 임의로 정한 값 - 아래 TODO 참고)
//
//   화면                         시점                                      action             result    data
//   /pay/registerAccount         [확인] (토스 인증 성공/기본)                registerAccount    SUCCESS   linkedAccount: { bankName, acntNoLast4 }
//                                [확인] (토스 인증 실패/취소로 돌아온 상태)   registerAccount    FAIL      -
//                                우측 상단 X                               registerAccount    CANCEL    -
//   /pay/rechargePay             우측 상단 X                               recharge           CANCEL    -
//   /pay/rechargeAuth            우측 상단 X                               recharge           CANCEL    -
//                                충전 실패 화면의 [닫기]                    recharge           FAIL      -
//   /pay/rechargePay/complete    [확인]                                   recharge           SUCCESS   chargeAmount
//   /etc/autoPay-invite          폴링 결과 AUTO_CHRG_YN = Y                 autoChargeSetting  SUCCESS   autoChrgYn: "Y"
//                                우측 상단 X                               autoChargeSetting  CANCEL    -
//
// 새 메시지를 추가할 때는 이 파일(타입/목록)과 sendResultAndClose 를 부르는 화면만 고치면 됩니다.
// 브라우저 창의 닫기 버튼으로 직접 닫으면 아무 메시지도 가지 않습니다.

// 작업 결과 payload. sendResultAndClose(payload) 로 제휴사/앱에 그대로 전달됩니다. (봉투 없음)
// 임시 확인 TODO 이 타입의 action / result / data 는 전부 연동 가이드에서 확인된 값이 아니라 임의로 정한 값입니다.
// (가이드에서 확인된 것은 "결과값을 payload 로 sendResultAndClose 에 넘긴다"는 것뿐입니다) 계열사와 약속된 형식을 확인하면 맞춰야 합니다.
export interface HpointResultPayload {
  action: "registerAccount" | "recharge" | "autoChargeSetting";
  result: "SUCCESS" | "CANCEL" | "FAIL";
  data?: Record<string, unknown>;
}

// 결과를 보낼 곳이 없을 때(sendResultAndClose 가 "NONE"을 돌려줄 때) 화면에 보여주는 안내 문구.
export const NO_RECEIVER_NOTICE =
  "이 창을 열어 준 제휴사 화면(window.opener)이 없어요. 제휴사 화면에서 팝업/새 탭으로 열어야 해요.";

// 앱(Android/iOS)이 웹뷰에 심어 주는 브릿지. 연동 가이드의 sendResultAndClose 가 앱 환경을 알아보는 데 씁니다.
declare global {
  interface Window {
    hpRechargePay?: { postResult?: (jsonStr: string) => void };
    webkit?: { messageHandlers?: { hpRechargePay?: { postMessage: (payload: unknown) => void } } };
  }
}

// 결과를 어디로 전달했는지. NONE 은 전달할 곳이 없었다는 뜻입니다. (직접 접속 등)
export type ResultSendChannel = "ANDROID" | "IOS" | "OPENER" | "NONE";

// 연동 가이드의 sendResultAndClose(payload) 를 그대로 옮긴 함수입니다. 계열사 인터페이스가 이미 정해져 있어서 가이드와 같게 동작해야 합니다.
//  1. Android 브릿지가 있으면 → JSON 문자열만 전달 (창 닫기는 네이티브가 담당)
//  2. iOS 브릿지가 있으면    → payload 만 전달        (창 닫기는 네이티브가 담당)
//  3. 그 밖의 일반 웹 브라우저(새 창/팝업)면 → window.opener 에 payload 를 그대로 postMessage 한 뒤 window.close()
//     targetOrigin 은 URL 의 ptcoOrigin(없으면 "*"). window.opener 가 없어도 window.close() 는 부릅니다.
// 반환값은 가이드에는 없는 참고용입니다. 화면이 NONE 일 때 안내 문구를 띄우는 데 씁니다.
// (window.close()는 스크립트로 연 팝업/탭에서만 동작합니다)
export function sendResultAndClose(payload: HpointResultPayload): ResultSendChannel {
  const jsonStr = JSON.stringify(payload);

  // 1. Android 브릿지가 있는 경우 -> 데이터만 전달 (종료는 네이티브가 담당)
  if (window.hpRechargePay && typeof window.hpRechargePay.postResult === "function") {
    window.hpRechargePay.postResult(jsonStr);
    return "ANDROID";
  }

  // 2. iOS 브릿지가 있는 경우 -> 데이터만 전달 (종료는 네이티브가 담당)
  if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.hpRechargePay) {
    window.webkit.messageHandlers.hpRechargePay.postMessage(payload);
    return "IOS";
  }

  // 3. 브릿지가 없는 일반 웹 브라우저(새창/팝업) 환경인 경우 -> window.close() 호출
  let sendChannel: ResultSendChannel = "NONE";

  if (window.opener) {
    // url 파라미터에서 넘겨받은 부모 도메인 추출
    const urlParams = new URLSearchParams(window.location.search);
    const ptcoOrigin = urlParams.get("ptcoOrigin");

    // 계열사 도메인으로 지정
    const targetOrigin = ptcoOrigin ? decodeURIComponent(ptcoOrigin) : "*";

    window.opener.postMessage(payload, targetOrigin);
    sendChannel = "OPENER";
  }

  window.close();
  return sendChannel;
}
