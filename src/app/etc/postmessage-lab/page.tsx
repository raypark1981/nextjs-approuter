"use client";
// [클라이언트 컴포넌트] postMessage 실험 화면 (H.Point 쪽, localhost:3000).
//
// 제휴사(nextjs-sample, localhost:3001)의 /order 화면에서 팝업으로 열어서 씁니다.
// 두 사이트는 origin(프로토콜+호스트+포트)이 달라서 서로의 화면을 직접 만질 수 없고,
// window.postMessage 라는 "허용된 통로"로만 메시지를 주고받을 수 있습니다.
// 자세한 설명과 실험 순서는 docs/postmessage-guide.md 를 참고하세요.
//
// 이 화면에서 볼 수 있는 것
//  - 수신: 제휴사가 보낸 메시지가 도착하면 로그에 남기고, LAB_PING이면 LAB_PONG으로 답장합니다.
//  - 송신: 이 창을 열어 준 제휴사 창(window.opener)에게 메시지를 보냅니다.
//  - 차단: 허용되지 않은 origin이 보낸 메시지는 무시하고 이유를 로그에 남깁니다.

import { Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import HpointWebviewFrame from "@/components/hpoint-webview-frame";
import {
  buildMessage,
  describeSendFailReason,
  isAllowedPartnerOrigin,
  parsePartnerMessage,
  sendResultAndClose,
  sendToOpener,
} from "@/lib/partner-message";

type LogKind = "RECEIVED" | "SENT" | "BLOCKED" | "INFO";

interface LogEntry {
  id: number;
  kind: LogKind;
  title: string;
  detail?: string;
}

const LOG_KIND_STYLES: Record<LogKind, { label: string; className: string }> = {
  RECEIVED: { label: "수신", className: "bg-emerald-100 text-emerald-700" },
  SENT: { label: "송신", className: "bg-indigo-100 text-indigo-700" },
  BLOCKED: { label: "차단", className: "bg-red-100 text-red-700" },
  INFO: { label: "안내", className: "bg-zinc-100 text-zinc-600" },
};

// 일부러 틀리게 적어 보는 targetOrigin (실제 제휴사 origin이 아닌 주소)
const WRONG_TARGET_ORIGIN = "http://localhost:9999";

function formatData(data: unknown): string {
  try {
    return JSON.stringify(data) ?? String(data);
  } catch {
    return String(data);
  }
}

function subscribeToNothing(): () => void {
  return () => {};
}

// 이 창을 열어 준 창(window.opener)이 있는지. 서버에서 렌더링할 때는 알 수 없어서 null(아직 모름)입니다.
function useHasOpener(): boolean | null {
  return useSyncExternalStore(
    subscribeToNothing,
    () => window.opener !== null,
    () => null,
  );
}

export default function PostMessageLabPage() {
  // useSearchParams는 Suspense 경계 안에서 써야 합니다 (다른 화면들과 같은 방식)
  return (
    <Suspense>
      <PostMessageLabContent />
    </Suspense>
  );
}

function PostMessageLabContent() {
  const searchParams = useSearchParams();
  // 제휴사가 팝업을 열 때 붙여 준 자기 주소. 메시지를 보낼 때 "받는 쪽 주소(targetOrigin)"로 씁니다.
  const partnerOrigin = searchParams.get("ptcoOrigin");
  const isPartnerOriginAllowed = isAllowedPartnerOrigin(partnerOrigin);
  const hasOpener = useHasOpener();

  // [클라이언트 state] 화면 아래에 보여줄 로그 (최신이 위)
  const [logs, setLogs] = useState<LogEntry[]>([]);
  // [클라이언트 state] 보낼 메시지 내용
  const [messageText, setMessageText] = useState("안녕하세요");
  const nextLogId = useRef(1);

  const appendLog = useCallback(
    (kind: LogKind, title: string, detail?: string) => {
      const id = nextLogId.current;
      nextLogId.current += 1;
      setLogs((previousLogs) => [{ id, kind, title, detail }, ...previousLogs]);
    },
    [],
  );

  // 메시지 받기: window에 "message" 이벤트 리스너를 달면 다른 창이 보낸 메시지가 여기로 옵니다.
  // 화면에서 벗어날 때 리스너를 떼어 주지 않으면 같은 메시지를 여러 번 처리하게 됩니다.
  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      // 같은 창이 스스로에게 보낸 메시지(개발도구 등)는 우리 대화가 아니라서 무시
      if (event.source === window) {
        return;
      }

      // 1단계: 보낸 곳(event.origin)이 허용된 제휴사인지. 이 검사가 가장 중요합니다.
      // (event.origin은 브라우저가 채워 주는 값이라 보내는 쪽이 속일 수 없습니다)
      if (!isAllowedPartnerOrigin(event.origin)) {
        appendLog(
          "BLOCKED",
          `허용되지 않은 origin이라 무시했어요: ${event.origin}`,
          formatData(event.data),
        );
        return;
      }

      // 2단계: 내용(event.data)이 우리 규칙의 모양인지. origin이 맞아도 데이터는 따로 검증합니다.
      const message = parsePartnerMessage(event.data);

      if (message === null) {
        appendLog("BLOCKED", "약속된 모양이 아닌 메시지라 무시했어요", formatData(event.data));
        return;
      }

      appendLog("RECEIVED", `${message.type} (보낸 곳: ${event.origin})`, formatData(message.payload ?? null));

      // 답장: 메시지를 보낸 창(event.source)에게, 보낸 곳의 origin(event.origin)을 targetOrigin으로 지정해서 보냅니다.
      // 답장하려고 상대 창의 참조(window.opener 등)를 따로 들고 있을 필요가 없습니다.
      if (message.type === "LAB_PING") {
        const replyPayload = { text: "PONG! 잘 받았어요", repliedAt: new Date().toISOString() };
        (event.source as Window | null)?.postMessage(buildMessage("LAB_PONG", replyPayload), event.origin);
        appendLog("SENT", `LAB_PONG 자동 답장 (받는 곳: ${event.origin})`, formatData(replyPayload));
      }
    }

    window.addEventListener("message", handleMessage);

    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, [appendLog]);

  // [클라이언트 함수] 이 창을 열어 준 창(opener)에게 LAB_PING 보내기
  function handleSendPing() {
    const payload = { text: messageText, sentAt: new Date().toISOString() };
    const sendResult = sendToOpener("LAB_PING", payload, partnerOrigin);

    if (sendResult.ok) {
      appendLog("SENT", `LAB_PING (받는 곳: ${partnerOrigin})`, formatData(payload));
    } else {
      appendLog("INFO", `보내지 못했어요: ${describeSendFailReason(sendResult.reason)}`);
    }
  }

  // [클라이언트 함수] targetOrigin을 일부러 틀리게 적어서 보내기
  // 받는 창의 origin과 targetOrigin이 다르면 브라우저가 메시지를 전달하지 않습니다.
  // 에러가 던져지지도 않고(조용히 버려짐) 콘솔에 경고만 남는다는 점이 중요합니다.
  function handleSendToWrongOrigin() {
    const openerWindow: Window | null = window.opener;

    if (openerWindow === null) {
      appendLog("INFO", "보내지 못했어요: window.opener가 없어요.");
      return;
    }

    openerWindow.postMessage(buildMessage("LAB_PING", { text: messageText }), WRONG_TARGET_ORIGIN);
    appendLog(
      "INFO",
      `targetOrigin을 ${WRONG_TARGET_ORIGIN}로 지정해서 보냈어요. 받는 창의 origin과 달라서 전달되지 않아요 (제휴사 화면 로그에 아무것도 안 뜨고, 경고는 보낸 창이 아니라 받는 창인 제휴사 화면의 브라우저 콘솔에 남아요).`,
    );
  }

  // [클라이언트 함수] 연동 가이드의 sendResultAndClose: 결과 메시지를 보내고 이 창을 닫기
  function handleSendResultAndClose() {
    const sendResult = sendResultAndClose(
      { action: "registerAccount", result: "SUCCESS", data: { from: "postmessage-lab" } },
      partnerOrigin,
    );

    if (!sendResult.ok) {
      appendLog("INFO", `보내지 못했어요: ${describeSendFailReason(sendResult.reason)}`);
    }
  }

  return (
    <HpointWebviewFrame>
      <h1 className="text-lg font-bold text-zinc-900">postMessage 실험 (H.Point)</h1>
      <p className="mt-1 text-xs leading-5 text-zinc-500">
        이 화면은 localhost:3000 입니다. 제휴사(localhost:3001)의 /order 화면에서 팝업으로 열어서 쓰세요.
      </p>

      <dl className="mt-4 space-y-1 rounded-md bg-zinc-50 p-3 text-xs text-zinc-700">
        <div className="flex justify-between gap-3">
          <dt>이 창을 연 창(window.opener)</dt>
          <dd className="font-semibold">
            {hasOpener === null ? "확인 중" : hasOpener ? "있음" : "없음 (직접 접속)"}
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>제휴사 주소(ptcoOrigin)</dt>
          <dd className="break-all font-semibold">{partnerOrigin ?? "없음"}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>허용 목록에 있는 주소인가</dt>
          <dd className={`font-semibold ${isPartnerOriginAllowed ? "text-emerald-600" : "text-red-600"}`}>
            {isPartnerOriginAllowed ? "허용" : "허용 안 됨"}
          </dd>
        </div>
      </dl>

      <label className="mt-4 block text-xs font-semibold text-zinc-700" htmlFor="messageText">
        보낼 메시지
      </label>
      <input
        id="messageText"
        type="text"
        value={messageText}
        onChange={(changeEvent) => setMessageText(changeEvent.target.value)}
        className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
      />

      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          onClick={handleSendPing}
          className="rounded-md bg-indigo-600 py-3 text-sm font-semibold text-white"
        >
          opener에게 LAB_PING 보내기
        </button>
        <button
          type="button"
          onClick={handleSendToWrongOrigin}
          className="rounded-md border border-zinc-300 py-3 text-sm font-semibold text-zinc-700"
        >
          targetOrigin을 일부러 틀리게 보내기
        </button>
        <button
          type="button"
          onClick={handleSendResultAndClose}
          className="rounded-md border border-indigo-600 py-3 text-sm font-semibold text-indigo-700"
        >
          결과 보내고 창 닫기 (sendResultAndClose)
        </button>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <h2 className="text-sm font-bold text-zinc-900">로그</h2>
        <button type="button" onClick={() => setLogs([])} className="text-xs text-zinc-500 underline">
          지우기
        </button>
      </div>
      <ul className="mt-2 space-y-2">
        {logs.length === 0 && <li className="text-xs text-zinc-400">아직 아무것도 없어요.</li>}
        {logs.map((logEntry) => (
          <li key={logEntry.id} className="rounded-md border border-zinc-200 p-2 text-xs">
            <span className={`mr-2 rounded px-1.5 py-0.5 font-semibold ${LOG_KIND_STYLES[logEntry.kind].className}`}>
              {LOG_KIND_STYLES[logEntry.kind].label}
            </span>
            <span className="text-zinc-800">{logEntry.title}</span>
            {logEntry.detail && (
              <pre className="mt-1 whitespace-pre-wrap break-all text-[11px] text-zinc-500">{logEntry.detail}</pre>
            )}
          </li>
        ))}
      </ul>
    </HpointWebviewFrame>
  );
}
