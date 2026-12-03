// 엑셀 시트 열 정의 (1행 필드 키, 2행 한글 이름). tools/make_template.py 와 같아야 하며
// columns.test.ts 가 이를 검사한다.

export interface ColumnDef {
  key: string
  label: string
  width: number
}

export const ITEM_COLUMNS: ColumnDef[] = [
  { key: 'id', label: 'ID', width: 20 },
  { key: 'no', label: '번호', width: 7 },
  { key: 'type', label: '유형', width: 11 },
  { key: 'area', label: '기능 영역', width: 16 },
  { key: 'title', label: '제목', width: 34 },
  { key: 'description', label: '내용·재현 절차', width: 40 },
  { key: 'expected', label: '기대 결과', width: 28 },
  { key: 'actual', label: '실제 결과', width: 28 },
  { key: 'env', label: '테스트 환경', width: 20 },
  { key: 'build', label: '대상 빌드', width: 12 },
  { key: 'result', label: '테스트 결과', width: 11 },
  { key: 'status', label: '상태', width: 10 },
  { key: 'priority', label: '우선순위', width: 9 },
  { key: 'reporter', label: '요청자', width: 10 },
  { key: 'assignee', label: '담당자', width: 10 },
  { key: 'attachments', label: '첨부', width: 26 },
  { key: 'created_at', label: '등록일시', width: 17 },
  { key: 'updated_at', label: '수정일시', width: 17 }
]

export const COMMENT_COLUMNS: ColumnDef[] = [
  { key: 'comment_id', label: '코멘트 ID', width: 20 },
  { key: 'item_id', label: '항목 ID', width: 20 },
  { key: 'author', label: '작성자', width: 10 },
  { key: 'created_at', label: '작성일시', width: 17 },
  { key: 'content', label: '내용', width: 60 }
]

export const RUN_COLUMNS: ColumnDef[] = [
  { key: 'run_id', label: '실행 ID', width: 20 },
  { key: 'item_id', label: '항목 ID', width: 20 },
  { key: 'build', label: '빌드', width: 12 },
  { key: 'result', label: '결과', width: 10 },
  { key: 'env', label: '테스트 환경', width: 20 },
  { key: 'tester', label: '테스트한 사람', width: 12 },
  { key: 'executed_at', label: '실행일시', width: 17 },
  { key: 'note', label: '메모', width: 50 }
]

/** config 시트: 목록마다 한 열 */
export const CONFIG_COLUMNS: ColumnDef[] = [
  { key: 'type', label: '유형', width: 18 },
  { key: 'area', label: '기능 영역', width: 18 },
  { key: 'result', label: '테스트 결과', width: 18 },
  { key: 'status', label: '상태', width: 18 },
  { key: 'priority', label: '우선순위', width: 18 },
  { key: 'users', label: '사용자 이름', width: 18 },
  { key: 'initials', label: 'ID 이니셜', width: 18 }
]

export const DATE_KEYS = ['created_at', 'updated_at', 'executed_at']
