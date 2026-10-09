"use client";

import { ReactNode } from "react";
import ChevronDownIcon from "@/components/chevron-down-icon";

interface AccordionCardProps {
  title: string;
  description?: string;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
  // "결제 충전하기" 카드처럼 테두리를 강조해서 보여주고 싶을 때 true로 넘깁니다.
  highlighted?: boolean;
}

// 충전방법 화면에서 반복되는 "제목 + 화살표 + 펼쳐지는 내용" 카드 UI를 한 곳에 모아둔 컴포넌트입니다.
// 열림/닫힘 상태(isOpen)와 토글 함수(onToggle)는 부모(page.tsx)가 들고 있고,
// 이 컴포넌트는 그 값을 받아서 화면만 그려줍니다.
export default function AccordionCard({
  title,
  description,
  isOpen,
  onToggle,
  children,
  highlighted = false,
}: AccordionCardProps) {
  return (
    <div
      className={
        highlighted
          ? "rounded-lg border border-indigo-600 bg-white"
          : "rounded-lg border border-zinc-200 bg-white"
      }
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-6 py-5 text-left"
      >
        <div>
          <h3 className="text-base font-bold text-zinc-900">{title}</h3>
          {description && (
            <p className="mt-1 text-sm text-zinc-400">{description}</p>
          )}
        </div>
        <ChevronDownIcon isOpen={isOpen} />
      </button>

      {isOpen && (
        <div className="border-t border-zinc-100 px-6 pb-6 pt-5">
          {children}
        </div>
      )}
    </div>
  );
}
