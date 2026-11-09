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
popup.postMessage({ type: "LAB_PING" }, "http://localhost:3000");
//                  ↑ 보낼 내용(객체 OK)    ↑ targetOrigin: 받는 창의 origin. 정확히 적어야 한다
```

**받기** — `window`에 `message` 이벤트 리스너를 단다

```ts
window.addEventListener("message", (event) => {
  event.origin; // 보낸 창의 origin. 브라우저가 채워 줘서 보내는 쪽이 속일 수 없다
  event.source; // 보낸 창 (여기로 답장을 보낼 수 있다)
  event.data;   // 보낸 내용
});
```

**답장** — 받은 창이 `event.source`와 `event.origin`을 그대로 쓴다

```ts
event.source.postMessage({ type: "LAB_PONG" }, event.origin);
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
| 1 | **보낼 때 `targetOrigin`을 정확히 적는다. `"*"`는 쓰지 않는다** | 그 origin이 아닌 창으로는 메시지가 아예 전달되지 않는다. `"*"`면 누가 받든 전달되니 민감한 값이 새 나갈 수 있다 |
| 2 | **받을 때 `event.origin`부터 검사한다** | 아무 사이트나 우리 창에 메시지를 보낼 수 있다. 허용 목록에 없는 origin은 무시한다 |
| 3 | **`event.data` 모양도 검증한다** | origin이 맞아도 내용이 약속과 다를 수 있다. 같은 창에는 개발도구/확장 프로그램 메시지도 온다 |
| 4 | **`ptcoOrigin` 같은 URL 파라미터를 그대로 믿지 않는다** | URL은 누구나 바꿔서 열 수 있다. 미리 등록한 허용 목록과 대조한다 |
| 5 | **리스너는 화면을 떠날 때 반드시 `removeEventListener` 한다** | 안 떼면 같은 메시지를 여러 번 처리하게 된다 |
| 6 | **함수는 보낼 수 없다** | 메시지는 복사(structured clone)되어 전달된다. 객체/배열/문자열/숫자 등만 가능 |
| 7 | **`postMessage`는 비동기다** | 보내자마자 상대가 처리했다고 가정하지 않는다. 필요하면 답장(ACK)을 받는다 |

## 5. 이 프로젝트의 메시지 규칙

같은 창에는 다른 메시지도 날아오므로, **봉투**에 이름표를 붙여서 우리 메시지인지 구분합니다.

```json
{ "channel": "hpoint-partner", "version": 1, "type": "HPOINT_RESULT", "payload": { } }
```

| type | 방향 | 용도 |
|---|---|---|
| `HPOINT_RESULT` | H.Point → 제휴사 | 작업(계좌등록 등)이 끝났다는 결과. 연동 가이드의 `sendResultAndClose(payload)` |
| `LAB_PING` | 양방향 | 실험용. 받으면 `LAB_PONG`으로 답장 |
| `LAB_PONG` | 양방향 | 실험용 답장 |

`HPOINT_RESULT`의 `payload` 예 (계좌 관리 [확인] 버튼이 보내는 값):

```json
{ "action": "registerAccount", "result": "SUCCESS",
  "data": { "linkedAccount": { "bankName": "우리은행", "acntNoLast4": "7392" } } }
```

두 사이트는 별도 프로젝트라 코드를 공유할 수 없어서, **같은 규칙을 양쪽에 각각 적어 뒀습니다.**
(봉투 모양이 다르면 서로 못 알아듣는다)

## 6. 흐름

**실제 흐름 — 연동 가이드의 "결과 전달 후 창 닫기"**

```
 제휴사 /order (3001)                              H.Point 계좌 관리 (3000)
 ─────────────────                                ──────────────────────
 [연동계좌] 클릭
   window.open(".../pay/registerAccount
     ?...&ptcoOrigin=http://localhost:3001") ────▶  화면이 뜸 (window.opener = 제휴사 창)
                                                    ...사용자가 [확인] 클릭
                                                    ptcoOrigin이 허용 목록에 있는지 확인
   ◀──── window.opener.postMessage(HPOINT_RESULT, "http://localhost:3001")
   message 이벤트 도착
   event.origin === H.Point 인지 확인 ✔
   주문서를 자동충전 ON으로 갱신                      window.close()  (팝업 닫힘)
```

**실험 흐름 — PING / PONG**

```
 제휴사 /order (3001)                              H.Point 실험 화면 (3000)
 [H.Point 실험 팝업 열기] ───window.open──────────▶  화면이 뜸
 [LAB_PING 보내기]  ──popup.postMessage(PING, "http://localhost:3000")──▶  수신 (origin 검사 ✔)
   ◀──────────────  event.source.postMessage(PONG, event.origin) ──────  자동 답장
 수신 로그에 LAB_PONG
```

## 7. 코드 위치

| 하는 일 | 3000 (nextjs-approuter) | 3001 (nextjs-sample) |
|---|---|---|
| 메시지 규칙 (봉투, 타입, 허용 origin, 검증) | `src/lib/partner-message.ts` | `lib/hpointMessage.ts` |
| 실험 화면 | `src/app/etc/postmessage-lab/page.tsx` | `components/order/PostMessagePanel.tsx` (주문서 `/order` 아래에 붙음) |
| 실제 흐름 (보내는 쪽) | `src/app/pay/registerAccount/page.tsx`의 ⑦ [확인] | - |
| 실제 흐름 (받는 쪽) | - | `pages/order/index.tsx`의 `handleHpointResult` |
| 허용 origin | `ALLOWED_PARTNER_ORIGINS` (`http://localhost:3001`) | `HPOINT_ORIGIN` (`config/env.ts`의 `HPOINT_BASE_URL`에서 계산) |

## 8. 직접 해보기

두 서버(3000, 3001)를 띄운 상태에서 `http://localhost:3001/order` 맨 아래 **postMessage 실험** 패널을 사용합니다.

| # | 해볼 것 | 기대 결과 |
|---|---|---|
| 1 | [H.Point 실험 팝업 열기] → [LAB_PING 보내기] | 3001 로그: 송신 `LAB_PING` → 수신 `LAB_PONG`. 팝업 로그: 수신 `LAB_PING (보낸 곳: http://localhost:3001)` + 송신 `LAB_PONG 자동 답장`. **받은 쪽이 `event.origin`으로 보낸 곳을 알고, `event.source`로 답장**한다 |
| 2 | [targetOrigin 틀리게 보내기] | 팝업 로그에 **아무것도 안 뜬다**. 에러도 안 던져지고 조용히 버려진다. 경고는 **받는 창(팝업)의 브라우저 콘솔**에 남는다 (`target origin provided ... does not match the recipient window's origin`) |
| 3 | 팝업에서 [opener에게 LAB_PING 보내기] | 3001 로그에 수신 `LAB_PING (보낸 곳: http://localhost:3000)`. 방향이 반대여도 규칙은 같다 |
| 4 | 팝업에서 [targetOrigin을 일부러 틀리게 보내기] | 3001 로그에 아무것도 안 뜬다 |
| 5 | 팝업에서 [결과 보내고 창 닫기] (주문서가 1·2번 상태일 때) | 팝업이 닫히고, 3001 로그에 수신 `HPOINT_RESULT`, 주문서가 **자동충전 ON**으로 바뀐다 |
| 6 | **실제 버튼**: 주문서를 3·4번(자동충전 ON)으로 → [연동계좌] → 팝업에서 [확인] | 팝업이 닫히고 3001 로그에 `registerAccount / SUCCESS / 우리은행 7392` 결과가 찍힌다 |
| 7 | `/pay/registerAccount`를 **주소창으로 직접** 열어서 [확인] | 창이 안 닫히고 "window.opener가 없어요" 안내가 뜬다 (팝업이 아니라서 보낼 곳이 없다) |
| 8 | **다른 origin**: `http://127.0.0.1:3001/order`로 열어서 팝업 → 팝업 상단이 "허용 안 됨"으로 표시 → 3001의 [LAB_PING 보내기] | 팝업 로그에 `허용되지 않은 origin이라 무시했어요: http://127.0.0.1:3001` (차단 표시) + PONG 답장 **없음**. 같은 `3001`이어도 호스트가 다르면 다른 origin이라 막힌다 |

## 9. 자주 겪는 문제

| 증상 | 원인 / 해결 |
|---|---|
| 메시지가 안 온다 | `targetOrigin`이 받는 창의 origin과 다르다. (콘솔 경고는 **받는 창**에 남는다) 포트, `http`/`https`, `localhost`/`127.0.0.1` 확인 |
| `window.opener`가 `null` | 팝업이 아니라 직접 접속했거나, `noopener`로 열었다. `<a target="_blank">` 링크는 기본이 `noopener`라서 `window.open()`으로 열어야 한다 |
| 팝업이 안 열린다 | 브라우저 팝업 차단. **사용자 클릭 이벤트 안에서** `window.open()`을 호출해야 한다 |
| 같은 메시지가 두 번 처리된다 | 리스너를 떼지 않았거나, 개발 모드의 React StrictMode가 effect를 두 번 실행해서 리스너가 중복 등록됐다. cleanup에서 `removeEventListener` |
| 내 메시지가 이상한 것과 섞여 온다 | 개발도구/확장 프로그램도 같은 `message` 이벤트를 쓴다. `channel` 이름표로 걸러낸다 |

## 10. 아직 안 한 것 / 알아 둘 것

- **연동 가이드의 `ptcoOrigin` 허용 목록**: 지금은 코드에 `http://localhost:3001` 하나만 적어 뒀다. 실제로는 참여사ID별로 서버에 등록한 origin을 조회해서 대조해야 한다.
- **결과를 보내는 곳**: 계좌 관리 [확인]만 연결했다. 충전 화면(`/pay/rechargePay`)의 완료, 자동충전 설정(`/etc/autoPay-invite`)의 성공(폴링 후)은 아직 안 보낸다. (충전 후의 인증 단계 자체가 아직 없음)
- **앱 웹뷰**: 가이드상 앱에서는 새 웹뷰 화면으로 띄우고, 앱은 `window.opener`가 없다. 앱에서의 결과 전달 방식(네이티브 브릿지 등)은 가이드에 없어서 확인이 필요하다.
- **iframe**: 팝업 대신 `<iframe>`으로 띄우는 경우에도 같은 방식이다. `window.opener` 대신 `window.parent`로 보내고, `iframe.contentWindow`로 받는다.
- **더 엄격하게**: `event.origin`에 더해 `event.source`가 우리가 연 창(팝업 참조)과 같은지까지 확인하면 더 안전하다. (이 예제는 origin + 데이터 모양 검증까지)

## 11. 검증

진짜 Chromium(headless)으로 두 사이트를 띄워 위 실험 1~8을 자동으로 돌려 22개 항목을 확인했다. (팝업 열기, 양방향 송수신, 답장, 틀린 targetOrigin, 결과 전달 후 창 닫힘과 주문서 갱신, 실제 [확인] 버튼, 직접 접속, 다른 origin 차단)
