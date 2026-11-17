@AGENTS.md

# 프로젝트 개요

회사에서 만들 서비스를 미리 셋팅/검증해보는 프로토타입 저장소. 동작 테스트 후 내부망으로 이관 예정.
자세한 배경은 [docs/project-context.md](docs/project-context.md) 참고.

# 스택

- Next.js 16.3.0 (App Router), React 19, TypeScript, Tailwind CSS v4, ESLint
- `src/app` 디렉토리 구조, import alias `@/*` (`src/*`)
- 이 Next.js 버전은 기존에 알던 것과 API/구조가 다를 수 있음 — 코드 작성 전
  `node_modules/next/dist/docs/`의 관련 가이드를 확인할 것 (AGENTS.md 참고)

# 코딩 스타일

- 과도하게 축약된 코드를 지양할 것. 한 줄에 몰아 쓰는 삼항연산자 체인, 축약 변수명 대신
  사람이 읽는다고 생각하고 이름과 로직을 풀어서 작성한다.
- 새 화면/컴포넌트는 `src/app/<route>/page.tsx` + 필요 시 `src/components/`에 재사용 조각으로 분리.

# 폴더

- `docs/` — 참고 자료(기획서, 캡처, 명세 등)를 모아두는 곳
- `src/app/charge/page.tsx` — 포인트 충전 샘플 화면 (H.Point 참고, 실제 결제 로직 없음).
  자세한 화면 구성은 [docs/project-context.md](docs/project-context.md) 참고
- `src/components/accordion-card.tsx` — 충전방법 카드들의 공용 아코디언 UI
- `src/components/charge-confirm-popup.tsx` — 충전하기 클릭 시 뜨는 결제 팝업 자리표시(placeholder).
  실제 결제 팝업으로 교체 예정
- `src/app/etc/toss-gate/page.tsx` — java-goods-legacy의 billingAuth.jsp를 옮긴 화면.
  버튼을 누르면 Toss 빌링 인증창을 엽니다 (자동 호출은 브라우저 정책에 막혀 버튼 방식으로 변경).
  자세한 내용은 [docs/project-context.md](docs/project-context.md) 참고
- `src/app/etc/autoPay-invite/page.tsx`, `src/app/pay/registerAccount/page.tsx`,
  `src/app/pay/rechargePay/page.tsx` — H.Point 결제충전
  연동 가이드의 H.Point 쪽 웹뷰 화면(화면만 있는 샘플). 계열사 주문서는 외부 계열사가 개발하는
  화면이고 이 저장소가 H.Point 쪽 실제 구현이다.
  자세한 내용은 [docs/hpoint-charge-integration-guide.md](docs/hpoint-charge-integration-guide.md) 참고
- `src/app/etc/autoPay-invite/page.tsx`, `src/features/app/auto-charge/`, `src/features/app/app-install-qr/`, `src/features/etc/autoPayInvite/` — 자동충전 앱 설치 게이트.
  PC(QR)/모바일(스토어 버튼 + 3초 뒤 앱 딥링크 자동 실행) 화면을 회사 이름에 맞춰 `AppInstallQrView` / `AutoChargeView` 로 나눴고, 페이지는 `autoChargeInquiry.nhd` 로
  `AUTO_CHRG_YN` 을 2초마다 폴링(`useAutoChargeYn` 은 `enabled: false` + `refetch`, 주기는 화면의 `setInterval`)하다가 `Y`가 되면 `{event: "autoChargeSetting", status: "SUCCESS", resultCode: "0000"}` 를 제휴사에 보내고 창을 닫는다.
  SSO 와 PC 의 실제 QR 값은 아직 없다.
- `src/lib/partner-message.ts` — H.Point 화면이 작업 결과를 제휴사/앱에 알리는 `sendResultAndClose(payload)`. 연동 가이드 코드 그대로
  (Android/iOS 브릿지 → 없으면 `window.opener.postMessage(payload, ptcoOrigin || "*")` + `window.close()`, 봉투 없이 payload 그대로).
  자세한 내용은 [docs/postmessage-guide.md](docs/postmessage-guide.md) 참고
- `src/app/pay/rechargeAuth/page.tsx`, `src/lib/charge-auth-api.ts` — 충전하기 후 앱 푸시/QR 인증 화면과 그 API 호출
  (자바 더미 API `/mmall/pe/peb/chargeAuth*.nhd`, 2초 폴링). 자세한 내용은
  [docs/hpoint-charge-integration-guide.md](docs/hpoint-charge-integration-guide.md)의 "충전 인증 화면" 참고
- `src/features/pay/rechargePay/` — 충전 화면의 API 호출을 회사 프로젝트 구조(`services` / `hook` / `types`)로 모은 곳.
  `services/rechargePayApi.ts`(queryOptions + 호출 함수), `hook/useRechargePay.ts`(`useChargeInit`, `useRequestChargeAuth`),
  `types/index.ts`. 서버 호출은 `src/lib/api/apiClient.ts`를 거치고, TanStack Query는 `src/components/query-provider.tsx`가
  앱 전체에 붙인다. 자바 더미 API `/mmall/pe/peb/chargeInit.nhd`(초기 설정값), `chargeAuthPush.nhd`(인증 요청).
- `src/features/pay/rechargeAuth/` — 인증 화면의 인증 상태 조회(`chargeAuthStatus`)를 같은 구조로 모은 곳.
  `hook/useRechargeAuth.ts`는 `enabled: false` 로 만든 훅이고, 화면의 폴링 함수(`checkStatus`)와 [인증 완료] 버튼이
  훅이 돌려준 `refetch` 를 불러서 2초 폴링한다. (`refetch` 는 실패해도 예외를 던지지 않으니 `isError` 로 확인)
  인증이 끝나면 인증 화면이 `hook/useRechargeAuth.ts` 의 `useExecuteCharge`(`chargeExecute`)로 충전하고, 받은 승인원장번호로 `/pay/rechargePay/complete` 로 이동한다.
  공용 `ResultData`/`unwrapResult` 는 `src/lib/api/resultData.ts`. 개발용 승인(`approveChargeAuthForTest`)만 `src/lib/charge-auth-api.ts`에 남아 있다.
- `src/app/pay/rechargePay/complete/page.tsx`, `src/features/pay/rechargeComplete/` — 충전 완료 화면(H_ETC_CHA1_170). 주소의 `aprvlLedgNo`로
  `chargeResult`(`useChargeResult`)를 불러 충전된 포인트/충전 전/충전 후를 보여주고, [확인]이 제휴사에 `recharge / SUCCESS`를 보낸다.
