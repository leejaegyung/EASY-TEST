import { onMounted, onUnmounted } from 'vue'
import { screenshotName } from '../../../shared/attachments'

/**
 * 화면 어디서든 Ctrl+V로 붙여 넣은 파일(스크린샷 포함)을 받는다.
 * 파일이 없는 일반 텍스트 붙여넣기는 건드리지 않는다.
 */
export function usePasteFiles(onFiles: (files: File[]) => void): void {
  function handler(e: ClipboardEvent): void {
    const files = Array.from(e.clipboardData?.files ?? [])
    if (!files.length) return
    e.preventDefault()
    // 캡처 도구가 넣은 이미지는 이름이 'image.png' 같은 기본값이라 시각으로 바꾼다
    const now = new Date()
    onFiles(
      files.map((f, i) =>
        f.type.startsWith('image/') && /^image\.\w+$/i.test(f.name)
          ? new File(
              [f],
              screenshotName(new Date(now.getTime() + i * 1000), f.type.split('/')[1] || 'png'),
              {
                type: f.type
              }
            )
          : f
      )
    )
  }
  onMounted(() => document.addEventListener('paste', handler))
  onUnmounted(() => document.removeEventListener('paste', handler))
}
