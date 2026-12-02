// 지금 화면을 더 진행할 수 없을 때 화면을 벗어나는 함수입니다.
import { MAIN_HOST_URL } from "@/lib/app-hosts";

// 팝업/새 탭으로 열린 화면이면 현재 창을 닫고, 그냥 페이지 이동으로 들어온 화면이면 대표 호스트로 보냅니다.
//  - 팝업/새 탭 판단: 나를 열어 준 창(window.opener)이 있는지
//  - 대표 호스트 이동은 replace 라서, 뒤로 가기로 이 화면에 다시 돌아오지 않습니다.
// 제휴사에 결과 메시지(postMessage)는 보내지 않습니다. 결과까지 알려야 하면 partner-message.ts 의 sendResultAndClose 를 씁니다.
export function closePopupOrGoToMainHost(): void {
  if (window.opener) {
    window.close();
    return;
  }

  window.location.replace(MAIN_HOST_URL);
}
