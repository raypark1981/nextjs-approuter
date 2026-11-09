// 자바 API를 부르는 공용 클라이언트. 각 화면의 services/*Api.ts 가 이걸 통해서만 서버를 부릅니다.
// (회사 프로젝트의 '@/lib/api/apiClient' 와 같은 자리입니다. 회사에서는 그쪽 apiClient 로 바꿔 쓰면 됩니다.)
//
// post/get 은 axios 응답 껍데기(response.data)를 벗겨서 "서버가 내려준 JSON 그대로"를 돌려줍니다.
// 그래서 호출하는 쪽은 `const response = await apiClient.post<...>(...)` 뒤에 바로 response.result 를 봅니다.
// 브라우저(클라이언트 컴포넌트)에서만 호출합니다.

import axios, { type AxiosRequestConfig } from "axios";

const JAVA_API_HOST = process.env.NEXT_PUBLIC_JAVA_API_HOST;

// 자바 컨텍스트 경로. 모든 API 주소 앞에 붙습니다.
const JAVA_API_CONTEXT_PATH = "/mmall";

function buildApiUrl(apiPath: string): string {
  if (!JAVA_API_HOST) {
    throw new Error("환경변수(NEXT_PUBLIC_JAVA_API_HOST)가 설정되지 않았습니다. .env.local을 확인해주세요.");
  }

  return `${JAVA_API_HOST}${JAVA_API_CONTEXT_PATH}${apiPath}`;
}

export const apiClient = {
  async post<TResponse>(apiPath: string, body?: unknown, config?: AxiosRequestConfig): Promise<TResponse> {
    const response = await axios.post<TResponse>(buildApiUrl(apiPath), body, config);
    return response.data;
  },

  async get<TResponse>(apiPath: string, config?: AxiosRequestConfig): Promise<TResponse> {
    const response = await axios.get<TResponse>(buildApiUrl(apiPath), config);
    return response.data;
  },
};
