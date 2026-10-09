// ↑ 이 파일에는 맨 위에 "use client"가 없습니다 — 그래서 이 파일은 [서버 컴포넌트]입니다.
//
// [2026-09 변경] 예전엔 여기서 fetchChargeMethods()로 Next.js 서버가 직접 자바 API를 호출해서
// props로 넘겨줬는데, 이제는 데이터를 서버가 아니라 [클라이언트]가 axios POST로 직접 받아오도록
// 바뀌어서 이 파일은 더 이상 fetch를 하지 않습니다. <ChargeForm />(클라이언트 컴포넌트)이
// 마운트된 후 스스로 자바 API(/pe/peb/chargeWebInfo.nhd)를 호출합니다.
// 이 파일은 이제 정적인 상단 배너 + <ChargeForm /> 배치만 담당하는 얇은 셸입니다.

import SiteHeader from "@/components/site-header";
import ChargeForm from "@/components/charge-form";

export default function ChargePage() {
  return (
    <div className="min-h-full bg-zinc-50">
      {/* <SiteHeader /> */}

      <section className="bg-indigo-600 py-16 text-center text-white">
        <h1 className="text-3xl font-bold">포인트 충전하기</h1>
        <p className="mt-3 text-sm leading-6 text-indigo-100">
          포인트를 쌓는 스마트한 방법!
          <br />
          다양한 방법으로 간편하게 포인트를 충전하세요
        </p>
      </section>

      {/* [클라이언트 컴포넌트] 이제 props 없이 자체적으로 데이터를 받아옵니다. */}
      <ChargeForm />
    </div>
  );
}
