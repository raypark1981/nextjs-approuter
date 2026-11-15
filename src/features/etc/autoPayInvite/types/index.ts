// 자동충전 앱 설치 게이트 화면(/etc/autoPay-invite)이 쓰는 API 응답 타입.

// 자동충전 사용 여부. 자바 AP_AUTO_CHRG_REQ_DTL.AUTO_CHRG_YN (1/2순위 계좌 설정 테이블)과 같은 값입니다.
// 아직 한 번도 설정한 적이 없는 고객은 이 행이 없어서 "N"으로 봅니다.
export type AutoChargeYn = "Y" | "N";

// autoChargeInquiry.nhd 응답(PEAAutoChrgReqDtlVO) 중 이 화면이 쓰는 필드. 값이 없으면 서버가 필드를 생략합니다.
export interface AutoChargeSettingResponse {
  autoChrgYn?: AutoChargeYn;
}
