import PlaceholderQrCode from "@/components/placeholder-qr-code";

// 자동충전 앱 설치 게이트 - PC(웹) 화면 (H_ETC_CHA1_110). H.Point 앱으로 이어지는 QR 코드를 보여줍니다.
// 계열사 주문서가 PC일 때 이 화면이 뜹니다. (모바일은 features/app/auto-charge 의 AutoChargeView)
// 회사 프로젝트의 AppInstallQrView 에 해당합니다.
// TODO: 지금 QR 은 자리표시(스캔 안 됨)입니다. 앱 딥링크가 정해지면 qrcode.react 로 실제 QR 을 만듭니다.
export function AppInstallQrView() {
  return (
    <>
      <section className="mt-6 text-center">
        <h1 className="text-2xl font-bold leading-snug text-zinc-900">
          자동충전 설정은
          <br />
          H.Point 앱에서 진행돼요
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-500">
          잔액 부족 걱정 없이 자동 충전을 설정하고
          <br />
          편리하게 결제하세요.
        </p>
      </section>

      <section className="mt-10 flex flex-col items-center">
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <PlaceholderQrCode />
        </div>
        <p className="mt-5 text-base font-semibold text-zinc-900">
          휴대폰 카메라로 QR 코드를 스캔해 주세요
        </p>
        <p className="mt-2 text-center text-sm leading-6 text-zinc-500">
          앱이 설치되어 있으면 자동충전 설정 화면으로,
          <br />
          설치되어 있지 않으면 앱 설치 안내 페이지로 이동합니다.
        </p>
      </section>
    </>
  );
}
