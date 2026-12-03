// 엑셀 가져오기·내보내기 결과 (main·renderer 공용)

export interface ImportIssue {
  sheet: string
  /** 엑셀 행 번호 */
  row: number
  message: string
  /** warning: 가져오되 알림 (예: 새 ID 부여), error: 이 행은 가져오지 않음 */
  level: 'warning' | 'error'
}

export interface ImportCounts {
  itemsAdded: number
  itemsUpdated: number
  /** 이미 있고 파일 쪽이 최신이 아님 */
  itemsUnchanged: number
  commentsAdded: number
  runsAdded: number
  /** 이미 있는 코멘트·실행 이력 */
  activitySkipped: number
  areasAdded: number
  usersAdded: number
  /** 템플릿 예시 행 */
  exampleRows: number
}

export interface ImportPreview {
  /** 확인 후 반영할 때 쓰는 값 */
  token: string
  fileName: string
  counts: ImportCounts
  issues: ImportIssue[]
}

export interface ExportResult {
  fileName: string
  items: number
  comments: number
  runs: number
}
