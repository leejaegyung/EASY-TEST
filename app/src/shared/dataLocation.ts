// 데이터 폴더(DB + 첨부) 위치 (main·renderer 공용)

export interface DataLocationInfo {
  /** 지금 쓰는 데이터 폴더 */
  dir: string
  isDefault: boolean
  /** 기본 위치 (%APPDATA%\MailQA) */
  defaultDir: string
  dbPath: string
  attachmentsDir: string
}

/** 옮길 폴더를 고른 뒤 보여 줄 검사 결과 */
export interface DataFolderCheck {
  dir: string
  isDefault: boolean
  isCurrent: boolean
  /** 이미 mailqa.db가 있음 */
  hasData: boolean
  writable: boolean
  /** OneDrive·Google Drive 등 동기화 폴더 */
  syncFolder: boolean
  /** 옮길 수 없는 이유 */
  problem: string | null
}

/** copy: 지금 데이터를 복사해 감, use: 그 폴더의 데이터를 사용 */
export type DataMoveMode = 'copy' | 'use'
