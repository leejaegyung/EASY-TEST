// 테스트·요청 항목 도메인 타입. 엑셀 템플릿 columns 시트와 1:1로 맞춘다.
// 고정 목록(유형·결과·상태·우선순위)은 앱 로직과 연결되므로 여기서 관리하고,
// 바꿀 때는 tools/make_template.py 의 같은 목록도 함께 고친다.
// 기능 영역·사용자 목록은 config(시트) 값이라 DB 테이블(areas, users)에 둔다.

export const ITEM_TYPES = ['기능테스트', '요청사항', '버그'] as const
export type ItemType = (typeof ITEM_TYPES)[number]

export const TEST_RESULTS = ['미수행', 'Pass', 'Fail', 'Blocked'] as const
export type TestResult = (typeof TEST_RESULTS)[number]

/** runs(실행 이력)에 기록할 수 있는 결과. '미수행'은 실행 기록이 아니므로 제외 */
export const RUN_RESULTS = ['Pass', 'Fail', 'Blocked'] as const
export type RunResult = (typeof RUN_RESULTS)[number]

/** 기본 흐름: 등록 → 확인 → 진행 → 검증대기 → 종료, 그 밖에 보류·반려 */
export const ITEM_STATUSES = ['등록', '확인', '진행', '검증대기', '종료', '보류', '반려'] as const
export type ItemStatus = (typeof ITEM_STATUSES)[number]

export const PRIORITIES = ['상', '중', '하'] as const
export type Priority = (typeof PRIORITIES)[number]

/** 일시는 ISO 8601 문자열 (예: 2026-12-03T10:30:00.000+09:00) */
export type IsoDateTime = string

export interface Item {
  id: string
  /** 화면 표시용 순번. 참조 키로 쓰지 않는다 */
  no: number | null
  type: ItemType
  area: string
  title: string
  description: string
  expected: string
  actual: string
  env: string
  build: string
  /** 기능테스트만 사용. 가장 최근 runs 결과와 같게 유지 */
  result: TestResult | null
  status: ItemStatus
  priority: Priority
  reporter: string
  assignee: string | null
  /** Drive 링크 또는 로컬 첨부 경로 목록 */
  attachments: string[]
  created_at: IsoDateTime
  updated_at: IsoDateTime
}

export interface ItemComment {
  comment_id: string
  item_id: string
  author: string
  created_at: IsoDateTime
  content: string
}

export interface TestRun {
  run_id: string
  item_id: string
  build: string
  result: RunResult
  env: string
  tester: string
  executed_at: IsoDateTime
  note: string
}

export interface Area {
  name: string
  sort_order: number
}

export interface TeamUser {
  name: string
  /** ID 생성용 이니셜 */
  initials: string
  sort_order: number
}

/** 기능 영역 초안 (엑셀 템플릿 config 시트와 동일). 실제 메뉴 구조 확정 후 시트에서 갱신 */
export const DEFAULT_AREAS = [
  '로그인·인증',
  '메일 목록',
  '메일 읽기',
  '메일 쓰기·발송',
  '첨부파일',
  '수신(SMTP 인바운드)',
  'IMAP·POP3',
  '검색',
  '메일함·폴더',
  '주소록',
  '스팸·필터',
  '환경설정',
  '관리자',
  '모바일·반응형',
  '성능·안정성',
  '기타'
] as const
