// 충전 인증 화면(/pay/rechargeAuth)이 쓰는 API 응답 타입.

import type { ChargeAuthPushResult, ChargeAuthStatus } from "@/features/pay/rechargePay/types";

// 충전 인증 상태 조회 응답 (chargeAuthStatus.shd, 승인 테스트 chargeAuthApproveTest.shd 도 같은 모양)
export interface ChargeAuthStatusResult {
  authId: string;
  // PENDING=앱 인증 대기, APPROVED=앱에서 승인됨, EXPIRED=시간 만료
  status: ChargeAuthStatus;
  // 인증 남은 시간(초)
  remainSec: number;
  // QR(바코드)로 만들 값. 인증 대기(PENDING)일 때만 내려오고, 승인/만료 응답에는 없습니다.
  // hpoint://chrgAuthPtnr?msg=(퍼센트 인코딩된 안내 문구)&vlidEndDtm=(만료 시각 yyyyMMddHHmmss)&authId=(인증 요청번호)
  qrValue?: string;
}

// 인증 다시 보내기 응답 (chargeAuthResend.nhd). 새 인증 요청을 만들었으면 인증 요청 응답(chargeAuthPush.nhd)과 같은 값이 오고,
// 이전 요청이 이미 서버에서 지워졌으면 status=EXPIRED 만 옵니다. (이 경우 화면은 충전하기 화면에서 처음부터 다시 진행)
export interface ChargeAuthResendResult extends Partial<Omit<ChargeAuthPushResult, "status">> {
  status: ChargeAuthStatus;
}

// 충전 실행 응답 (chargeExecute.shd). 승인원장번호로 충전 완료 화면이 충전 전/후 포인트를 조회합니다.
export interface ChargeExecuteResult {
  aprvlLedgNo: string;
}
