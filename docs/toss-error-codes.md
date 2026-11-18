# 토스페이먼츠 에러 코드 정리

자동충전(빌링 결제)에서 만날 수 있는 토스 에러 코드를 정리한 문서.
출처: [토스페이먼츠 에러 코드](https://docs.tosspayments.com/reference/error-codes) (2026-11-18 기준).
**뜻 설명은 코드명과 공식 문서를 바탕으로 요약한 것**이라, 서비스 문구로 쓰기 전에 원문 메시지를 확인할 것.

## 1. 에러 응답 형태

```json
{ "code": "REJECT_ACCOUNT_PAYMENT", "message": "...", "traceId": "..." }
```

- 우리 서버(`PEAAutoChargeServiceImpl.requestTossBillingPayment`)는 토스가 실패를 돌려주면
  `IllegalStateException("토스 빌링 결제에 실패했습니다.")` 를 던지고, 토스 code/message 는 로그에 남긴다.
- `UNAUTHORIZED_KEY`(401), `INCORRECT_BASIC_AUTH_FORMAT`(403) 은 시크릿키/Authorization 헤더 문제이므로 코드가 아니라 설정을 본다.

## 2. 자동충전에서 자주 보는 코드

### 잔액 부족 / 한도 초과 (고객이 해결해야 하는 실패)

| 코드 | HTTP | 의미 |
|---|---|---|
| `REJECT_ACCOUNT_PAYMENT` | 403 | 계좌 잔액 부족으로 결제 실패 |
| `REJECT_CARD_PAYMENT` | 403 | 카드 한도 초과 또는 잔액 부족 |
| `REJECT_CARD_COMPANY` | 403 | 카드사가 결제 승인을 거절 |
| `INVALID_REJECT_CARD` | 400 | 카드 사용이 거절됨 (카드사 문의 필요) |
| `EXCEED_MAX_ONE_DAY_AMOUNT` | 403 | 일일 한도 초과 |
| `EXCEED_MAX_ONE_DAY_WITHDRAW_AMOUNT` | 400 | 1일 출금 한도 초과 |
| `EXCEED_MAX_ONE_TIME_WITHDRAW_AMOUNT` | 400 | 1회 출금 한도 초과 |
| `EXCEED_OPEN_BANKING_ONE_TIME_LIMIT` | 400 | 오픈뱅킹 1회 출금 한도(200만 원) 초과 |
| `EXCEED_MAX_AMOUNT` | 400 | 거래 금액 한도 초과 (결제 승인) |
| `EXCEED_MAX_DAILY_PAYMENT_COUNT` | 400 | 하루 결제 가능 횟수 초과 (결제 승인) |
| `EXCEED_MAX_PAYMENT_AMOUNT` | 400 | 하루 결제 가능 금액 초과 (결제 승인) |
| `EXCEED_MAX_MONTHLY_PAYMENT_AMOUNT` | 400 | 당월 결제 가능 금액 초과 (결제 승인) |
| `EXCEED_MAX_AUTH_COUNT` | 403 | 최대 인증 횟수 초과 |

### 계좌/카드 정보 문제 (재등록이 필요한 실패)

| 코드 | HTTP | 비고 |
|---|---|---|
| `INVALID_ACCOUNT_INFO_RE_REGISTER` | 400 | 계좌 정보 재등록 필요 |
| `INVALID_CARD_INFO_RE_REGISTER` | 400 | 카드 정보 재등록 필요 |
| `INVALID_STOPPED_ACCOUNT` | 400 | 사용 정지된 계좌 |
| `INVALID_STOPPED_CARD` | 400 | 사용 정지된 카드 |
| `INVALID_CARD_LOST_OR_STOLEN` | 400 | 분실/도난 카드 |
| `INVALID_CARD_EXPIRATION` | 400 | 카드 유효기간 오류 |
| `INVALID_CARD_NUMBER` | 400 | 카드 번호 오류 |
| `RESTRICTED_TRANSFER_ACCOUNT` | 400 | 이체가 제한된 계좌 |
| `INVALID_LEGAL_REGISTERED_ACCOUNT` | 400 | 법적 사유로 등록된 계좌 |

### 요청/상태 문제 (우리 쪽 코드나 설정을 확인)

| 코드 | HTTP | 비고 |
|---|---|---|
| `INVALID_REQUEST` | 400 | 요청 값 오류 |
| `INVALID_REQUIRED_PARAM` | 400 | 필수 파라미터 누락 |
| `DUPLICATED_ORDER_ID` | 400 | 이미 쓴 주문번호 (재호출 이중결제 방지 대상) |
| `BELOW_MINIMUM_AMOUNT` | 400 | 최소 결제 금액 미만 |
| `NOT_SUPPORTED_METHOD` | 400 | 지원하지 않는 결제수단 |
| `MAINTAINED_METHOD` | 400 | 유지 중인 결제수단 (삭제 불가 등) |
| `NOT_SUPPORTED_BILLING_MERCHANT` | 400 | 자동결제를 지원하지 않는 상점 |
| `REQUIRED_BILLING_TERMS` | 400 | 자동결제 약관 동의 필요 |
| `PROVIDER_ERROR` | 400 | 결제사(은행/카드사) 오류 |
| `INVALID_BILL_KEY_REQUEST` | 400 | 빌링키 요청 오류 |
| `NOT_MATCHES_CUSTOMER_KEY` | 400 | 빌링키와 customerKey 불일치 |
| `NOT_FOUND_CUSTOMER` / `NOT_FOUND_METHOD` / `NOT_FOUND_METHOD_OWNERSHIP` | 404 | 고객/결제수단/소유 정보 없음 |
| `FORBIDDEN_DORMANT_OR_WITHDRAWAL_CUSTOMER` | 403 | 휴면/탈퇴 고객 |
| `SUSPECTED_PHISHING_PAYMENT` | 403 | 피싱 의심 결제 |
| `FAILED_PAYMENT_CONFIRM` | 403 | 결제 승인 실패 |
| `INVALID_PASSWORD` | 403 | 비밀번호 오류 |
| `KYC_BLOCKED` | 403 | KYC 차단 (카드 자동결제 승인) |

### 토스 서버 쪽 오류 (재시도 대상)

| 코드 | HTTP |
|---|---|
| `FAILED_INTERNAL_SYSTEM_PROCESSING` | 500 |
| `FAILED_PAYMENT_INTERNAL_SYSTEM_PROCESSING` | 500 |
| `FAILED_CARD_COMPANY_RESPONSE` | 500 |
| `FAILED_CARD_COMPANY` | 500 |
| `FAILED_DB_PROCESSING` | 500 |
| `FAILED_SYSTEM_CHECK_TIME` | 500 (점검 시간) |
| `UNKNOWN_PAYMENT_ERROR` | 500 |
| `COMMON_ERROR` | 500 |

> 500 계열은 결제가 됐는지 불명확할 수 있다. 같은 `orderId` 로 재시도하기 전에 결제 조회로 먼저 확인할 것.

## 3. API 별로 나오는 코드 (자동충전 관련만)

### 자동결제 실행 (`/v1/billing/{billingKey}`)

- 400: `BELOW_MINIMUM_AMOUNT`, `DUPLICATED_ORDER_ID`, `EXCEED_MAX_ONE_DAY_WITHDRAW_AMOUNT`, `EXCEED_MAX_ONE_TIME_WITHDRAW_AMOUNT`,
  `EXCEED_OPEN_BANKING_ONE_TIME_LIMIT`, `INVALID_ACCOUNT_INFO_RE_REGISTER`, `INVALID_CARD_EXPIRATION`, `INVALID_CARD_INFO_RE_REGISTER`,
  `INVALID_CARD_INSTALLMENT_AMOUNT`, `INVALID_CARD_LOST_OR_STOLEN`, `INVALID_CARD_NUMBER`, `INVALID_LEGAL_REGISTERED_ACCOUNT`,
  `INVALID_REJECT_CARD`, `INVALID_REQUEST`, `INVALID_STOPPED_ACCOUNT`, `INVALID_STOPPED_CARD`, `MAINTAINED_METHOD`, `NOT_SUPPORTED_METHOD`,
  `PROVIDER_ERROR`, `RESTRICTED_TRANSFER_ACCOUNT`, `INVALID_REQUIRED_PARAM`, `NOT_SUPPORTED_BILLING_MERCHANT`, `REQUIRED_BILLING_TERMS`
- 403: `EXCEED_MAX_ONE_DAY_AMOUNT`, `FAILED_PAYMENT_CONFIRM`, `FORBIDDEN_DORMANT_OR_WITHDRAWAL_CUSTOMER`, `INVALID_PASSWORD`,
  `REJECT_ACCOUNT_PAYMENT`, `REJECT_CARD_COMPANY`, `REJECT_CARD_PAYMENT`, `SUSPECTED_PHISHING_PAYMENT`
- 404: `NOT_FOUND_CUSTOMER`, `NOT_FOUND_METHOD`, `NOT_FOUND_METHOD_OWNERSHIP`
- 500: `FAILED_CARD_COMPANY`, `FAILED_DB_PROCESSING`, `FAILED_SYSTEM_CHECK_TIME`, `UNKNOWN_PAYMENT_ERROR`

### 카드 자동결제 빌링키 발급

- 400: `INVALID_CARD_NUMBER`, `NOT_SUPPORTED_CARD_TYPE`, `INVALID_CARD_PASSWORD`, `INVALID_CARD_EXPIRATION`, `INVALID_CARD_IDENTITY`,
  `INVALID_REJECT_CARD`, `INVALID_STOPPED_CARD`, `INVALID_BIRTH_DAY_FORMAT`, `NOT_REGISTERED_CARD_COMPANY`, `INVALID_EMAIL`,
  `NOT_SUPPORTED_METHOD`, `INVALID_REQUEST`, `INVALID_BILL_KEY_REQUEST`
- 403: `EXCEED_MAX_AUTH_COUNT`, `REJECT_CARD_COMPANY`, `REJECT_ACCOUNT_PAYMENT`
- 500: `COMMON_ERROR`

### 카드 자동결제 승인

- 400: `INVALID_STOPPED_CARD`, `INVALID_REJECT_CARD`, `INVALID_CARD_EXPIRATION`, `INVALID_CARD_NUMBER`, `INVALID_BILL_KEY_REQUEST`,
  `NOT_SUPPORTED_CARD_TYPE`, `DUPLICATED_ORDER_ID`, `NOT_MATCHES_CUSTOMER_KEY`, `INVALID_REQUEST`, `BELOW_MINIMUM_AMOUNT`, `INVALID_CARD_LOST_OR_STOLEN` 등
- 403: `REJECT_CARD_PAYMENT`, `REJECT_ACCOUNT_PAYMENT`, `REJECT_CARD_COMPANY`, `EXCEED_MAX_AUTH_COUNT`, `KYC_BLOCKED`, `INCORRECT_BASIC_AUTH_FORMAT`
- 500: `FAILED_INTERNAL_SYSTEM_PROCESSING`, `FAILED_DB_PROCESSING`, `FAILED_CARD_COMPANY_RESPONSE`

### 결제 승인 (`/v1/payments/confirm`)

- 공통 실패 코드는 위 "잔액 부족 / 한도 초과" 표와 같다. 추가로 `ALREADY_PROCESSED_PAYMENT`(400, 이미 처리된 결제),
  `NOT_FOUND_PAYMENT_SESSION`(404, 결제 세션 만료/없음), `NOT_AVAILABLE_PAYMENT`(400) 등이 있다.

### 결제 취소 (`/v1/payments/{paymentKey}/cancel`)

- 400: `ALREADY_CANCELED_PAYMENT`, `NOT_MATCHES_REFUNDABLE_AMOUNT`, `INVALID_REFUND_ACCOUNT_INFO`, `INVALID_REFUND_ACCOUNT_NUMBER`, `INVALID_BANK`,
  `REFUND_REJECTED`, `ALREADY_REFUND_PAYMENT`, `FORBIDDEN_BANK_REFUND_REQUEST`, `FAILED_CLOSED_ACCOUNT_REFUND`, `INVALID_CANCEL_REQUEST_ID`
- 403: `NOT_CANCELABLE_AMOUNT`, `NOT_CANCELABLE_PAYMENT`, `FORBIDDEN_CONSECUTIVE_REQUEST`, `EXCEED_MAX_REFUND_DUE`, `NOT_ALLOWED_PARTIAL_REFUND`, `EXCEED_CANCEL_LIMIT`
- 404: `NOT_FOUND_PAYMENT`
- 500: `FAILED_REFUND_PROCESS`, `FAILED_METHOD_HANDLING_CANCEL`, `FAILED_PARTIAL_REFUND`, `FAILED_INTERNAL_SYSTEM_PROCESSING`

### 공통 (모든 API)

- 401 `UNAUTHORIZED_KEY` (시크릿키 오류), 403 `INCORRECT_BASIC_AUTH_FORMAT` (Authorization 형식 오류), 400 `INVALID_API_KEY`

## 4. 에러를 일부러 일으키는 법 (`TossPayments-Test-Code` 헤더)

토스는 요청 헤더에 에러 코드를 넣으면 **그 에러를 그대로 돌려주는** 테스트 기능을 제공한다.
출처: [HTTP 헤더로 에러 테스트하기](https://www.tosspayments.com/blog/articles/dev-7)

```
TossPayments-Test-Code: REJECT_ACCOUNT_PAYMENT
```

- 값에는 위 에러 코드를 쓴다. 목록에 없는 값이면 `INVALID_TEST_CODE`(400) 가 온다.
- **테스트 시크릿키(`test_sk_...`)일 때만** 동작한다. 실제 키에서는 헤더가 무시된다.
- 문서 예시는 `/v1/payments/key-in`, `/v1/payments/confirm` 뿐이다. **빌링 결제(`/v1/billing/{billingKey}`)에서 헤더가 동작하는지는 문서로 확인되지 않았다.**
  (동작하지 않으면 토스가 평소처럼 성공을 돌려준다.)

### 우리 서버에서 쓰는 법

`/mmall/pe/pea/autoCharge.nhd` body 에 `tossTestCode` 를 넣어 보낸다. (Swagger 에는 숨겨져 있지만 body 로는 받는다)

```json
{ "mcustNo": "TEST0001", "chargeAmt": 3000, "orderName": "테스트", "tossTestCode": "REJECT_ACCOUNT_PAYMENT" }
```

- 서버가 시크릿키가 `test_` 로 시작할 때만 헤더로 붙인다 (`PEAAutoChargeServiceImpl.resolveTossTestCode`).
- POS 난수결제KEY 경로(`ChargeRanNum`)는 body 에 이 필드가 없어 쓸 수 없다.
- 시나리오별 추천 코드
  - 잔액 부족: `REJECT_ACCOUNT_PAYMENT`
  - 카드 한도 초과/잔액 부족: `REJECT_CARD_PAYMENT`
  - 일일 한도 초과: `EXCEED_MAX_ONE_DAY_AMOUNT`
  - 1회 출금 한도 초과: `EXCEED_MAX_ONE_TIME_WITHDRAW_AMOUNT`
  - 재등록 필요: `INVALID_ACCOUNT_INFO_RE_REGISTER`
  - 토스 서버 오류: `FAILED_INTERNAL_SYSTEM_PROCESSING`

## 5. 이 문서에 없는 것

- 브랜드페이, 링크페이, 셀러/지급대행, 에스크로, 현금영수증(국세청 `NTS_ERROR`) 에러는 자동충전과 관계가 없어 뺐다.
  필요하면 원문 [에러 코드 페이지](https://docs.tosspayments.com/reference/error-codes) 를 본다.
- 코드별 한글/영문 `message` 원문은 싣지 않았다.
