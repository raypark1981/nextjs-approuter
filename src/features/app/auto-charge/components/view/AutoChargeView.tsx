"use client";
// 자동충전 앱 설치 게이트 - 모바일 화면 (H_ETC_CHA1_100). 계열사 주문서가 모바일 웹/앱일 때 뜹니다. (PC 는 features/app/app-install-qr 의 AppInstallQrView)
// 회사 프로젝트의 AutoChargeView 에 해당합니다. 회사 코드(executeApp / launchApp / lowVerMove)의 동작을 그대로 옮겼습니다.
//
// 화면이 뜨고 3초 뒤 H.Point 앱을 자동으로 실행합니다.
//  - Android : intent://{scheme}#Intent;scheme=hpoint;package=kr.co.hpoint.hdgm;end  (앱이 없으면 브라우저가 구글플레이로 안내)
//  - iOS     : hpoint://{scheme}
//  - 그 밖의 기기: 앱 다운로드 안내 페이지(OTHER_DEVICES_URL)
//  - Android 4.x 이하: 앱 지원이 종료되어 안내 후 홈(/)으로 이동
// {scheme} 은 주소의 ?scheme= 값(예: autoChrgSettingPtnr)이고, 없으면 appMain 입니다.
// 화면의 Google Play / App Store 버튼은 스토어 주소로 바로 이동합니다.

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

// 실제 H.Point 앱의 스토어 주소 (회사 코드와 동일)
const GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=kr.co.hpoint.hdgm";
const APP_STORE_URL = "https://itunes.apple.com/kr/app/h-point/id1255389331?l=ko&ls=1&mt=8";

const ANDROID_PACKAGE_NAME = "kr.co.hpoint.hdgm";

// 앱을 실행할 수 없는 기기(PC 등)를 보내는 앱 다운로드 안내 페이지. H.Point 서비스 쪽 주소라 이 프로토타입에는 없습니다. (로컬에서는 404)
const OTHER_DEVICES_URL = "/cu/main/index.nhd?appDown=Y";

// 화면이 뜬 뒤 앱을 자동 실행하기까지 기다리는 시간
const APP_LAUNCH_DELAY_MS = 3000;

// Android 1.x ~ 4.x 는 앱 지원이 종료되었습니다. ("Android 10." 은 걸리지 않도록 마침표까지 확인)
function isLowAndroidVersion(userAgent: string): boolean {
  return /Android [1-4]\./.test(userAgent);
}

// 기기에 맞는 앱 실행 주소를 만듭니다. (회사 코드의 executeApp / launchApp)
function resolveAppLaunchUrl(scheme: string | null, userAgent: string): string {
  const appLink = scheme || "appMain";
  const isAndroid = /Android/i.test(userAgent);
  const isIos = /iPhone|iPad/i.test(userAgent);

  if (isAndroid) {
    return `intent://${appLink}#Intent;scheme=hpoint;package=${ANDROID_PACKAGE_NAME};end`;
  }

  if (isIos) {
    return `hpoint://${appLink}`;
  }

  return OTHER_DEVICES_URL;
}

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

export function AutoChargeView() {
  const scheme = useSearchParams().get("scheme");

  // 스토어 버튼: 해당 스토어 주소로 이동합니다. (회사 코드의 handleMoveAppClick)
  function handleMoveAppClick(url: string) {
    window.location.href = url;
  }

  // 화면이 뜨고 3초 뒤 앱을 실행합니다. 화면을 떠나면 타이머를 정리합니다.
  useEffect(() => {
    const userAgent = navigator.userAgent;

    if (isLowAndroidVersion(userAgent)) {
      // TODO 회사: HDialog.alert 로 교체. 안내 문구 뒤쪽("... 휴대기기 설정메뉴에서 OS 버전 ...")은 회사 코드에서 전체를 확인해 맞춰 주세요.
      window.alert("안드로이드 OS 5.0 미만 버전은 APP 지원이 종료되어 설치가 불가합니다.\n(갤럭시 S3, 노트2, LG G3 등)");
      window.location.replace("/");
      return;
    }

    const timerId = setTimeout(() => {
      window.location.href = resolveAppLaunchUrl(scheme, userAgent);
    }, APP_LAUNCH_DELAY_MS);

    return () => clearTimeout(timerId);
  }, [scheme]);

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
        <button type="button" onClick={() => handleMoveAppClick(GOOGLE_PLAY_URL)} className={STORE_BUTTON_CLASS_NAME}>
          Google Play
        </button>
        <button type="button" onClick={() => handleMoveAppClick(APP_STORE_URL)} className={STORE_BUTTON_CLASS_NAME}>
          App Store
        </button>
      </div>
    </section>
  );
}
