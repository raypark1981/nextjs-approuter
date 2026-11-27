"use client";
// [클라이언트 컴포넌트] 충전 인증 화면 ("h.point 앱 알림 또는 QR 스캔으로 인증을 진행해주세요").
//
// 충전 화면(/pay/rechargePay)에서 [충전하기]를 누르면 서버가 앱 푸시를 (가상으로) 보내고,
// 이 화면으로 넘어옵니다. (설계도 13번 → 16번 화면)
// 이 화면은 서버(자바 API)에 인증 상태를 2초 간격으로 물어봐서(폴링) 앱에서 인증이 끝났는지 확인합니다.
// 서버는 인증 시작 후 3분 안에 이 고객의 간편인증 이력(CU_SIMP_CERT_HIS)이 생겼는지로 완료를 판단합니다.
//   - PENDING  : 앱 인증 대기. 남은 시간 타이머가 줄어듭니다.
//   - APPROVED : 앱에서 인증 완료 → "인증이 완료되었어요" 화면 (자동으로 넘어감)
//   - EXPIRED  : 시간이 지남 → [인증 다시 보내기]로 새 푸시를 보냅니다.
// [인증 완료] 버튼은 "자동으로 인증 처리가 안 될 경우" 사용자가 직접 지금 상태를 한 번 더 확인하는 버튼입니다.
//
// URL 파라미터: authId(인증 요청번호), ptcoOrigin 등 제휴사가 붙여 준 값(그대로 이어 붙임). 정의는 src/lib/charge-auth-api.ts 참고.
//               충전 금액/연동계좌 순번은 URL에 없습니다. 첫 인증 요청 때 서버(Redis)에 저장돼 있고, [인증 다시 보내기]도 authId 만 보냅니다.
//
// 인증이 끝나면(APPROVED) 이 화면이 바로 충전 API(chargeExecute.nhd)를 부르고, 받은 승인원장번호(aprvlLedgNo)를 들고
// 충전 완료 화면(/pay/rechargePay/complete)으로 넘어갑니다. 충전 전/후 포인트 표시와 제휴사에 결과 전달은 그 화면이 합니다.
// 충전이 실패하면 이 화면에 머물면서 [다시 시도]를 보여줍니다. (서버는 같은 인증으로 충전을 한 번만 합니다)

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import HpointWebviewFrame from "@/components/hpoint-webview-frame";
import PlaceholderQrCode from "@/components/placeholder-qr-code";
import { isDevelopmentAppEnv } from "@/lib/app-hosts";
import {
  APRVL_LEDG_NO_PARAM,
  AUTH_EXPIRED_PARAM,
  AUTH_ID_PARAM,
  PUSH_YN_PARAM,
  approveChargeAuthForTest,
} from "@/lib/charge-auth-api";
import { useExecuteCharge, useRechargeAuth, useResendChargeAuth } from "@/features/pay/rechargeAuth/hook/useRechargeAuth";
import type { ChargeAuthStatusResult } from "@/features/pay/rechargeAuth/types";
import { NO_RECEIVER_NOTICE, buildResultPayload, sendResultAndClose } from "@/lib/partner-message";
import { pickFlowParams } from "@/lib/register-account-flow";

// 인증 상태를 서버에 물어보는 간격 (자동충전 ON 폴링과 같은 2초)
const POLL_INTERVAL_MS = 2000;
// 폴링이 이만큼 연달아 실패하면 서버에 문제가 있다고 보고 멈춥니다. (한 번 삐끗한 건 다음 폴링에서 회복)
const MAX_POLL_FAILURES = 3;

// CHECKING: 첫 상태를 아직 못 받음 / WAITING: 앱 인증 대기 / APPROVED: 승인됨 / EXPIRED: 시간 만료 / ERROR: 서버 오류
type AuthPhase = "CHECKING" | "WAITING" | "APPROVED" | "EXPIRED" | "ERROR";

// ▶ 옮기는 순서 1. formatRemainTime (다른 것에 의존하지 않는 순수 함수라 제일 먼저)
// 남은 초를 "03:44" 모양으로 바꿉니다.
function formatRemainTime(remainSec: number): string {
  const minutes = Math.floor(remainSec / 60);
  const seconds = remainSec % 60;

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function RechargeAuthPage() {
  // useSearchParams는 Suspense 경계 안에서 써야 합니다 (다른 화면들과 같은 방식)
  return (
    <Suspense>
      <RechargeAuthContent />
    </Suspense>
  );
}

// ▶ 옮기는 순서 (함수와 useEffect 기준. 위에서 아래로 만들면 앞 단계가 뒤 단계에 쓰이도록 정리했습니다)
//   0. 먼저 상수/타입(AuthPhase)과 useState/useRef(authId, authPhase, expiresAtMs, nowMs, qrValue, noticeMessage, isBusy, pollFailureCountRef)를 만든다
//   1. formatRemainTime        2. applyStatus            3. useEffect 폴링          4. useEffect 타이머
//   5. handleCheckNow          6. handleResend           7. handleApproveForTest    8. runCharge
//   9. useEffect 충전 실행(인증 완료 시)                  10. 마지막에 화면(return) - 충전 중 화면 → 대기 화면 순서
function RechargeAuthContent() {
  const router = useRouter();
  const resendChargeAuthMutation = useResendChargeAuth();
  const executeChargeMutation = useExecuteCharge();
  const searchParams = useSearchParams();

  // [클라이언트 state] 지금 확인하고 있는 인증 요청번호. [인증 다시 보내기]를 하면 새 번호로 바뀝니다.
  // 처음 값만 URL에서 읽고, 이후에는 이 state가 기준입니다.
  const [authId, setAuthId] = useState<string | null>(() => searchParams.get(AUTH_ID_PARAM));
  const [authPhase, setAuthPhase] = useState<AuthPhase>(authId === null ? "ERROR" : "CHECKING");

  // 인증 상태 조회 훅. 저절로 호출되지 않고, 아래 폴링 함수(checkStatus)와 [인증 완료] 버튼이 refetch 를 불러야 서버에 묻습니다.
  // (훅은 이렇게 컴포넌트 맨 위에서 한 번만 부르고, 함수 안에서는 훅이 돌려준 refetch 를 씁니다)
  const { refetch: refetchAuthStatus } = useRechargeAuth(authId);

  // [클라이언트 state] 인증이 만료되는 시각(밀리초)과 "지금" 시각. 1초마다 지금 시각을 갱신해서 남은 시간을 줄입니다.
  // (렌더링 중에 Date.now()를 부르면 안 되어서, 지금 시각도 state로 들고 있습니다)
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(0);

  // [클라이언트 state] QR(바코드)로 그릴 값. 상태 조회(chargeAuthStatus) 응답으로 받고, 아직 못 받았으면 null 입니다. (그동안은 자리표시 그림)
  // 승인/만료 응답에는 값이 없지만, 만료 후에도 흐리게 보이도록 마지막으로 받은 값을 그대로 둡니다.
  const [qrValue, setQrValue] = useState<string | null>(null);

  // [클라이언트 state] 화면에 보여줄 안내 문구 / 버튼 요청이 진행 중인지(중복 클릭 방지)
  // 앱 푸시를 못 보냈으면(pushYn=N) 처음부터 QR 인증을 안내합니다.
  const [noticeMessage, setNoticeMessage] = useState(() => {
    if (authId === null) {
      return "인증 요청번호가 없어요. 충전 화면에서 다시 시작해주세요.";
    }

    return searchParams.get(PUSH_YN_PARAM) === "N"
      ? "앱 알림을 보내지 못했어요. QR 코드로 인증해주세요."
      : "";
  });
  const [isBusy, setIsBusy] = useState(false);

  // 폴링이 연달아 실패한 횟수. 화면에 안 보이는 값이라 state가 아니라 ref로 둡니다.
  const pollFailureCountRef = useRef(0);
  // 충전을 이미 요청한 인증 요청번호. 인증 완료 화면이 다시 그려져도 충전 요청이 두 번 나가지 않게 막습니다. (이것도 화면에 안 보이는 값이라 ref)
  const chargeRequestedAuthIdRef = useRef<string | null>(null);

  // ▶ 옮기는 순서 2. applyStatus (3 폴링, 5 handleCheckNow, 7 handleApproveForTest가 모두 이 함수를 부르므로 먼저)
  // 서버가 알려 준 상태를 화면 state에 반영합니다. (폴링과 [인증 완료] 버튼이 같이 씁니다)
  function applyStatus(statusResult: ChargeAuthStatusResult) {
    pollFailureCountRef.current = 0;

    if (statusResult.qrValue !== undefined) {
      setQrValue(statusResult.qrValue);
    }

    if (statusResult.status === "APPROVED") {
      setAuthPhase("APPROVED");
      setNoticeMessage("");
      return;
    }

    if (statusResult.status === "EXPIRED") {
      // 1초 타이머가 멈춘 상태라 마지막 표시가 00:01에 머물 수 있어서, 남은 시간을 0으로 맞춰 둡니다.
      const expiredMs = Date.now();
      setNowMs(expiredMs);
      setExpiresAtMs(expiredMs);
      setAuthPhase("EXPIRED");
      setNoticeMessage("인증 시간이 지났어요. [인증 다시 보내기]를 눌러주세요.");
      return;
    }

    // 만료 시각은 "처음 한 번만" 서버의 남은 시간으로 잡습니다. 이후 폴링 응답으로 다시 잡으면 서버가 주는 초 단위 값과
    // 응답 지연 때문에 1초 타이머가 줄여 놓은 숫자가 위아래로 튀어서 화면이 버벅입니다. (실제 만료는 서버가 EXPIRED 로 알려 줍니다)
    // 폴링 effect 가 들고 있는 applyStatus 는 예전 렌더링의 것이라 expiresAtMs 를 직접 읽지 않고, 함수 형태로 이전 값을 받아 확인합니다.
    // 재전송([인증 다시 보내기])은 아래 handleResend 쪽에서 새 만료 시각을 직접 덮어씁니다.
    const currentMs = Date.now();
    setNowMs(currentMs);
    setExpiresAtMs((previousExpiresAtMs) => previousExpiresAtMs ?? currentMs + statusResult.remainSec * 1000);
    setAuthPhase("WAITING");
  }

  // ▶ 옮기는 순서 3. useEffect 폴링 (applyStatus와 useRechargeAuth 훅의 refetch를 쓰고, 아래 isPolling 값이 필요)
  // [클라이언트 폴링] 인증 대기 중에는 2초마다 서버에 인증 상태를 물어봅니다.
  // 승인/만료/오류로 바뀌거나 화면을 떠나면 타이머를 멈추고, 늦게 도착한 응답이 state를 덮어쓰지 않게 막습니다.
  const isPolling = authPhase === "CHECKING" || authPhase === "WAITING";

  useEffect(() => {
    if (authId === null || !isPolling) {
      return;
    }

    let isCancelled = false;

    async function checkStatus() {
      // refetch 는 실패해도 예외를 던지지 않고 결과 안에 error 를 담아 돌려줍니다. 그래서 try/catch 대신 isError 로 확인합니다.
      const statusQuery = await refetchAuthStatus();

      if (isCancelled) {
        return;
      }

      if (statusQuery.isError || statusQuery.data === undefined) {
        pollFailureCountRef.current += 1;
        console.error("[클라이언트] 충전 인증 상태 확인 실패", statusQuery.error);

        if (pollFailureCountRef.current >= MAX_POLL_FAILURES) {
          setAuthPhase("ERROR");
          setNoticeMessage(statusQuery.error?.message ?? "인증 상태를 확인하지 못했어요. 다시 시도해주세요.");
        }
        return;
      }

      applyStatus(statusQuery.data);
    }

    checkStatus();
    const pollTimerId = setInterval(checkStatus, POLL_INTERVAL_MS);

    return () => {
      isCancelled = true;
      clearInterval(pollTimerId);
    };
  }, [authId, isPolling, refetchAuthStatus]);

  // ▶ 옮기는 순서 4. useEffect 타이머 (nowMs를 갱신. 바로 아래 remainSec 계산이 이 값을 씁니다)
  // [클라이언트 타이머] 인증 대기 중에는 1초마다 "지금 시각"을 갱신해서 남은 시간이 줄어들게 합니다.
  useEffect(() => {
    if (authPhase !== "WAITING") {
      return;
    }

    const tickTimerId = setInterval(() => setNowMs(Date.now()), 1000);

    return () => clearInterval(tickTimerId);
  }, [authPhase]);

  const remainSec = 
  expiresAtMs === null ? null : Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000));

  // ▶ 옮기는 순서 5. handleCheckNow (applyStatus와 useRechargeAuth 훅의 refetch 사용)
  // [클라이언트 함수] [인증 완료] 클릭 → 지금 상태를 한 번 더 확인
  // 앱에서 승인했는데 아직 폴링이 못 따라잡았을 때 눌러 보는 버튼입니다.
  async function handleCheckNow() {
    if (authId === null) {
      return;
    }

    setIsBusy(true);
    setNoticeMessage("");

    try {
      const statusQuery = await refetchAuthStatus();

      if (statusQuery.isError || statusQuery.data === undefined) {
        console.error("[클라이언트] 충전 인증 상태 확인 실패", statusQuery.error);
        setNoticeMessage(statusQuery.error?.message ?? "인증 상태를 확인하지 못했어요.");
        return;
      }

      applyStatus(statusQuery.data);

      if (statusQuery.data.status === "PENDING") {
        setNoticeMessage("아직 앱에서 인증이 확인되지 않았어요. 앱 알림을 확인해주세요.");
      }
    } finally {
      setIsBusy(false);
    }
  }

  // ▶ 옮기는 순서 6. handleResend (useResendChargeAuth 훅과 services의 resendChargeAuth가 먼저 있어야 함)
  // [클라이언트 함수] [인증 다시 보내기] 클릭 → 이전 요청번호(authId)만 보내 새 인증 요청(앱 푸시 재발송)을 받고, 새 요청번호로 다시 폴링
  // 금액/연동계좌 순번은 보내지 않습니다. 서버가 처음 인증 요청 때 Redis 에 저장해 둔 값으로 새 요청을 만듭니다.
  async function handleResend() {
    if (authId === null) {
      return;
    }

    setIsBusy(true);
    setNoticeMessage("");

    try {
      const authResult = await resendChargeAuthMutation.mutateAsync(authId);

      // 서버에서 이전 인증 요청이 이미 지워졌으면(만료 후 여유 시간도 지남) 금액/계좌를 알 수 없어서 새로 만들 수 없습니다.
      // 충전하기 화면으로 돌려보내 처음부터 다시 진행하게 합니다. (제휴사가 붙여 준 값은 그대로 이어 붙임, replace 라 뒤로 가기로 돌아오지 않음)
      if (authResult.status === "EXPIRED" || !authResult.authId || authResult.remainSec === undefined) {
        const restartParams = pickFlowParams(new URLSearchParams(searchParams.toString()));
        restartParams.set(AUTH_EXPIRED_PARAM, "1");
        router.replace(`/pay/rechargePay?${restartParams.toString()}`);
        return;
      }

      // 새 요청번호를 주소에도 반영해서, 새로고침해도 새 인증 요청을 이어서 확인하게 합니다.
      const nextParams = new URLSearchParams(searchParams.toString());
      nextParams.set(AUTH_ID_PARAM, authResult.authId);
      router.replace(`?${nextParams.toString()}`);

      const currentMs = Date.now();
      setNowMs(currentMs);
      setExpiresAtMs(currentMs + authResult.remainSec * 1000);
      pollFailureCountRef.current = 0;
      setQrValue(authResult.qrValue ?? null);
      setAuthId(authResult.authId);
      setAuthPhase("WAITING");
      setNoticeMessage(
        authResult.pushYn === "N" ? "앱 알림을 보내지 못했어요. QR 코드로 인증해주세요." : "앱 알림을 다시 보냈어요.",
      );
    } catch (error) {
      console.error("[클라이언트] 충전 인증 재요청 실패", error);
      setNoticeMessage(error instanceof Error ? error.message : "인증 요청 중 오류가 발생했어요.");
    } finally {
      setIsBusy(false);
    }
  }

  // ▶ 옮기는 순서 7. handleApproveForTest (개발용이라 회사 소스에는 안 옮겨도 됨. applyStatus 사용)
  // [클라이언트 함수] [개발용] 앱 인증 없이 승인 처리 (개발 전용 버튼)
  async function handleApproveForTest() {
    if (authId === null) {
      return;
    }

    setIsBusy(true);

    try {
      applyStatus(await approveChargeAuthForTest(authId));
    } catch (error) {
      console.error("[클라이언트] 충전 인증 승인(테스트) 실패", error);
      setNoticeMessage(error instanceof Error ? error.message : "승인 처리에 실패했어요.");
    } finally {
      setIsBusy(false);
    }
  }

  // ▶ 옮기는 순서 8. runCharge (useExecuteCharge 훅과 services의 executeCharge가 먼저 있어야 함. 아래 9번 useEffect와 [다시 시도] 버튼이 부름)
  // [클라이언트 함수] 충전 실행 → 승인원장번호를 받아 충전 완료 화면으로 이동
  // 충전 금액/계좌는 인증 요청에 이미 들어 있어서, 인증 요청번호(authId)만 보냅니다.
  async function runCharge() {
    if (authId === null) {
      return;
    }

    setNoticeMessage("");

    try {
      const chargeResult = await executeChargeMutation.mutateAsync(authId);

      // 충전 완료 화면에 필요 없어진 값(인증/계좌/금액)은 빼고, 제휴사가 붙여 준 값(ptcoOrigin 등)은 그대로 이어 붙입니다.
      // 충전 금액은 URL 값이 아니라 서버가 원장에서 읽어 알려 줍니다. replace 라서 뒤로 가기로 이 화면에 돌아오지 않습니다.
      const nextParams = new URLSearchParams(searchParams.toString());
      nextParams.delete(AUTH_ID_PARAM);
      nextParams.delete(PUSH_YN_PARAM);
      nextParams.set(APRVL_LEDG_NO_PARAM, chargeResult.aprvlLedgNo);
      router.replace(`/pay/rechargePay/complete?${nextParams.toString()}`);
    } catch (error) {
      console.error("[클라이언트] 충전 실행 실패", error);
      setNoticeMessage(error instanceof Error ? error.message : "충전 처리 중 오류가 발생했어요.");
    }
  }

  // ▶ 옮기는 순서 9. useEffect 충전 실행 (runCharge가 먼저 있어야 함)
  // [클라이언트 이펙트] 인증이 끝나면(APPROVED) 한 번만 충전을 실행합니다.
  // 인증 요청번호마다 한 번만 부르고, 실패하면 화면의 [다시 시도] 버튼이 runCharge 를 다시 부릅니다.
  useEffect(() => {
    if (authPhase !== "APPROVED" || authId === null || chargeRequestedAuthIdRef.current === authId) {
      return;
    }

    chargeRequestedAuthIdRef.current = authId;
    runCharge();
    // runCharge 는 렌더링마다 새로 만들어지는 함수라 의존성에서 뺍니다. (authId 가 바뀔 때만 다시 실행되면 충분)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authPhase, authId]);

  // [클라이언트 함수] 우측 상단 X → 인증/충전을 그만두고 닫기. 제휴사에는 CANCEL 을 알립니다.
  function handleClose() {
    // payload 모양(event/status/resultCode)은 연동 가이드 형식입니다. 임시 확인 TODO X(닫기)를 누르면 CANCEL 을 보낸다는 동작은 임의로 정했습니다.
    const sendChannel = sendResultAndClose(buildResultPayload("rechargePay", "CANCEL"));

    if (sendChannel === "NONE") {
      setNoticeMessage(NO_RECEIVER_NOTICE);
    }
  }

  // [클라이언트 함수] 충전 실패 화면의 [닫기] → 충전하지 못한 채 닫기. 제휴사에는 FAIL 을 알립니다.
  function handleCloseAfterChargeFailed() {
    // payload 모양(event/status/resultCode)은 연동 가이드 형식입니다. 임시 확인 TODO 충전 실패 화면에서 [닫기]가 FAIL 을 보낸다는 동작은 임의로 정했습니다.
    const sendChannel = sendResultAndClose(buildResultPayload("rechargePay", "FAIL"));

    if (sendChannel === "NONE") {
      setNoticeMessage(NO_RECEIVER_NOTICE);
    }
  }

  // ▶ 옮기는 순서 10. 화면(return)
  // 인증이 끝났으면(승인) 충전을 하는 동안 안내 화면을 보여줍니다. 충전이 끝나면 충전 완료 화면으로 넘어갑니다.
  if (authPhase === "APPROVED") {
    const isChargeFailed = executeChargeMutation.isError;

    return (
      <HpointWebviewFrame>
        <section className="mt-24 text-center">
          <h1 className="text-xl font-bold leading-8 text-zinc-900">
            {isChargeFailed ? "충전을 완료하지 못했어요" : "인증이 완료되었어요"}
          </h1>
          <p className="mt-3 text-sm leading-6 text-zinc-500">
            {isChargeFailed ? "잠시 후 다시 시도해주세요." : "충전을 진행하고 있어요. 잠시만 기다려주세요."}
          </p>
        </section>

        {noticeMessage && <p className="mt-auto pt-4 text-center text-xs text-red-500">{noticeMessage}</p>}
        {isChargeFailed && (
          <div className={`${noticeMessage ? "mt-2" : "mt-auto"} flex gap-3`}>
            <button
              type="button"
              onClick={handleCloseAfterChargeFailed}
              className="flex-1 rounded-md border border-zinc-300 py-4 text-base font-semibold text-zinc-700"
            >
              닫기
            </button>
            <button
              type="button"
              onClick={runCharge}
              className="flex-1 rounded-md bg-indigo-600 py-4 text-base font-semibold text-white"
            >
              다시 시도
            </button>
          </div>
        )}
      </HpointWebviewFrame>
    );
  }

  const isExpiredOrError = authPhase === "EXPIRED" || authPhase === "ERROR";

  return (
    <HpointWebviewFrame onClose={handleClose}>
      <section className="mt-6 text-center">
        <h1 className="text-xl font-bold leading-8 text-zinc-900">
          h.point 앱 알림 또는 QR 스캔으로
          <br />
          인증을 진행해주세요
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-500">
          자동으로 인증 처리가 안될 경우
          <br />
          아래의 <strong className="text-zinc-900">&lsquo;인증완료&rsquo;</strong> 버튼을 눌러주세요.
        </p>
      </section>

      <section className="mt-8 flex flex-col items-center">
        <div className={`rounded-xl border border-zinc-200 bg-white p-4 ${isExpiredOrError ? "opacity-30" : ""}`}>
          {qrValue === null ? <PlaceholderQrCode /> : <QRCodeSVG value={qrValue} size={176} />}
        </div>
        <p
          aria-label="인증 남은 시간"
          className={`mt-4 text-sm font-semibold ${isExpiredOrError ? "text-red-500" : "text-indigo-600"}`}
        >
          {remainSec === null ? "--:--" : formatRemainTime(remainSec)}
        </p>
      </section>

      <p className="mt-3 min-h-5 text-center text-xs text-red-500">{noticeMessage}</p>

      <div className="mt-3 flex gap-3">
        <button
          type="button"
          onClick={handleResend}
          disabled={isBusy}
          className="flex-1 rounded-md border border-zinc-300 py-4 text-base font-semibold text-zinc-700 disabled:opacity-50"
        >
          인증 다시 보내기
        </button>
        <button
          type="button"
          onClick={handleCheckNow}
          disabled={isBusy || isExpiredOrError}
          className="flex-1 rounded-md bg-indigo-600 py-4 text-base font-semibold text-white disabled:bg-zinc-300"
        >
          인증 완료
        </button>
      </div>

      {/* 개발 환경(local/dev)에서만 보이는 테스트 버튼: 실제 앱이 없으니 "앱에서 승인한 것"처럼 서버 상태를 바꿉니다. */}
      {isDevelopmentAppEnv && authPhase === "WAITING" && (
        <button
          type="button"
          onClick={handleApproveForTest}
          disabled={isBusy}
          className="mt-3 w-full rounded-md border border-dashed border-zinc-400 py-2 text-xs text-zinc-500 disabled:opacity-50"
        >
          [개발용] 앱 인증 없이 승인 처리
        </button>
      )}

      <section className="mt-8 text-xs leading-5 text-zinc-500">
        <p className="font-semibold text-zinc-700">Push 알림이 오지 않을 경우, 아래 내용을 확인해주세요.</p>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>휴대폰 설정에서 hpoint 알림을 &lsquo;허용&rsquo;으로 등록해주세요.</li>
          <li>h.point 앱 &gt; 설정 &gt; 알림 &gt; push 알림을 해제 후 재동의해주세요.</li>
          <li>h.point 앱 push 알림함에서 발송된 요청을 확인해주세요.</li>
        </ul>
      </section>
    </HpointWebviewFrame>
  );
}
