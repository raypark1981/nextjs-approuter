// H.Point(이 프로젝트, localhost:3000)와 제휴사(nextjs-sample, localhost:3001) 화면이
// window.postMessage로 대화하는 규칙입니다. 자세한 설명은 docs/postmessage-guide.md 를 참고하세요.
//
// 제휴사 쪽 파일(nextjs-sample의 lib/hpointMessage.ts)과 "메시지 모양(봉투)"이 같아야 서로 알아듣습니다.
// 두 사이트는 별도 프로젝트라 코드를 공유할 수 없어서, 같은 규칙을 양쪽에 각각 적어 둡니다.

// 메시지 봉투에 적는 이름표. 같은 창에는 개발도구, 확장 프로그램 등 다른 메시지도 날아오기 때문에
// "우리 규칙의 메시지인지" 구분하는 용도입니다.
export const MESSAGE_CHANNEL = "hpoint-partner";
export const MESSAGE_VERSION = 1;

// 메시지 종류
//  - HPOINT_RESULT : H.Point → 제휴사. 작업(계좌등록 등)이 끝났다는 결과 (연동 가이드의 sendResultAndClose)
//  - LAB_PING / LAB_PONG : 실험 화면용. PING을 받으면 PONG으로 답장합니다.
export type MessageType = "HPOINT_RESULT" | "LAB_PING" | "LAB_PONG";

export interface PartnerMessage<TPayload = unknown> {
  channel: typeof MESSAGE_CHANNEL;
  version: typeof MESSAGE_VERSION;
  type: MessageType;
  payload?: TPayload;
}

// HPOINT_RESULT 메시지에 담기는 내용
export interface HpointResultPayload {
  action: "registerAccount" | "recharge" | "autoChargeSetting";
  result: "SUCCESS" | "CANCEL" | "FAIL";
  data?: Record<string, unknown>;
}

// 메시지를 주고받아도 되는 제휴사 origin 목록.
// origin = 프로토콜 + 호스트 + 포트 (경로는 포함하지 않음). 포트가 다르면 다른 origin입니다.
// ptcoOrigin은 URL 파라미터라 누구나 바꿔서 열 수 있기 때문에, 받은 값을 그대로 믿지 않고 반드시 이 목록과 대조합니다.
// (실제 서비스에서는 참여사ID별로 서버에 등록해 둔 origin을 조회해서 대조)
export const ALLOWED_PARTNER_ORIGINS = ["http://localhost:3001"];

export function isAllowedPartnerOrigin(
  origin: string | null | undefined,
): origin is string {
  return typeof origin === "string" && ALLOWED_PARTNER_ORIGINS.includes(origin);
}

export function buildMessage<TPayload>(
  type: MessageType,
  payload?: TPayload,
): PartnerMessage<TPayload> {
  return { channel: MESSAGE_CHANNEL, version: MESSAGE_VERSION, type, payload };
}

const KNOWN_MESSAGE_TYPES: MessageType[] = ["HPOINT_RESULT", "LAB_PING", "LAB_PONG"];

// 받은 event.data가 우리 규칙의 메시지가 맞는지 확인합니다. 아니면 null.
// (origin이 허용된 곳이어도 data 모양은 따로 검증해야 합니다)
export function parsePartnerMessage(data: unknown): PartnerMessage | null {
  if (typeof data !== "object" || data === null) {
    return null;
  }

  const candidate = data as Partial<PartnerMessage>;
  const isKnownType = KNOWN_MESSAGE_TYPES.includes(candidate.type as MessageType);

  if (
    candidate.channel !== MESSAGE_CHANNEL ||
    candidate.version !== MESSAGE_VERSION ||
    !isKnownType
  ) {
    return null;
  }

  return candidate as PartnerMessage;
}

export type SendFailReason = "NO_OPENER" | "ORIGIN_NOT_ALLOWED";
export type SendResult = { ok: true } | { ok: false; reason: SendFailReason };

export function describeSendFailReason(reason: SendFailReason): string {
  if (reason === "NO_OPENER") {
    return "이 창을 열어 준 제휴사 화면(window.opener)이 없어요. 제휴사 화면에서 팝업/새 탭으로 열어야 해요.";
  }

  return "허용되지 않은 제휴사 주소(ptcoOrigin)예요.";
}

// 이 창을 열어 준 창(window.opener, 제휴사 화면)에게 메시지를 보냅니다.
//  - 받는 쪽 주소(targetOrigin)는 "*"가 아니라 정확한 제휴사 origin을 적어야 합니다.
//    그래야 그 origin이 아닌 곳으로는 메시지가 전달되지 않습니다.
//  - 팝업이 아니거나(직접 접속) opener가 끊긴 경우엔 보낼 수 없습니다.
export function sendToOpener<TPayload>(
  type: MessageType,
  payload: TPayload,
  partnerOrigin: string | null,
): SendResult {
  if (!isAllowedPartnerOrigin(partnerOrigin)) {
    return { ok: false, reason: "ORIGIN_NOT_ALLOWED" };
  }

  const openerWindow: Window | null = window.opener;

  if (openerWindow === null) {
    return { ok: false, reason: "NO_OPENER" };
  }

  openerWindow.postMessage(buildMessage(type, payload), partnerOrigin);
  return { ok: true };
}

// 연동 가이드의 sendResultAndClose(payload): 결과를 제휴사에 전달한 뒤 이 창을 닫습니다.
// 전달하지 못했다면 창을 닫지 않고 이유를 돌려줘서, 호출한 쪽이 안내할 수 있게 합니다.
// (window.close()는 스크립트로 연 팝업/탭에서만 동작합니다)
export function sendResultAndClose(
  payload: HpointResultPayload,
  partnerOrigin: string | null,
): SendResult {
  const sendResult = sendToOpener("HPOINT_RESULT", payload, partnerOrigin);

  if (sendResult.ok) {
    window.close();
  }

  return sendResult;
}
