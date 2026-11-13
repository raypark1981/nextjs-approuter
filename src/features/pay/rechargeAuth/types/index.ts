// 충전 인증 화면(/pay/rechargeAuth)이 쓰는 API 응답 타입.

import type { ChargeAuthStatus } from "@/features/pay/rechargePay/types";

// 충전 인증 상태 조회 응답 (chargeAuthStatus.nhd, 승인 테스트 chargeAuthApproveTest.nhd 도 같은 모양)
export interface ChargeAuthStatusResult {
  authId: string;
  // PENDING=앱 인증 대기, APPROVED=앱에서 승인됨, EXPIRED=시간 만료
  status: ChargeAuthStatus;
  // 인증 남은 시간(초)
  remainSec: number;
  // QR(바코드)로 만들 값. 인증 대기(PENDING)일 때만 내려오고, 승인/만료 응답에는 없습니다.
  // hpoint://chrgAuthPtnr?msg=(퍼센트 인코딩된 안내 문구)&vlidEndDtm=(만료 시각 yyyyMMddHHmmss)
  qrValue?: string;
}

// 충전 실행 응답 (chargeExecute.nhd). 승인원장번호로 충전 완료 화면이 충전 전/후 포인트를 조회합니다.
export interface ChargeExecuteResult {
  aprvlLedgNo: string;
}
