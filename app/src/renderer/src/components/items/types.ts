/** 저장 전(새 항목) 첨부: 화면에만 있고 항목 저장 후 업로드 */
export interface PendingFile {
  key: number
  file: File
  /** 이미지 미리보기용 blob URL */
  url: string | null
}
