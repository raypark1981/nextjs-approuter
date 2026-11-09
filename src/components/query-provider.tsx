"use client";
// [클라이언트 컴포넌트] TanStack Query 를 앱 전체에서 쓰게 해주는 Provider. app/layout.tsx 에서 children 을 감쌉니다.

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

export default function QueryProvider({ children }: { children: ReactNode }) {
  // QueryClient 는 렌더마다 새로 만들면 캐시가 날아가서, state 로 한 번만 만들어 둡니다.
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // 화면 포커스가 돌아올 때마다 자동 재조회하면 인증 화면 등에서 의도치 않은 호출이 생겨 꺼둡니다.
            refetchOnWindowFocus: false,
            retry: false,
          },
        },
      }),
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
