// QR 자리표시 컴포넌트. 자동충전 앱 설치 게이트(/etc/autoPay-invite)와 충전 인증(/pay/rechargeAuth)이 같이 씁니다.
// 실제 QR이 아니라, 가이드 화면의 QR 위치를 보여주기 위한 모양만 QR처럼 만든 그림입니다.
// 스캔해도 아무것도 안 나옵니다. 실제 구현 시 QR 생성 라이브러리(qrcode.react 등)로 교체하세요.
const PLACEHOLDER_QR_SIZE = 21;
const FINDER_PATTERN_SIZE = 7;

function isInsideFinderArea(columnIndex: number, rowIndex: number): boolean {
  // QR의 세 모서리에 있는 큰 네모(파인더 패턴)와 그 주변 여백 영역(8칸)입니다.
  const isLeftSide = columnIndex < FINDER_PATTERN_SIZE + 1;
  const isRightSide = columnIndex >= PLACEHOLDER_QR_SIZE - FINDER_PATTERN_SIZE - 1;
  const isTopSide = rowIndex < FINDER_PATTERN_SIZE + 1;
  const isBottomSide = rowIndex >= PLACEHOLDER_QR_SIZE - FINDER_PATTERN_SIZE - 1;

  return (
    (isLeftSide && isTopSide) ||
    (isRightSide && isTopSide) ||
    (isLeftSide && isBottomSide)
  );
}

// 항상 같은 모양이 나오도록 시드를 고정한 간단한 난수로 검은 칸을 채웁니다.
function buildPlaceholderQrDarkCells(): { columnIndex: number; rowIndex: number }[] {
  const darkCells: { columnIndex: number; rowIndex: number }[] = [];
  let seed = 7;

  for (let rowIndex = 0; rowIndex < PLACEHOLDER_QR_SIZE; rowIndex += 1) {
    for (let columnIndex = 0; columnIndex < PLACEHOLDER_QR_SIZE; columnIndex += 1) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const isDark = seed % 100 < 48;

      if (isDark && !isInsideFinderArea(columnIndex, rowIndex)) {
        darkCells.push({ columnIndex, rowIndex });
      }
    }
  }

  return darkCells;
}

const PLACEHOLDER_QR_DARK_CELLS = buildPlaceholderQrDarkCells();

function FinderPattern({ x, y }: { x: number; y: number }) {
  return (
    <>
      <rect x={x} y={y} width={7} height={7} fill="#18181b" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="#ffffff" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="#18181b" />
    </>
  );
}

export default function PlaceholderQrCode() {
  return (
    <svg
      viewBox={`0 0 ${PLACEHOLDER_QR_SIZE} ${PLACEHOLDER_QR_SIZE}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="QR 코드 자리표시"
      className="h-44 w-44"
    >
      {PLACEHOLDER_QR_DARK_CELLS.map((darkCell) => (
        <rect
          key={`${darkCell.columnIndex}-${darkCell.rowIndex}`}
          x={darkCell.columnIndex}
          y={darkCell.rowIndex}
          width={1}
          height={1}
          fill="#18181b"
        />
      ))}
      <FinderPattern x={0} y={0} />
      <FinderPattern x={PLACEHOLDER_QR_SIZE - FINDER_PATTERN_SIZE} y={0} />
      <FinderPattern x={0} y={PLACEHOLDER_QR_SIZE - FINDER_PATTERN_SIZE} />
    </svg>
  );
}
