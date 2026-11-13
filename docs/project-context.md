# 프로젝트 성격

이 저장소는 회사에서 실제로 만들 서비스를 미리 셋팅해보고, 화면 동작을 테스트해보기 위한
**프로토타입/사전 검증용 프로젝트**입니다.

- 여기서 구조를 잡고 동작을 확인한 뒤, 최종적으로는 **회사 내부망**으로 옮겨서 실제 개발을 이어갈 예정입니다.
- 따라서 이 저장소의 코드는 "최종 산출물"이 아니라 "미리 만들어보는 샘플/검증"의 성격이 강합니다.
  - 실제 백엔드 연동, 인증, 결제 등은 아직 없고, 화면 구조와 인터랙션을 확인하는 수준입니다.
- 참고 자료(기획서, 디자인 캡처, API 명세 등)는 [docs/](.) 폴더에 모아둡니다.

## 지금까지 만든 샘플 화면

- `src/app/charge/page.tsx` — H.Point 서비스의 "포인트 충전하기" 화면을 참고해서 만든 샘플 페이지.
  - **서버/클라이언트 컴포넌트로 나뉘어 있습니다.**
    - `src/app/charge/page.tsx` (파일 맨 위에 `"use client"` 없음) — **서버 컴포넌트**.
      `java-goods-legacy` 프로젝트의 더미 API(`http://localhost:8080/mmall/pe/peb/chargeMethods.nhd`)를
      `fetch()`로 직접 호출해서 충전방법 목록/최대충전금액/충전단위를 가져온 뒤,
      그 결과를 `<ChargeForm>`에 props로 내려줍니다. 자바 서버가 꺼져있으면
      `FALLBACK_CHARGE_METHODS` 값으로 대체하고 콘솔(터미널)에 에러를 로그로 남깁니다.
    - `src/components/charge-form.tsx` (파일 맨 위에 `"use client"` 있음) — **클라이언트 컴포넌트**.
      카드 4개(결제 충전하기 / H.Point 모바일 상품권 / 잔돈 적립 서비스 / 현대백화점 상품권)를
      아코디언으로 열고 닫는 동작, 금액 입력(콤마 포맷팅·숫자만 허용), 충전방법 라디오 선택,
      모바일 상품권 발행사 탭 전환(탭마다 입력값 초기화, 인증번호 입력칸 유무가 다름),
      상품권번호/인증번호 입력, 전환동의 체크박스 등 모든 사용자 상호작용을 담당합니다.
      파일 안의 모든 함수/state에 `[클라이언트 함수]`/`[클라이언트 state]` 주석을 달아뒀습니다.
  - 모바일 상품권 발행사 목록(`giftCardIssuerOptions`)은 아직 대응하는 자바 API가 없어서
    `charge-form.tsx`에 하드코딩된 샘플 값 그대로입니다 (`TODO(API)` 주석 참고).
  - 충전하기 버튼을 눌러 유효성 검사(빈 값/단위/한도/동의 체크)를 통과하면
    `src/components/charge-confirm-popup.tsx`(결제 팝업 자리표시 컴포넌트)를 띄웁니다.
    실제 서비스에 이미 만들어진 결제 팝업이 있다고 하셔서, 그 컴포넌트로 교체하기 전까지
    "충전하기 → 어떤 데이터가 팝업으로 넘어가는지"만 확인할 수 있게 만든 임시 컴포넌트입니다.
    같은 파일에 정의된 `ChargeConfirmationRequest` 타입이 실제 팝업에 넘겨줄 데이터 모양입니다.
  - 유효성 검사에서 막히는 경우는 실제 화면처럼 `window.alert()`로 안내합니다.
  - 공용 아코디언 카드 UI는 `src/components/accordion-card.tsx`로 분리되어 있습니다.
  - (참고) 위 서버/클라이언트 구조 설명은 초기 버전 기준입니다. `charge-form.tsx`가 이후
    axios로 직접 자바 API(`chargeWebInfo.nhd`)를 호출하는 방식으로 계속 바뀌고 있어서,
    최신 상태는 파일을 직접 읽어서 확인하는 걸 추천합니다.

- `src/app/etc/toss-gate/page.tsx` + `src/app/etc/toss-gate/result/page.tsx` — `java-goods-legacy`의
  `src/main/webapp/WEB-INF/jsp/pe/pea/billingAuth.jsp`(빌링키 발급/자동충전 계좌 등록용
  Toss 결제창 호출 화면)를 그대로 옮긴 페이지.
  - **`page.tsx`**: "계좌 등록하기" 버튼을 누르면 `TossPayments(...).payment(...).requestBillingAuth(...)`를
    호출합니다. 처음엔 페이지 로드 후 자동 호출을 시도했다가 브라우저 보안 정책 때문에 두 가지를
    순서대로 고쳤습니다 (시행착오 기록이 파일 상단 주석에 남아있습니다):
    1. 자동 호출(`onReady`)은 "진짜 사용자 클릭에서 시작된 흐름"이 아니라서 브라우저가
       Toss iframe의 최종 리다이렉트를 막음 → **버튼 클릭**으로 호출부를 옮김.
    2. 버튼으로 바꿔도 여전히 막혔는데, `successUrl`/`failUrl`이 자바 백엔드(다른 origin)를
       직접 가리키고 있어서였음 (Toss 공식 문서: 리다이렉트 URL은 결제 요청 페이지와 같은
       origin이어야 함) → successUrl/failUrl을 **이 앱 안의 `/etc/toss-gate/result`**로 바꿈.
  - **`result/page.tsx`**: Toss가 인증 완료 후 돌려보내는 착지 페이지. `authKey`/`customerKey`
    등을 쿼리 파라미터로 받아서, **이 페이지 자신의 스크립트로** (더 이상 Toss의 cross-origin
    iframe이 아니므로 origin 제약 없이) 자바 백엔드의 `billingAuthResult.nhd`로 다시 리다이렉트합니다.
    authKey → 빌링키 발급 로직은 그 자바 엔드포인트에 이미 있어서 그대로 재사용하고, 새로
    구현하지 않았습니다.
  - clientKey는 원본 JSP에 있던 테스트용 값을 환경변수(`NEXT_PUBLIC_TOSS_CLIENT_KEY`,
    `.env.local`/`.env.example` 참고)로 뺐습니다 (`TODO(API)`: 나중엔 `chargeWebInfo` 응답의
    `hdgm.clientKey` 값으로 교체 권장).

- `src/app/etc/toss-gate/complete/page.tsx` — 자바 `PEAAutoChargeController#billingAuthResultPage`가
  빌링키 발급까지 마친 뒤 리다이렉트로 돌아오는 최종 도착 화면. `status`(success/fail)/`mcustNo`/
  `message` 쿼리 파라미터만 받아서 결과를 보여줍니다. 빌링키 자체는 민감정보라 URL에 실어보내지
  않고 자바 쪽 DB에만 저장합니다 (등록된 계좌 정보를 보여주려면 별도 조회 API가 필요 - 아직 없음).
  자바 쪽도 이 변경에 맞춰 `model.addAttribute` + JSP 렌더링에서 `redirect:`로 바뀌었습니다
  (`PEAAutoChargeController.java` 참고 - Spring이 `Model`의 속성을 리다이렉트 URL에 자동으로
  붙이는 동작이 있어서, 리다이렉트로 바꾸면서 `Model` 사용 자체를 없앴습니다).

- `src/app/etc/toss-gate/direct-result/page.tsx` — `result` → 자바 리다이렉트 → `complete` 대신,
  착지 페이지가 axios로 자바의 `billingAuthComplete.nhd`(JSON API)를 직접 호출해서 그 자리에서
  결과를 보여주는 "실험판". 지금 `src/lib/toss-billing-auth.ts`의 `TOSS_RESULT_LANDING_PATH`가 이 경로를
  가리키고 있고, 문제가 생기면 그 상수만 `/etc/toss-gate/result`로 되돌리면 기존 방식으로 복귀합니다.

## H.Point 결제충전 연동 가이드 기반 화면

H.Point가 계열사에 제공하는 "결제충전 연동 가이드"에서, **H.Point 쪽(이 저장소)이 만들 웹뷰 화면**들입니다.
계열사 주문서는 외부 계열사가 개발하는 화면이고 `next-sample`은 그걸 테스트용으로 흉내 내는 프로젝트입니다.
가이드 내용 정리와 화면 설계 번호별 동작, 확인이 필요한 항목은
[hpoint-charge-integration-guide.md](hpoint-charge-integration-guide.md)에 있습니다.

- `src/app/etc/autoPay-invite/page.tsx` — 자동충전결제 앱 설치 게이트 페이지. PC는 QR(자리표시),
  모바일은 앱스토어 링크 버튼. PC/모바일은 화면 폭이 아니라 User-Agent로 구분합니다 (화면만 있는 샘플).
- `src/app/pay/registerAccount/page.tsx` — 충전 계좌 관리 + "+ 계좌 등록하기" → 토스페이먼츠 게이트 화면.
  게이트 열기/취소가 동작하고, 계좌 목록은 샘플 데이터입니다. 게이트의 ⑩ [확인]은 `location.href`로 같은 창에서
  `/etc/toss-gate`로 이동하고, 토스 인증이 끝나면 `/etc/toss-gate/direct-result`가 `?registerResult=SUCCESS|FAIL`을
  붙여 이 화면으로 돌아옵니다 (돌아오면 안내 문구와 "방금 등록" 샘플 계좌 한 줄이 보임). 이동하는 동안
  `ptcdId/ptcoChId/clientEnv/ptcoOrigin`을 URL로 이어 붙이고, 돌아갈 주소는 파라미터로 받지 않고
  `src/lib/register-account-flow.ts`에 고정합니다 (open redirect 방지). ⑦ [확인]은 제휴사 창(window.opener)에게
  postMessage로 결과(HPOINT_RESULT)를 보내고 창을 닫습니다.
- `src/app/pay/rechargePay/page.tsx` — 충전 화면(case2 충전결제). 키패드/빠른 금액으로 금액을 입력하고,
  충전 가능 금액을 넘으면 안내가 나오며, [충전하기]를 누르면 유의사항 팝업이 뜹니다. 충전 한도/잔액/계좌는
  샘플입니다. ④ [?]가 유의사항 팝업을 열고, ⑬ [충전하기]는 자바 더미 API로 앱 푸시를 보낸 뒤 `/pay/rechargeAuth`로 이동합니다.
- `src/components/hpoint-webview-frame.tsx` — 위 화면들의 공통 틀 (H.Point 로고 헤더, 폭 최대 500px 중앙 정렬).
- `src/components/bank-logo.tsx` — 은행 로고 자리(색깔 동그라미+글자). 충전 계좌 관리와 충전 화면이 같이 씁니다.
- `src/app/etc/postmessage-lab/page.tsx` — postMessage 실험 화면. 제휴사(localhost:3001) `/order`의 실험 패널에서
  팝업으로 열어 PING/PONG, 틀린 targetOrigin, 허용되지 않은 origin 차단 등을 눈으로 확인합니다.
- `src/lib/partner-message.ts` — 제휴사와 주고받는 메시지 규칙(봉투 모양, 타입, 허용 origin 목록, 검증, 보내기 함수).
  제휴사 쪽 사본은 nextjs-sample의 `lib/hpointMessage.ts`.
  규칙과 실험 순서는 [postmessage-guide.md](postmessage-guide.md)에 있습니다.
- `src/app/pay/rechargeAuth/page.tsx` — 충전 인증 화면(QR + 남은 시간 타이머 + [인증 다시 보내기]/[인증 완료]).
  2초 간격으로 자바 더미 API(`chargeAuthStatus`)를 폴링해 앱 인증 완료를 확인합니다. API 호출은 `src/lib/charge-auth-api.ts`.
  설명은 [hpoint-charge-integration-guide.md](hpoint-charge-integration-guide.md)의 "충전 인증 화면".
