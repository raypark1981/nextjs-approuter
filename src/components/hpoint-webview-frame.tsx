import { ReactNode } from "react";

interface HpointWebviewFrameProps {
  children: ReactNode;
  // 넘기면 헤더 오른쪽에 닫기(X) 버튼이 생깁니다. 누르면 이 함수가 불립니다. (결과를 제휴사에 알리고 창을 닫는 용도)
  onClose?: () => void;
}

// 계열사 주문서가 팝업/새 탭/앱 웹뷰로 띄우는 "H.Point 쪽 화면"들이 공통으로 쓰는 틀입니다.
// (docs/hpoint-charge-integration-guide.md 참고)
// 연동 가이드에서 PC는 500x700 팝업, 모바일은 새 탭/앱 웹뷰로 띄우라고 되어 있어서
// 폭을 최대 500px로 고정하고 가운데 정렬합니다. 그보다 넓은 화면에서는 양옆이 회색 배경이 됩니다.
export default function HpointWebviewFrame({
  children,
  onClose,
}: HpointWebviewFrameProps) {
  return (
    <div className="min-h-dvh bg-zinc-100">
      <div className="mx-auto flex min-h-dvh w-full max-w-[500px] flex-col bg-white">
        <header className="flex items-center justify-between px-5 py-4">
          <span className="text-xl font-bold tracking-tight text-zinc-900">
            h·point
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="h-8 w-8 text-2xl leading-none text-zinc-500"
            >
              ×
            </button>
          )}
        </header>

        <main className="flex flex-1 flex-col px-5 pb-8">{children}</main>
      </div>
    </div>
  );
}
