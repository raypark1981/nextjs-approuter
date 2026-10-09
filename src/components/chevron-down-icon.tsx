interface ChevronDownIconProps {
  isOpen: boolean;
}

// 아코디언 섹션이 열려있는지에 따라 화살표 방향을 위/아래로 뒤집어주는 아이콘입니다.
export default function ChevronDownIcon({ isOpen }: ChevronDownIconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={
        isOpen
          ? "h-5 w-5 rotate-180 transition-transform"
          : "h-5 w-5 transition-transform"
      }
    >
      <path d="M5 7.5L10 12.5L15 7.5" />
    </svg>
  );
}
