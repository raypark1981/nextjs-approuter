# H.Point 결제충전 연동 가이드 정리 (01.08.01)

H.Point 쪽에서 계열사에 제공하는 "결제충전 연동 가이드"(Confluence `01.08.01 결제충전 연동 가이드`,
상위 문서 `01.8. 결제 충전 인터페이스 정의서`)를 이 저장소 기준으로 정리한 문서입니다.

> **출처와 정확도**: 화면 사진으로 옮겨 적은 내용이라 작은 글씨 일부는 판독하지 못했습니다.
> 읽은 그대로 적었고, 확신이 없는 부분은 [7. 확인이 필요한 부분](#7-확인이-필요한-부분)에 따로 모았습니다.
> API 규격 자체는 가이드에서도 "인터페이스 정의서 참조"로 되어 있어 여기에는 없습니다.

## 1. 역할 구분 (중요)

| 구분 | 어디서 만드나 | 설명 |
|---|---|---|
| **계열사 주문서** | 외부 계열사가 자기 쪽에서 개발 | 포인트/상품권/마일리지 사용 화면. 자동충전 설정하러 가기, 연동계좌 표시, 충전하기 버튼 등이 있고 H.Point 화면을 호출한다. `nextjs-sample` 프로젝트는 이 계열사 역할을 **테스트용으로 흉내 내는 것**이고(`pages/order/index.tsx`, `http://localhost:3001/order`), 실제 기능은 계열사가 개발한다. |
| **H.Point 웹뷰 화면** | **이 저장소(`nextjs-approuter`)** | 계열사 주문서가 팝업/새 탭/앱 웹뷰로 호출하는 H.Point 쪽 화면들. 실제로 구현하는 대상이다. |
| 자바 API | `java-goods-legacy` | 학습/프로토타입용 백엔드. 화면이 호출할 API를 더미로 흉내 낸다. |

## 2. H.Point 호출 방법

- 도메인
  - 개발: `https://dev.h-point.co.kr:29835`
  - 운영: `https://www.h-point.co.kr`
- 로그인: SSO 적용
- **계열사 Web에서 호출** (가이드의 예시 코드)

  ```js
  // window.open으로 새 탭/팝업 호출
  function openMembership() {
    const myOrigin = encodeURIComponent(window.location.origin);
    const membershipUrl = `https://dev.h-point.co.kr:29835/pay/rechargePay?ptcdId=999&ptcoChId=999&clientEnv=MW&ptcoOrigin=${myOrigin}`;

    // 모바일웹인 경우 새 탭으로 호출
    window.open(membershipUrl, '_blank');
    // PC인 경우 팝업으로 호출
    window.open(membershipUrl, '_blank', 'width=500,height=700');
    // H.Point 화면에서 window.close() 호출 시 브라우저가 이 탭/창을 자동으로 닫음
  }
  ```

  → PC는 **500x700 팝업**이라, 이 저장소의 H.Point 화면은 폭을 최대 500px로 고정해서 만든다.
- **계열사 APP에서 호출**: 새 웹뷰 화면(Activity/ViewController)으로 띄운다.

### 공통 파라미터

| 파라미터 | 설명 | 값 |
|---|---|---|
| `ptcdId` | 참여사 ID | 예시 `999` |
| `ptcoChId` | 참여사 채널 코드 | 예시 `999` |
| `clientEnv` | 웹뷰 화면 호출 방식 | `MW`, `PC`, `IOS`, `AOS` |
| `ptcoOrigin` | 참여사 도메인 | 계열사 `window.location.origin`을 `encodeURIComponent`한 값 |

## 3. case1 - 자동충전 설정하러 가기

계열사 주문서의 "자동충전 설정 하러 가기"를 눌렀을 때 뜨는 **앱 설치 게이트 페이지**입니다.

- 웹뷰 URL: `/etc/autoPay-invite?scheme=autoChrgSettingPtnr`
- 파라미터: 딥링크 `scheme=autoChrgSettingPtnr`
- 앱 설치 여부와 관계없이 먼저 이 홈페이지 화면을 들렀다가 앱을 실행한다.
  앱이 설치되어 있으면 스키마를 호출하고, 설치되어 있지 않으면 앱 설치 안내를 브라우저에 보여준다.
- 화면 구성(우리가 만든 것): **PC는 QR 코드, 모바일은 앱스토어/구글플레이 링크 버튼**

### 흐름

1. 계열사 주문서에서 "자동충전결제 설정하러 가기" 버튼 클릭
   - `/etc/autoPay-invite?scheme=autoChrgSettingPtnr` 호출 (계열사 진행)
2. 자동충전결제 전용 앱 설치 게이트 페이지 오픈 (웹뷰)
3. H.Point 앱으로 이동 (앱)
   - 앱에서 자동충전결제 설정에 성공하면 앱 종료
4. 게이트 페이지 오픈 이후, 웹뷰에서 로그인 SSO 처리와 함께 **자동충전결제 ON 여부를 2초 간격으로 폴링**
5. 폴링 이후
   - 성공 → `postMessage`로 payload 결과값 전송 후 `sendResultAndClose(payload)` 호출

## 4. case1 - 계좌등록

계열사 주문서의 연동계좌 영역을 눌렀을 때 뜨는 **충전 계좌 관리** 화면과, 거기서 "+ 계좌 등록하기"를
눌렀을 때의 **토스페이먼츠 게이트** 화면입니다. (계좌 자동충전 설정은 H.Point 화면 + 토스페이먼츠 연동)

- 웹뷰 URL: `/pay/registerAccount?ptcdId=999&ptcoChId=999&clientEnv=MV`
- 파라미터: [공통 파라미터](#공통-파라미터)와 동일

### 화면 설계 번호별 동작

| 번호 | 내용 |
|---|---|
| 1 | 계열사 주문서 (자동충전 ON, 등록계좌 있음, 캠페인 있음 상태) |
| 2 | 연동계좌(1순위) 노출 영역 클릭 시 충전 계좌 관리 화면(H.Point 화면)으로 이동 |
| 3 | '충전 계좌 관리' 화면 |
| 4 | 충전계좌 관리 리스트 영역 |
| 4-1 | 충전계좌 은행 로고 |
| 4-2 | 은행명, 계좌번호(끝 4자리 제외 `*` 표시) |
| 4-3 | 계좌 관리 순위 & 사용/미사용 노출 |
| 4-4 | 미사용 계좌일 경우 은행 로고 컬러 비활성 |
| 5 | 계좌 관련 주요 공지 (문구 고정, 하드코딩 영역) |
| 6 | '+계좌 등록하기' 클릭 시 '토스페이먼츠 게이트' 화면 노출 |
| 7 | '확인' 버튼 클릭 시 '이전 화면'으로 이동 (변경내용 적용) |
| 8 | 토스페이먼츠 게이트 화면 |
| 9 | '취소' 버튼 클릭 시 창 닫기 |
| 10 | '확인' 버튼 클릭 시 '토스 결제 화면'으로 이동 |
| 11 | 토스 결제 화면: 알럿 등 등록 실패 처리는 토스 자체 화면에서 진행. 계좌 등록 성공 시 신규 계좌가 1순위로 등록되며 '계열사 주문서'로 이동 |

화면에 들어가는 문구와 예시 데이터(설계도 기준):

- 4번 리스트 예시: 우리은행 `****7392` 1순위·사용 / KB국민은행 `****3998` 2순위·사용 /
  신한은행 `****9077` 미사용 / 신한은행 `****1090` 미사용
- 리스트 아래 안내: "1순위 계좌 출금 실패 시, 2순위 계좌에서 충전됩니다."
- 5번 공지: "계좌 순위 변경 및 삭제는 H.Point 앱에서 진행할 수 있습니다."
- 8번 게이트: "계좌 자동충전을 위한 계좌 등록을 위해 토스페이먼츠로 잠시 이동합니다." + 토스페이먼츠 로고 + [취소] [확인]
- 4번 설명의 신규 계좌 등록 규칙(사진 판독 기준): "1/2순위 있는 상태에서 신규 계좌 등록하면 신규 계좌 1순위 등록되고,
  기존 2순위 계좌는 미사용으로 전환"

## 5. case2 - 충전결제 (충전 화면까지만 만듦)

- 웹뷰 URL: `/pay/rechargePay?ptcdId=999&ptcoChId=999&clientEnv=MV`
- 파라미터: [공통 파라미터](#공통-파라미터)와 동일
- 화면 흐름 (설계도 사진 기준, 설계도가 작아서 읽을 수 있는 범위만 적음, 확정 아님)
  1. 계열사 주문서의 [충전하기] → H.Point **충전 화면** (아래 번호별 구성)
  2. 충전 화면의 [충전하기] → "포인트 충전 전, 확인해주세요" 유의사항 팝업
  3. 인증 단계 (`/pay/rechargeAuth`, **만듦**): "H.Point 앱 알림 또는 QR 스캔으로 인증을 진행해주세요" (QR, 남은 시간 타이머, [인증 다시 보내기], [인증 완료] 버튼), 앱 푸시 알림. 충전 화면의 [충전하기]가 자바 더미 API로 앱 푸시를 (가상) 발송한 뒤 이 화면으로 이동하고, 이 화면은 2초 간격으로 인증 상태를 폴링한다. 자세한 내용은 아래 "충전 인증 화면" 참고
- 가이드 뒤쪽에 `4. 계좌등록/충전결제 완료 이후 - Hpoint 소스 예시` 섹션이 있는데 아직 사진으로 보지 못했다
  (결과 payload 전달 방식이 있을 것으로 보임).

### 충전 화면 번호별 구성 (설계도 사진 기준)

| 번호 | 내용 |
|---|---|
| ⑤ | 충전 가능 금액(예: 1,998,000P) / 현재 잔액(예: 2,000P) |
| ⑥ | 캠페인 배너 ("h.point {n}만원 이상 충전 시 {n}% 추가적립 ({기간})"). 캠페인이 2개 이상이면 건수만큼 같은 형식으로 **반복 노출**(타이머/슬라이드 없이 세로로 나열), 같은 해면 기간의 연도(YY) 생략 (v1.21) |
| ④ | "얼마를 충전할까요?" |
| ⑦ | 입력한 충전 금액 (예: 100,000원) |
| ⑧ | 금액 옆 작은 버튼 (기능이 불분명해서 "금액 지우기"로 구현) |
| ⑨ | 금액 아래 안내 문구 자리 (충전 가능 금액 초과 시 안내로 구현) |
| ⑩ | 빠른 금액 추가 버튼 4개 (`+1만 / +3만 / +5만 / +10만`, 변경된 기획안 사진 기준) |
| ⑪ | 연동계좌 (은행 로고, 은행명, 마스킹 계좌번호, 1순위) |
| ⑫ | 숫자 키패드 (1~9, 00, 0, 지우기) |
| ⑬ | [충전하기] 버튼 |
| ⑭ | 포인트 충전 유의사항 팝업 ("포인트 충전 전, 확인해주세요", X 닫기, 소제목+문구 여러 블록) |

## 6. 이 저장소의 구현 현황

화면만 있는 샘플입니다. 실제 동작(API 연동, SSO, 폴링, postMessage 등)은 아직 없습니다.

| URL | 파일 | 상태 |
|---|---|---|
| `/etc/autoPay-invite` | `src/app/etc/autoPay-invite/page.tsx` | PC=`features/app/app-install-qr`의 `AppInstallQrView`(QR **자리표시**, 스캔 안 됨), 모바일=`features/app/auto-charge`의 `AutoChargeView`(H_ETC_CHA1_100: h.point앱 이동 안내 + Google Play/App Store 버튼, **3초 뒤 앱 자동 실행**: Android `intent://`, iOS `hpoint://{scheme}`, 그 밖은 앱 다운로드 안내 페이지. 회사 코드의 `executeApp`을 옮김). 화면이 뜨면 `autoChargeInquiry.nhd` 로 `AUTO_CHRG_YN` 을 2초마다 폴링(`features/etc/autoPayInvite`, 화면의 `setInterval` + 훅의 `refetch`)하고, `Y`가 되면 `{event: "autoChargeSetting", status: "SUCCESS", resultCode: "0000"}`(가이드 형식, event 이름만 임의)를 postMessage 로 보내고 창을 닫는다. X 버튼은 `CANCEL (4000)`. SSO 는 아직 없음 |
| `/pay/registerAccount` | `src/app/pay/registerAccount/page.tsx` | 화면 완료. 6번(+계좌 등록하기)→8번(게이트)→9번(취소)로 돌아오기만 동작. 7번·10번 [확인]은 동작 없음. 계좌 목록은 샘플 데이터 |
| `/pay/rechargePay` | `src/app/pay/rechargePay/page.tsx` | 충전 화면 완료. 키패드/빠른 금액/지우기, 충전 가능 금액 초과 안내, ④ [?] → 유의사항 팝업 열고 닫기, [충전하기] → 앱 푸시 가상 발송 후 `/pay/rechargeAuth`로 이동. 충전 한도·잔액·계좌는 샘플, 유의사항 문구는 자리표시 |
| (공통 틀) | `src/components/hpoint-webview-frame.tsx` | H.Point 로고 헤더 + 폭 최대 500px 중앙 정렬 |
| (공통) | `src/components/bank-logo.tsx` | 은행 로고 자리(색깔 동그라미+글자). 충전 계좌 관리와 충전 화면이 같이 씀 |

구현 메모:

- `/etc/autoPay-invite`의 PC/모바일 구분은 화면 폭이 아니라 **User-Agent**로 한다. PC 팝업이 500px 폭이라 폭 기준으로 나누면
  PC 팝업이 모바일로 잘못 판별되기 때문이다. 그래서 브라우저 창을 줄이는 것만으로는 모바일 화면으로 안 바뀌고,
  개발자 도구의 **기기(모바일) 모드**로 봐야 한다.
- 토스 쪽 호출은 이미 만들어 둔 `/etc/toss-gate`(빌링 인증)와 같은 흐름이다. 10번 [확인]을 실제로 연결할 때는
  브라우저 정책상 **그 클릭 이벤트 안에서 바로 `requestBillingAuth()`를 호출**해야 한다
  (페이지 이동 후에는 한 번 더 눌러야 하므로). 자세한 내용은 `docs/project-context.md`의 toss-gate 항목 참고.
- 계좌 목록 샘플 데이터는 `registerAccount/page.tsx`의 `sampleChargeAccounts`에 있고, API 연동 시 이 자리를 교체한다.
- 로고 자리(은행 로고 동그라미, 토스페이먼츠 로고)는 임시 대체물이다. 공식 로고 에셋이 준비되면 교체한다.

## 7. 확인이 필요한 부분

가이드 원문과 사진 판독 한계 때문에 H.Point 담당자나 원문에서 확인이 필요한 항목입니다.

1. **`clientEnv` 값**: 허용값은 `MW, PC, IOS, AOS`로 적혀 있는데, `/pay/registerAccount`와 `/pay/rechargePay` URL 예시는
   `clientEnv=MV`로 되어 있다. (웹 호출 예시 코드는 `MW`) `MV`가 오타인지 별도 값인지 확인 필요.
2. **`ptcdId` 철자**: 가이드는 참여사 ID를 `ptcdId`로 적고 있다. 자바 쪽 OTC 코드(`java-goods-legacy`)는 `ptcoId`를 쓰는데
   같은 값인지 확인 필요.
3. **9번 '취소' → "창 닫기"**: 토스 게이트 화면만 닫는 것인지, 팝업/웹뷰 전체를 닫는 것인지 불분명하다.
   현재는 게이트 화면만 닫고 충전 계좌 관리로 돌아간다.
4. **7번 '확인' → "이전 화면으로 이동"**: 웹(`window.close()`)과 앱(`sendResultAndClose`)에서 각각 어떻게 이동하는지 확인 필요.
5. **11번 마지막 줄**: 토스 결제 화면의 실패/취소 시 이동 화면 설명이 사진에서 잘려 있다.
6. **신규 계좌 등록 시 순위 규칙**: 4번 설명(빨간 글씨)의 "1/2순위 있는 상태에서" 부분의 정확한 표기와,
   기존 1순위 계좌가 어떻게 되는지(2순위로 내려가는지)는 적혀 있지 않다.
7. **앱 스키마/스토어 주소**: `scheme=autoChrgSettingPtnr`는 파라미터일 뿐, 실제 앱 딥링크 주소와 앱스토어/구글플레이 주소는 가이드에 없다.
8. **계열사 주문서 설계도 안의 작은 글씨**(앱 설치자/미설치자/PC 분기 설명 등)는 판독하지 못했다.
9. **충전 화면 ⑩ 빠른 금액 버튼**: `+1만 / +5만 / +10만 / +100만`으로 읽었는데 정확한 구성 확인 필요.
10. **충전 화면 ⑧ 버튼**: 금액 옆 작은 버튼의 정확한 기능이 불분명하다. (현재: 금액 지우기)
11. **충전 화면 ⑭ 유의사항 팝업**: 언제 뜨는지(현재: [충전하기] 클릭 시)와 실제 안내 문구, 닫기(X) 외에 [확인] 버튼이 있는지
    확인 필요. 문구는 사진으로 판독하지 못해 자리표시이고, [확인] 버튼은 팝업을 닫는 용도로 임의로 추가했다.
12. **충전 화면 ⑥ 배너 두 번째 줄 문구**는 판독하지 못해 샘플 문구이다.
13. **충전 화면 금액 규칙**: 최소 충전 금액, 충전 단위(1천원 단위 등) 규칙은 사진에 없어서 구현하지 않았다.
    (현재: 0원 초과 & 충전 가능 금액 이하면 [충전하기] 활성)
14. **연동계좌 끝자리**: 계열사 주문서는 `우리은행(7932)`, 충전 계좌 관리/충전 화면 목록은 `****7392`로 설계도 안에서도 서로 다르다.
    (샘플 값 오타로 추정, 현재는 각 화면 설계도 값을 그대로 씀)

## 8. 확인하는 방법

```bash
npm run dev
```

- `http://localhost:3000/etc/autoPay-invite?scheme=autoChrgSettingPtnr` — PC는 QR, 개발자 도구 모바일 모드에서는 스토어 버튼
- `http://localhost:3000/pay/registerAccount?ptcdId=999&ptcoChId=999&clientEnv=PC` — 충전 계좌 관리 → "+ 계좌 등록하기" → 토스 게이트 → 취소
- `http://localhost:3000/pay/rechargePay?ptcdId=999&ptcoChId=999&clientEnv=PC&ptcoOrigin=http%3A%2F%2Flocalhost%3A3001` — 충전 화면 (키패드로 금액 입력 → [충전하기] → 유의사항 팝업)

### 제휴사(계열사 주문서) 화면에서 호출해 보기

`nextjs-sample`(`npm run dev`, 현재 `http://localhost:3001`)의 **`/order`** 화면이 가이드 "1.계열사 주문서"를 흉내 낸 테스트용입니다.
화면 아래 버튼 4개로 주문서가 4가지 상태로 바뀌고, 주문서의 버튼이 위 H.Point 화면을 가이드 방식(PC=500x700 팝업, 모바일웹=새 탭)으로 호출합니다.
H.Point 쪽(`nextjs-approuter`)을 먼저 띄운 상태에서 확인하세요.

| 상태 버튼 | 주문서에 보이는 것 | 눌렀을 때 호출하는 H.Point 화면 |
|---|---|---|
| 1. 자동충전 OFF · 캠페인 X | "자동충전 설정 하러 가기" | `/etc/autoPay-invite?scheme=autoChrgSettingPtnr` |
| 2. 자동충전 OFF · 캠페인 O | 위 + "추가적립" 뱃지·캠페인 배너 | 위와 동일 |
| 3. 자동충전 ON · 캠페인 X | "연동계좌 \| 우리은행(7932)" + [충전하기] | 연동계좌 영역: `/pay/registerAccount?...` / [충전하기]: `/pay/rechargePay?...` |
| 4. 자동충전 ON · 캠페인 O | 위 + "추가적립" 뱃지·캠페인 배너 | 위와 동일 |

- 호출 기본 주소는 `nextjs-sample`의 `config/env.ts`(`HPOINT_BASE_URL`, 기본값 `http://localhost:3000`)에 있다.
  가이드의 개발 서버(`https://dev.h-point.co.kr:29835`)로 붙으려면 `nextjs-sample`의 `.env.local`에 `NEXT_PUBLIC_HPOINT_BASE_URL`을 넣는다.
- `/pay/registerAccount`, `/pay/rechargePay` 호출에는 `ptcdId=999&ptcoChId=999&clientEnv=(PC|MW)&ptcoOrigin=(제휴사 origin, 인코딩)`이 붙는다.
- [충전하기]가 호출하는 `/pay/rechargePay`는 H.Point 쪽에 충전 화면까지만 있고, 그 다음 인증 단계는 아직 없다.
- 지금은 H.Point 화면이 결과를 돌려주는 `postMessage`/`sendResultAndClose`를 안 보내고, 제휴사 화면도 그 메시지를 받는 코드가 없다.

## 충전 인증 화면 (`/pay/rechargeAuth`)

설계도 13~16번: [충전하기]를 누르면 **앱 푸시 발송과 인증 화면 띄우기가 동시에** 일어나고, 화면은 인증이 끝났는지 2초 간격으로 폴링한다.
자바(java-goods-legacy `PEBChargeAuthController`)는 **인증 요청을 Redis 자리(메모리 구현)에 저장**하고 **앱 푸시는 껍데기**(로그만 남김)다.

| API (`NEXT_PUBLIC_JAVA_API_HOST` + `/mmall/pe/peb/`) | 하는 일 |
|---|---|
| `chargeAuthPush` | 요청: `{chrgAmt, acntSeq}` (회원번호는 보내지 않는다 - 서버가 로그인 정보로 안다. 은행명/계좌번호는 보내지 않고 **서버가 `acntSeq`로 이 고객의 충전계좌를 조회**해 푸시 문구를 만든다. 없는/남의/삭제된 계좌면 실패). 인증 요청번호(authId) 생성 + DB 시각을 인증 시작 시각으로 저장(TTL) + 앱 푸시 발송. 응답: authId, 남은 시간(180초), 푸시 문구, 푸시 발송 여부(`pushYn`), QR 값(`qrValue` = `hpoint://chrgAuthPtnr?msg={YYYY.MM.dd} 등록하신\n{은행명(끝3자리)} 계좌에서 {금액}원을 충전합니다.&vlidEndDtm={인증 시작 DB시각+180초, yyyyMMddHHmmss}`, msg는 퍼센트 인코딩) |
| `chargeAuthStatus` | 인증 상태 폴링: `PENDING` / `APPROVED` / `EXPIRED` + 남은 초 + **`qrValue`(`PENDING`일 때만)**. 화면은 이 값으로 QR을 그린다(`qrcode.react`). 값은 푸시 요청 때 만들어 Redis에 저장해 둔 것이라 새로고침/다시 보내기 후에도 같은 방식으로 받는다 |
| `chargeExecute` | 요청: `{authId}`. 인증이 끝난(`APPROVED`) 요청으로 충전하고 **승인원장번호 `aprvlLedgNo`** 를 돌려준다. 같은 authId로 여러 번 불러도 충전은 한 번만(Redis 잠금 + 저장된 번호 재사용). 지금은 로컬 더미 충전(원장 두 테이블에 직접 INSERT, 충전 전 포인트는 고정 2,000P)이고 회사에서는 실제 충전 호출로 바꾼다 |
| `chargeResult` | 충전 완료 화면용. 요청: `{aprvlLedgNo}` (회원번호는 보내지 않고 서버가 로그인 정보로 알아서, 그 회원의 승인원장번호만 조회한다). `AP_TRAN_LEDG_DTL`(`BEF_RMND_PNT`, 충전건 `TRAN_TYPE_GBCD='10'`)과 `AP_TRAN_LEDG_PTC_DTL`(`OCRN_PNT`, 여러 건이면 `REG_DTM` 최신 1건)을 읽어 `{chargeAmount, beforePnt, afterPnt}` 반환 (충전 후 = 충전 전 + 충전된 포인트) |
| `chargeAuthApproveTest` | **테스트용.** 앱 인증 없이 승인 처리 (화면의 `[개발용]` 버튼, `local`/`dev` 환경에서만 보임) |

- 흐름: `/pay/rechargePay` [충전하기] → `chargeAuthPush` → `router.push('/pay/rechargeAuth?authId=...&chargeAmt=...&pushYn=...&(ptcoOrigin 등))` → 2초마다 `chargeAuthStatus`.
- **인증 완료 판단**: 인증 시작 후 3분(180초) 안에 `CU_SIMP_CERT_HIS`(간편인증 이력)에 **이 고객의** row(목적 `32`, 유형 `04`)가 생기면 완료. 그 테이블은 성공/실패와 상관없이 row가 들어가지만 row가 있으면 성공으로 본다.
  한 row는 인증 요청 한 건에만 쓰인다. 자세한 내용과 회사 프로젝트에 옮길 때 채울 곳은 java-goods-legacy 의 `docs/todo/충전인증_앱푸시_더미API_작업정리.md`.
- [인증 완료]는 "자동 인증 처리가 안 될 때" 지금 상태를 한 번 더 확인하는 버튼이다. 아직이면 안내만 나온다.
- 만료되면 [인증 다시 보내기]로 새 푸시를 보내고 새 authId로 다시 폴링한다. 푸시 발송이 실패하면(`pushYn=N`) "QR 코드로 인증해주세요" 안내가 뜬다.
- 완료(`APPROVED`)되면 인증 화면이 **바로 `chargeExecute`를 한 번 부르고**("충전을 진행하고 있어요" 안내), 받은 `aprvlLedgNo`를 붙여 `router.replace('/pay/rechargePay/complete?aprvlLedgNo=...&(ptcoOrigin 등))` 로 충전 완료 화면(H_ETC_CHA1_170)으로 보낸다. 충전 금액/계좌/authId는 주소에서 뺀다. 충전이 실패하면 인증 화면에 머물며 [다시 시도]가 나온다.
- 충전 완료 화면(`/pay/rechargePay/complete`)은 `chargeResult`로 "+100,000P / 충전 전 / 충전 후"를 보여주고, [확인]이 제휴사에 `{event: "rechargePay", status: "SUCCESS", resultCode: "0000"}`(가이드 형식, 충전 금액은 싣지 않는다)를 postMessage로 보낸 뒤 창을 닫는다. 설계도 10번의 "다시 주문서로 돌아갑니다" 자동 복귀는 만들지 않았다(확인 필요). 충전 실패 화면의 [닫기]는 `rechargePay / FAIL (9000)`, 충전/충전 인증 화면의 X는 `rechargePay / CANCEL (4000)`을 보낸다(payload 모양은 가이드, 어느 시점에 보내는지는 임의로 정함. 전체 목록은 `src/lib/partner-message.ts` 상단 주석).
- 로컬 DB에 원장 두 테이블이 없어서 축소판 DDL을 `java-goods-legacy/docs/sql/local-charge-ledger-tables.sql` 에 두었다. (회사 DB에는 이미 있음)
- QR은 상태 조회 응답의 `qrValue`로 `QRCodeSVG`가 그린다. 첫 응답이 오기 전까지만 자리표시 그림(`src/components/placeholder-qr-code.tsx`)이 보인다.
- 아직 없는 것: 실제 충전 처리(지금은 더미), 푸시 클릭 시 앱 인증 화면(14번), 앱 웹뷰에서의 동작.

## 예약충전 화면에서 계좌 등록 (`rsvChrgYn`)

토스 계좌 등록 게이트(`/etc/toss-gate`)는 자동충전 화면과 예약충전 화면이 같이 쓴다. 두 화면은 계좌 등록 후 동작이 다르다.

- **자동충전 화면(기본)**: 새 계좌가 자동충전 1순위가 되고 기존 1순위는 2순위로 밀린다.
- **예약충전 화면**: 계좌만 등록하고 자동충전 1/2순위는 건드리지 않는다.

예약충전 화면은 `/etc/toss-gate?rsvChrgYn=Y` 로 들어가면 된다 (`/pay/registerAccount?...&rsvChrgYn=Y` 로 열면 이동 때 그대로 이어 붙는다).
값은 `successUrl`/`failUrl` → `/etc/toss-gate/direct-result` → 자바 `billingAuthComplete.nhd` 요청 본문(`rsvChrgYn:"Y"`)까지 전달된다.
값이 없으면 보내지 않으므로 기존 동작 그대로다. 계좌 목록(`chrgAcntList.nhd`)도 같은 플래그로 구분한다 (java-goods-legacy `docs/todo/계좌목록_예약충전_구분_작업정리.md`).
