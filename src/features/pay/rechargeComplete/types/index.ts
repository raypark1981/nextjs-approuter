// 충전 완료 화면(/pay/rechargePay/complete)이 쓰는 API 응답 타입.

// 충전 결과 조회 응답 (chargeResult.nhd)
export interface ChargeResult {
  aprvlLedgNo: string;
  // 충전된 포인트 (AP_TRAN_LEDG_PTC_DTL.OCRN_PNT)
  chargeAmount: number;
  // 충전 전 포인트 (AP_TRAN_LEDG_DTL.BEF_RMND_PNT)
  beforePnt: number;
  // 충전 후 포인트 (충전 전 + 충전된 포인트)
  afterPnt: number;
}
