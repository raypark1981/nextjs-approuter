// 자바 hmfrnt.web.ResultData<T> 응답 모양과, 그 응답에서 data 를 꺼내는 공용 함수.
// 각 화면의 services/*Api.ts 가 같이 씁니다.

export interface ResultData<TData> {
  result: "SUCCESS" | "FAIL";
  message: string;
  data: TData | null;
}

// 응답이 FAIL 이거나 data 가 없으면 서버가 준 메시지로 에러를 던지고, 성공이면 data 를 돌려줍니다.
export function unwrapResult<TData>(response: ResultData<TData>, fallbackMessage: string): TData {
  if (response.result !== "SUCCESS" || response.data === null) {
    throw new Error(response.message || fallbackMessage);
  }

  return response.data;
}
