// 자동충전 앱 설치 게이트 - 모바일 화면 (H_ETC_CHA1_100). 계열사 주문서가 모바일 웹/앱일 때 뜹니다. (PC 는 auto-pay-invite-pc-view.tsx)
// "h.point앱으로 이동합니다" 안내와 Google Play / App Store 버튼이 있고, 버튼은 각 OS 의 딥링크로 이동합니다.

// TODO(딥링크): 안드로이드/아이폰 딥링크(앱 실행 → 미설치면 스토어)는 정해지면 알려주기로 해서 비워 뒀습니다. 지금은 눌러도 이동하지 않습니다.
const GOOGLE_PLAY_DEEP_LINK = "#";
const APP_STORE_DEEP_LINK = "#";

// h.point 앱 아이콘 자리. 공식 앱 아이콘 에셋이 준비되면 이미지로 교체하세요.
function HpointAppIconPlaceholder() {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-20 w-20 items-center justify-center rounded-2xl bg-indigo-700 text-5xl font-bold text-white"
    >
      h
      <span className="absolute right-3 top-3 h-4 w-4 rounded-full bg-green-400" />
    </div>
  );
}

const STORE_BUTTON_CLASS_NAME =
  "flex flex-1 items-center justify-center rounded-lg border border-zinc-300 bg-white py-4 text-sm font-semibold text-zinc-900";

export default function AutoPayInviteMobileView() {
  return (
    <section className="mt-16 flex flex-col items-center text-center">
      <HpointAppIconPlaceholder />

      <h1 className="mt-10 text-xl leading-8 text-zinc-900">
        자동충전을 위해
        <br />
        <strong className="font-bold">h.point앱으로 이동합니다.</strong>
      </h1>
      <p className="mt-4 text-sm leading-6 text-zinc-500">자동충전은 h.point APP 에서 설정할 수 있어요.</p>

      {/* TODO: 스토어 아이콘(Google Play 삼각형, Apple 로고) 에셋이 준비되면 글자 앞에 넣어주세요 */}
      <div className="mt-12 flex w-full gap-3">
        <a href={GOOGLE_PLAY_DEEP_LINK} className={STORE_BUTTON_CLASS_NAME}>
          Google Play
        </a>
        <a href={APP_STORE_DEEP_LINK} className={STORE_BUTTON_CLASS_NAME}>
          App Store
        </a>
      </div>
    </section>
  );
}
