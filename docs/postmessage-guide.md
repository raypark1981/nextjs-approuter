# postMessage 학습 가이드 (3000 ↔ 3001)

`localhost:3000`(H.Point, 이 프로젝트)과 `localhost:3001`(제휴사, `nextjs-sample`)은 서로 **다른 사이트**입니다.
이 두 사이트가 `window.postMessage`로 대화하는 규칙과, 직접 눌러 보면서 익히는 방법을 정리했습니다.

## 1. 한 줄 요약

> 다른 사이트의 창은 직접 만질 수 없다. 대신 `postMessage`로 **메시지를 보내 두면**, 받는 쪽이 **누가 보냈는지(origin)를 확인하고** 처리한다.

## 2. 왜 필요한가

브라우저는 **origin이 다른 창끼리는 서로의 화면, 변수, 쿠키를 읽거나 바꾸지 못하게** 막습니다. (동일 출처 정책)

- origin = **프로토콜 + 호스트 + 포트**. 경로는 포함하지 않는다.
- `http://localhost:3000` 과 `http://localhost:3001` 은 포트가 달라서 **다른 origin**이다.
- `http://localhost:3001` 과 `http://127.0.0.1:3001` 도 호스트가 달라서 **다른 origin**이다.

그런데 제휴사 주문서가 H.Point 화면을 팝업으로 띄운 뒤, H.Point가 "계좌 등록이 끝났어요"를 알려줘야 합니다.
이럴 때 브라우저가 **다른 origin끼리도 허용하는 거의 유일한 통로**가 `postMessage`입니다.

## 3. 기본 문법

**보내기** — `받는창.postMessage(메시지, 받는창의 origin)`

```ts
window.opener.postMessage({ event: "registerAccount", status: "SUCCESS", resultCode: "0000" }, "http://localhost:3001");
//                         ↑ 보낼 내용(객체 OK)                               ↑ targetOrigin: 받는 창의 origin. 정확히 적어야 한다
```

**받기** — `window`에 `message` 이벤트 리스너를 단다

```ts
window.addEventListener("message", (event) => {
  event.origin; // 보낸 창의 origin. 브라우저가 채워 줘서 보내는 쪽이 속일 수 없다
  event.source; // 보낸 창 (여기로 답장을 보낼 수 있다)
  event.data;   // 보낸 내용
});
```

### 상대 창의 참조는 어디서 얻나

| 상황 | 참조 얻는 방법 |
|---|---|
| 내가 `window.open()`으로 연 팝업/탭 | `window.open()`이 돌려주는 값 |
| 나를 `window.open()`으로 열어 준 창 | `window.opener` |
| 내가 `<iframe>`을 품고 있음 | `iframe.contentWindow` |
| 내가 `<iframe>` 안에 있음 | `window.parent` |
| 메시지를 받은 뒤 답장 | `event.source` |

## 4. 지켜야 할 규칙

| # | 규칙 | 이유 |
|---|---|---|
| 1 | **보낼 때 `targetOrigin`을 정확히 적는다. 가능하면 `"*"`는 쓰지 않는다** | 그 origin이 아닌 창으로는 메시지가 아예 전달되지 않는다. `"*"`면 누가 받든 전달되니 민감한 값이 새 나갈 수 있다. (연동 가이드의 `sendResultAndClose`는 `ptcoOrigin`이 없으면 `"*"`로 보내게 되어 있어 결과 전달은 가이드를 따랐다) |
| 2 | **받을 때 `event.origin`부터 검사한다** | 아무 사이트나 우리 창에 메시지를 보낼 수 있다. 허용 목록에 없는 origin은 무시한다 (제휴사 몫) |
| 3 | **`event.data` 모양도 검증한다** | origin이 맞아도 내용이 약속과 다를 수 있다. 같은 창에는 개발도구/확장 프로그램 메시지도 온다 |
| 4 | **`ptcoOrigin` 같은 URL 파라미터를 그대로 믿지 않는다** | URL은 누구나 바꿔서 열 수 있다. (가이드대로면 H.Point 쪽은 대조하지 않는다. 필요하면 서버에 등록한 origin과 대조 — 10번 참고) |
| 5 | **리스너는 화면을 떠날 때 반드시 `removeEventListener` 한다** | 안 떼면 같은 메시지를 여러 번 처리하게 된다 |
| 6 | **함수는 보낼 수 없다** | 메시지는 복사(structured clone)되어 전달된다. 객체/배열/문자열/숫자 등만 가능 |
| 7 | **`postMessage`는 비동기다** | 보내자마자 상대가 처리했다고 가정하지 않는다. 필요하면 답장(ACK)을 받는다 |

## 5. 이 프로젝트의 결과 메시지

연동 가이드의 `sendResultAndClose(payload)` 를 **가이드 코드 그대로** 옮겼습니다. (`src/lib/partner-message.ts`)
계열사 인터페이스가 이미 나와 있어서 우리 마음대로 봉투를 씌우지 않고, payload 를 그대로 보냅니다.

| 순서 | 환경 | 동작 |
|---|---|---|
| 1 | Android 브릿지 있음 (`window.hpRechargePay.postResult`) | `postResult(JSON.stringify(payload))` 후 return. 종료는 네이티브가 담당 |
| 2 | iOS 브릿지 있음 (`window.webkit.messageHandlers.hpRechargePay`) | `postMessage(payload)` 후 return. 종료는 네이티브가 담당 |
| 3 | 일반 웹 브라우저(새 창/팝업) | `window.opener.postMessage(payload, targetOrigin)` 후 `window.close()`. `targetOrigin` 은 URL 의 `ptcoOrigin`(없으면 `"*"`). `window.opener` 가 없어도 `window.close()` 는 부른다 |

payload 예 (계좌 관리 [확인] 버튼이 보내는 값. 이 객체 그대로 도착):

```json
{ "event": "registerAccount", "status": "SUCCESS", "resultCode": "0000" }
```

payload 모양은 연동 가이드가 정한 형식입니다. `event` 는 `registerAccount`(계좌등록) / `rechargePay`(충전결제), `status` 는 `SUCCESS` / `FAIL` / `CANCEL`,
`resultCode` 는 각각 `"0000"` / `"9000"` / `"4000"` 입니다.
자동충전 설정은 같은 형식에 `event: "autoChargeSetting"` 을 씁니다. 이 event 이름만 가이드에서 확인되지 않은 임의의 값입니다. 계열사와 약속된 이름이 있으면 맞춰야 합니다.

두 사이트는 별도 프로젝트라 코드를 공유할 수 없어서, **payload 모양을 양쪽에 각각 적어 뒀습니다.**

## 6. 흐름

```
 제휴사 /order (3001)                              H.Point 화면 (3000)
 ─────────────────                                ──────────────────────
 [연동계좌] 클릭
   window.open(".../pay/registerAccount
     ?...&ptcoOrigin=http://localhost:3001") ────▶  화면이 뜸 (window.opener = 제휴사 창)
                                                    ...사용자가 [확인] 클릭
                                                    ptcoOrigin(없으면 "*")으로 targetOrigin 결정
   ◀──── window.opener.postMessage({event, status, resultCode}, "http://localhost:3001")
   message 이벤트 도착
   event.origin === H.Point 인지 확인 ✔
   주문서를 자동충전 ON으로 갱신                      window.close()  (팝업 닫힘)
```

## 7. 코드 위치

| 하는 일 | 3000 (nextjs-approuter) | 3001 (nextjs-sample) |
|---|---|---|
| 결과 payload 모양 + 보내기 | `src/lib/partner-message.ts` (`sendResultAndClose`) | `lib/hpointMessage.ts` (받는 쪽 사본, `parseHpointResult`) |
| 결과를 보내는 화면 | `src/app/pay/registerAccount/page.tsx` ⑦ [확인], `src/app/pay/rechargePay/complete/page.tsx` [확인], `src/app/etc/autoPay-invite/page.tsx` (폴링 후 `Y`) | - |
| 결과를 받는 쪽 | - | `components/order/PostMessagePanel.tsx`(수신 로그), `pages/order/index.tsx`의 `handleHpointResult` |

## 8. 직접 해보기

두 서버(3000, 3001)를 띄운 상태에서 `http://localhost:3001/order` 를 사용합니다. 맨 아래 **H.Point 결과 수신 로그** 패널에 받은 메시지가 찍힙니다.

| # | 해볼 것 | 기대 결과 |
|---|---|---|
| 1 | 주문서를 3·4번(자동충전 ON)으로 → [연동계좌] → 팝업에서 [확인] | 팝업이 닫히고 3001 로그에 `작업 결과 registerAccount/SUCCESS (0000)` 가 찍힌다 |
| 2 | 주문서 1·2번 상태에서 [자동충전 설정 하러 가기] → 팝업 | 팝업이 `/etc/autoPay-invite` 로 열린다. 앱에서 설정이 끝나(`AUTO_CHRG_YN=Y`) 폴링이 감지하면 `autoChargeSetting/SUCCESS (0000)` 를 보내고 닫힌다 |
| 3 | `/pay/registerAccount`를 **주소창으로 직접** 열어서 [확인] | 창이 안 닫히고 "window.opener가 없어요" 안내가 뜬다 (팝업이 아니라서 보낼 곳이 없다) |

## 9. 자주 겪는 문제

| 증상 | 원인 / 해결 |
|---|---|
| 메시지가 안 온다 | `targetOrigin`이 받는 창의 origin과 다르다. (콘솔 경고는 **받는 창**에 남는다) 포트, `http`/`https`, `localhost`/`127.0.0.1` 확인 |
| `window.opener`가 `null` | 팝업이 아니라 직접 접속했거나, `noopener`로 열었다. `<a target="_blank">` 링크는 기본이 `noopener`라서 `window.open()`으로 열어야 한다 |
| 팝업이 안 열린다 | 브라우저 팝업 차단. **사용자 클릭 이벤트 안에서** `window.open()`을 호출해야 한다 |
| 같은 메시지가 두 번 처리된다 | 리스너를 떼지 않았거나, 개발 모드의 React StrictMode가 effect를 두 번 실행해서 리스너가 중복 등록됐다. cleanup에서 `removeEventListener` |
| 내 메시지가 이상한 것과 섞여 온다 | 개발도구/확장 프로그램도 같은 `message` 이벤트를 쓴다. `event.origin` 검사와 `event`/`status` 모양 검증으로 걸러낸다 |

## 10. 아직 안 한 것 / 알아 둘 것

- **`ptcoOrigin` 검증**: 가이드대로 H.Point 쪽은 `ptcoOrigin` 을 그대로 쓰고(없으면 `"*"`) 허용 목록과 대조하지 않는다. 결과 payload 에 민감한 값이 있어서 엄격히 하려면, 코드에 상수로 박지 말고 참여사ID(`ptcdId`/`ptcoChId`)별로 서버에 등록해 둔 origin 을 조회해 대조한다. 가이드에 없는 동작이라 계열사와 합의가 필요하다.
- **앱 웹뷰**: 앱(Android/iOS)은 브릿지(`hpRechargePay`)로 결과를 받는다. 이 프로토타입은 브릿지 분기만 가이드대로 만들었고, 실제 앱 연동은 확인하지 못했다.
- **iframe**: 팝업 대신 `<iframe>`으로 띄우는 경우에도 같은 방식이다. `window.opener` 대신 `window.parent`로 보내고, `iframe.contentWindow`로 받는다.
- **더 엄격하게**: `event.origin`에 더해 `event.source`가 우리가 연 창(팝업 참조)과 같은지까지 확인하면 더 안전하다.
