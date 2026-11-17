# H.Point 결과 전달 인터페이스 (계열사 전달용 초안)

H.Point 화면(계좌등록, 충전, 자동충전 설정)이 끝나면 결과를 계열사 주문서(또는 앱)로 전달합니다.
아래 **전제 조건**을 지켜야 결과를 받을 수 있고, **payload 형식**은 협의 후 확정하려는 초안입니다.

## 1. 전제 조건 (웹: PC 팝업 / 모바일 새 탭)

1. H.Point 화면은 반드시 `window.open()`으로 여세요.
   - `noopener`, `rel="noopener"`가 붙은 링크, 같은 창 이동(`location.href`)으로 열면 결과를 받을 수 없습니다.
   - PC는 500x700 팝업, 모바일은 새 탭 또는 앱 웹뷰로 여는 것을 기준으로 합니다.
2. 주소에 `ptcoOrigin`(계열사 주문서의 origin = 프로토콜+호스트+포트, URL 인코딩)을 붙여 주세요.
   - 예: `https://H.Point도메인/pay/registerAccount?ptcoOrigin=https%3A%2F%2Fpartner.example.com`
   - H.Point는 이 값을 결과 전송 대상(`targetOrigin`)으로 씁니다. 없으면 `*`로 전송됩니다.
3. **주문서 페이지의 응답 헤더에 `Cross-Origin-Opener-Policy: same-origin`이 있으면 안 됩니다.**
   - 이 헤더가 있으면 팝업의 `window.opener`가 끊겨 결과가 전달되지 않습니다.
   - 헤더를 쓰지 않거나, 팝업과의 연결을 유지하는 `same-origin-allow-popups`를 사용해 주세요.
4. 결과를 받을 때 `event.origin`이 H.Point 도메인인지 반드시 확인해 주세요.

## 2. 전달 방식

H.Point는 아래 순서로 한 가지 방식으로만 전달합니다. (`sendResultAndClose(payload)`)

| 환경 | 전달 방법 | 받는 쪽 |
|---|---|---|
| Android 앱 웹뷰 | `window.hpRechargePay.postResult(JSON 문자열)` | 앱이 `hpRechargePay` 브릿지를 제공하고 문자열을 JSON으로 파싱. 화면 종료는 앱이 처리 |
| iOS 앱 웹뷰 | `window.webkit.messageHandlers.hpRechargePay.postMessage(payload 객체)` | 앱이 `hpRechargePay` 핸들러를 제공. 화면 종료는 앱이 처리 |
| 웹 브라우저(팝업/새 탭) | `window.opener.postMessage(payload 객체, ptcoOrigin)` 후 `window.close()` | 주문서가 `message` 이벤트로 수신 |

웹 수신 예:

```js
window.addEventListener("message", (event) => {
  if (event.origin !== "https://H.Point도메인") return; // 보낸 곳 확인 필수
  const { event: eventName, status, resultCode } = event.data;
  // eventName/status 로 분기
});
```

## 3. payload 형식

```json
{ "event": "rechargePay", "status": "SUCCESS", "resultCode": "0000" }
```

- `event`: 계좌등록 `registerAccount` | 충전결제 `rechargePay` | 자동충전 설정 `autoChargeSetting`
  - `autoChargeSetting` 은 가이드에서 확인되지 않은 H.Point 쪽 임의의 이름입니다. 계열사와 약속된 이름이 있으면 알려 주세요.
- `status`: `SUCCESS` | `FAIL` | `CANCEL`
- `resultCode`: `SUCCESS` "0000" | `FAIL` "9000" | `CANCEL` "4000"

| 화면 / 시점 | event | status | resultCode |
|---|---|---|---|
| 충전계좌 관리 [확인] | `registerAccount` | `SUCCESS` | `0000` |
| 충전계좌 관리 [확인] (토스 계좌 인증 실패/취소로 돌아온 상태) | `registerAccount` | `FAIL` | `9000` |
| 충전계좌 관리 닫기(X) | `registerAccount` | `CANCEL` | `4000` |
| 충전 화면 / 충전 인증 화면 닫기(X) | `rechargePay` | `CANCEL` | `4000` |
| 충전 실패 화면 [닫기] | `rechargePay` | `FAIL` | `9000` |
| 충전 완료 [확인] | `rechargePay` | `SUCCESS` | `0000` |
| 자동충전 설정 완료(앱에서 설정 후 감지) | `autoChargeSetting` | `SUCCESS` | `0000` |
| 자동충전 설정 화면 닫기(X) | `autoChargeSetting` | `CANCEL` | `4000` |

- 인증 만료나 서버 오류처럼 화면에서 다시 시도할 수 있는 상황은 메시지를 보내지 않고, 사용자가 닫기(X/[닫기])를 눌렀을 때만 보냅니다.
- 사용자가 브라우저 창의 닫기 버튼으로 직접 닫으면 아무 메시지도 가지 않습니다. 이 경우도 처리해 주세요.
