const mainNavItems = [
  "소개",
  "쌓기",
  "쓰기",
  "혜택",
  "클럽",
  "H.Point Pay",
  "제휴문의",
  "고객센터",
];

// 지금은 "쌓기" 메뉴 아래에 있는 페이지만 만들어져 있어서 이 메뉴를 항상 활성 상태로 표시합니다.
const activeNavItem = "쌓기";

export default function SiteHeader() {
  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <div className="text-lg font-bold tracking-tight text-zinc-900">
          h·point
        </div>

        <nav className="flex items-center gap-8 text-sm font-medium text-zinc-700">
          {mainNavItems.map((navItemLabel) => {
            const isActive = navItemLabel === activeNavItem;

            return (
              <a
                key={navItemLabel}
                href="#"
                className={
                  isActive
                    ? "text-indigo-600"
                    : "hover:text-zinc-900"
                }
              >
                {navItemLabel}
              </a>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
