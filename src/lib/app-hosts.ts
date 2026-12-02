// 환경(NEXT_PUBLIC_APP_ENV)에 따라 화면 이동에 쓰는 호스트를 고르는 곳입니다.
//
// 계좌 등록 흐름은 화면이 서로 다른 호스트에 있을 수 있어서(회사에서는 toss-gate가 다른 호스트),
// 이동할 때 "어느 호스트의 어느 경로로 가는지"를 전체 주소로 만들어 둡니다.
//
// NEXT_PUBLIC_APP_ENV 값
//  - "local", "dev" → 개발 호스트(localhost)
//  - 그 밖의 모든 값(예: "prod") 또는 값이 없을 때 → 운영 호스트
//
// 주의: NEXT_PUBLIC_ 변수는 빌드/실행 시점에 코드 안에 값이 박힙니다. 브라우저에서 쓰려면 이름이 반드시
// NEXT_PUBLIC_ 로 시작해야 하고, 값을 바꾼 뒤에는 개발 서버를 다시 띄우세요.

const APP_ENV = process.env.NEXT_PUBLIC_APP_ENV;
const DEVELOPMENT_APP_ENVS = ["local", "dev"];

export const isDevelopmentAppEnv = APP_ENV !== undefined && DEVELOPMENT_APP_ENVS.includes(APP_ENV);

interface AppHosts {
  // 대표 호스트(서비스 첫 화면). 화면을 계속 진행할 수 없고 닫을 창도 아닐 때 보내는 곳입니다.
  mainHost: string;
  // /etc/toss-gate 가 있는 호스트 (토스 계좌 인증 화면)
  tossGateHost: string;
  // /pay/registerAccount 가 있는 호스트 (충전계좌 관리 화면)
  registerAccountHost: string;
}

const DEVELOPMENT_HOSTS: AppHosts = {
  mainHost: "http://localhost:3000",
  tossGateHost: "http://localhost:3000",
  registerAccountHost: "http://localhost:3000",
};

// TODO: 실제 운영 호스트로 교체하세요. 지금은 이동 확인용 임의 값입니다. (이 주소로는 실제로 이동되지 않아도 됨)
const PRODUCTION_HOSTS: AppHosts = {
  mainHost: "https://www.hpoint-example.com",
  tossGateHost: "https://toss-gate.hpoint-example.com",
  registerAccountHost: "https://pay.hpoint-example.com",
};

const appHosts: AppHosts = isDevelopmentAppEnv ? DEVELOPMENT_HOSTS : PRODUCTION_HOSTS;

// 대표 호스트 주소
export const MAIN_HOST_URL = appHosts.mainHost;

// 호스트 + 경로로 만든 전체 주소
export const TOSS_GATE_URL = `${appHosts.tossGateHost}/etc/toss-gate`;
export const REGISTER_ACCOUNT_URL = `${appHosts.registerAccountHost}/pay/registerAccount`;
