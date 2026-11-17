// H.Point 화면이 작업 결과(계좌등록/충전결제/자동충전 설정)를 제휴사 주문서(또는 앱)에 알리는 함수 모음입니다.
// 연동 가이드의 sendResultAndClose(payload) 를 그대로 옮겼습니다. 자세한 설명은 docs/postmessage-guide.md 를 참고하세요.
//
// 제휴사 쪽 사본은 nextjs-sample 의 lib/hpointMessage.ts (받는 쪽). 두 사이트는 별도 프로젝트라 코드를 공유할 수 없어서,
// payload 모양을 양쪽에 각각 적어 둡니다.

// 지금 이 프로젝트가 보내는 결과 메시지 전체 목록입니다.
//
// 모두 가이드 형식 { event, status, resultCode } 입니다. (연동 가이드 4번 "계좌등록/충전결제 완료 이후"의 리턴 데이터)
// event 이름 중 autoChargeSetting 만 가이드에 없어서 임의로 정한 값입니다.
//   화면                         시점                                      event              status    resultCode
//   /pay/registerAccount         [확인] (토스 인증 성공/기본)                registerAccount    SUCCESS   0000
//                                [확인] (토스 인증 실패/취소로 돌아온 상태)   registerAccount    FAIL      9000
//                                우측 상단 X                               registerAccount    CANCEL    4000
//   /pay/rechargePay             우측 상단 X                               rechargePay        CANCEL    4000
//   /pay/rechargeAuth            우측 상단 X                               rechargePay        CANCEL    4000
//                                충전 실패 화면의 [닫기]                    rechargePay        FAIL      9000
//   /pay/rechargePay/complete    [확인]                                   rechargePay        SUCCESS   0000
//   /etc/autoPay-invite          폴링 결과 AUTO_CHRG_YN = Y                 autoChargeSetting  SUCCESS   0000
//                                우측 상단 X                               autoChargeSetting  CANCEL    4000
//
// 어느 화면/시점에 FAIL/CANCEL 을 보내는지는 임의로 정했습니다. (부가 데이터는 가이드 형식에 없어서 싣지 않습니다)
//
// 새 메시지를 추가할 때는 이 파일(타입/목록)과 sendResultAndClose 를 부르는 화면만 고치면 됩니다.
// 브라우저 창의 닫기 버튼으로 직접 닫으면 아무 메시지도 가지 않습니다.

// 작업 결과 payload. 연동 가이드가 정한 형식 그대로입니다. (event: 계좌등록 registerAccount | 충전결제 rechargePay)
// 임시 확인 TODO autoChargeSetting(자동충전 설정)은 가이드에서 확인된 event 이름이 아니라 임의로 정한 값입니다. 계열사와 약속된 이름이 있으면 맞춰야 합니다.
export interface HpointResultPayload {
  event: "registerAccount" | "rechargePay" | "autoChargeSetting";
  status: "SUCCESS" | "FAIL" | "CANCEL";
  resultCode: "0000" | "9000" | "4000"; // SUCCESS "0000" | FAIL "9000" | CANCEL "4000"
}

// status 에 짝이 되는 resultCode. 둘이 어긋나지 않게 buildResultPayload 로만 payload 를 만듭니다.
const RESULT_CODE_BY_STATUS: Record<HpointResultPayload["status"], HpointResultPayload["resultCode"]> = {
  SUCCESS: "0000",
  FAIL: "9000",
  CANCEL: "4000",
};

export function buildResultPayload(
  event: HpointResultPayload["event"],
  status: HpointResultPayload["status"],
): HpointResultPayload {
  return { event, status, resultCode: RESULT_CODE_BY_STATUS[status] };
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
