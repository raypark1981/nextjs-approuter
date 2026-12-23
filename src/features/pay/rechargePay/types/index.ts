// 충전 화면(/pay/rechargePay)이 쓰는 API 요청/응답 타입.

// 자바 hmfrnt.web.ResultData<T> 응답 모양은 공용 파일에 있습니다. (기존 import 경로가 깨지지 않게 다시 내보냅니다)
export type { ResultData } from "@/lib/api/resultData";

// ── 충전 화면 초기 설정값 (chargeInit.nhd) ──────────────────────────────

// 연동계좌(1순위 계좌) 1건
export interface ChargeInitLinkedAccount {
  // 충전계좌 순번(AP_CUST_CHRG_ACNT_MNG.ACNT_SEQ). [충전하기]가 이 값을 서버에 넘겨 계좌 정보를 찾게 합니다.
  acntSeq: number;
  bankName: string;
  maskedAcntNo: string;
  // 충전 우선순위 (1 = 1순위)
  priority: number;
}

// 충전 유의사항 1건
export interface ChargeInitNotice {
  title: string;
  content: string;
}

// 캠페인 1건 (CP_CAMP_MST + CP_OFR_MST 조회 결과 1행)
export interface ChargeInitCampaign {
  campId: string;
  // 캠페인 문구. 예: "h.point 5만원 이상 충전 시 3% 추가 적립"
  campCntn: string;
  // 캠페인 기간 문구(괄호 포함). 예: "(26년10월30일~11월20일)" - 연도 생략 규칙은 서버가 적용해서 내려줍니다.
  campDate: string;
  // 혜택 유형 구분코드 (화면에서는 쓰지 않음)
  ofrTypeGbcd?: string;
}

export interface ChargeInit {
  // 충전 가능 금액(P). 입력 금액이 이 값을 넘으면 [충전하기]를 막습니다.
  chrgAvalPnt: number;
  // 현재 잔액(P)
  avalPnt: number;
  // 진행 중인 충전 캠페인 목록. 비어 있으면 배너를 숨기고, 여러 건이면 건수만큼 배너를 반복해서 보여줍니다.
  campaignList?: ChargeInitCampaign[] | null;
  // 연동계좌. 서버가 값을 안 주면(null/없음) 연동계좌가 없는 회원입니다.
  linkedAcnt?: ChargeInitLinkedAccount | null;
  // 자동충전 설정 여부. "N"(설정 이력 없음 포함)이면 화면이 안내 팝업을 띄우고, [확인]을 누르면 충전 화면을 벗어납니다.
  autoChrgYn: "Y" | "N";
  noticeList?: ChargeInitNotice[] | null;
}

// ── 충전 인증 요청 (chargeAuthPush.nhd) ────────────────────────────────

// PENDING=앱 인증 대기, APPROVED=앱에서 승인됨, EXPIRED=시간 만료
export type ChargeAuthStatus = "PENDING" | "APPROVED" | "EXPIRED";

export interface ChargeAuthPushRequest {  // 충전 금액(원)
  chargeAmount: number;
  // 충전에 쓸 연동계좌 순번 (서버가 이 고객의 충전계좌에서 은행명/끝 4자리를 조회해 푸시 문구를 만듭니다)
  acntSeq: number;
}

export interface ChargeAuthPushResult {
  authId: string;
  status: ChargeAuthStatus;
  // 인증 남은 시간(초)
  remainSec: number;
  // 앱 푸시 발송 여부 (Y=보냄, N=발송 실패)
  pushYn: "Y" | "N";
  // 앱 푸시 문구
  pushMessage: string;
  // QR(바코드)로 만들 값: hpoint://chrgAuthPtnr?msg=(퍼센트 인코딩된 안내 문구)&vlidEndDtm=(만료 시각 yyyyMMddHHmmss)&authId=(인증 요청번호)
  qrValue: string;
}
