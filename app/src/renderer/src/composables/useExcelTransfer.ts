import { onUnmounted, ref, type Ref } from 'vue'
import type { ImportCounts, ImportPreview } from '../../../shared/excel'

export interface Notice {
  kind: 'ok' | 'error'
  text: string
  /** 설정에서 사용자 입력이 필요한 오류 */
  noUser?: boolean
}

export function summarizeImport(c: ImportCounts): string {
  const parts = [
    c.itemsAdded && `항목 ${c.itemsAdded}건 추가`,
    c.itemsUpdated && `${c.itemsUpdated}건 갱신`,
    c.commentsAdded && `코멘트 ${c.commentsAdded}건`,
    c.runsAdded && `실행 이력 ${c.runsAdded}건`,
    c.areasAdded && `기능 영역 ${c.areasAdded}개`,
    c.usersAdded && `사용자 ${c.usersAdded}명`
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : '새로 반영할 내용 없음'
}

/** 엑셀 가져오기(미리보기 → 반영)와 내보내기. 파일 선택 창은 main 프로세스가 띄운다 */
export function useExcelTransfer(onImported: () => void): {
  preview: Ref<ImportPreview | null>
  busy: Ref<boolean>
  notice: Ref<Notice | null>
  pick: () => Promise<void>
  apply: () => Promise<void>
  cancel: () => void
  exportAll: () => Promise<void>
} {
  const preview = ref<ImportPreview | null>(null)
  const busy = ref(false)
  const notice = ref<Notice | null>(null)

  const fail = (error: { code: string; message: string }): void => {
    notice.value = { kind: 'error', text: error.message, noUser: error.code === 'no_user' }
  }

  async function pick(): Promise<void> {
    busy.value = true
    notice.value = null
    const res = await window.api.excel.pickImport()
    busy.value = false
    if (res.ok) preview.value = res.data
    else fail(res.error)
  }

  async function apply(): Promise<void> {
    if (!preview.value) return
    busy.value = true
    const res = await window.api.excel.applyImport(preview.value.token)
    busy.value = false
    preview.value = null
    if (!res.ok) return fail(res.error)
    notice.value = { kind: 'ok', text: `가져오기 완료: ${summarizeImport(res.data)}` }
    onImported()
  }

  function cancel(): void {
    preview.value = null
    window.api.excel.cancelImport()
  }
  onUnmounted(() => {
    if (preview.value) window.api.excel.cancelImport()
  })

  async function exportAll(): Promise<void> {
    busy.value = true
    notice.value = null
    const res = await window.api.excel.exportAll()
    busy.value = false
    if (!res.ok) return fail(res.error)
    const d = res.data
    if (d) {
      notice.value = {
        kind: 'ok',
        text: `${d.fileName} 저장: 항목 ${d.items}건, 코멘트 ${d.comments}건, 실행 이력 ${d.runs}건`
      }
    }
  }

  return { preview, busy, notice, pick, apply, cancel, exportAll }
}
