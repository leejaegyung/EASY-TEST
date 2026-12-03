// 첨부 참조 형식 (items.attachments 배열의 원소)
//  - 로컬 파일: local:{항목ID}/{파일명}   (2단계, 이 PC의 앱 데이터 폴더)
//  - Drive 등 링크: https://...          (3-4 Drive 업로드 후)

export const LOCAL_PREFIX = 'local:'
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024

/** 열었을 때 실행될 수 있는 형식은 받지 않는다 */
export const BLOCKED_EXTENSIONS = [
  'exe',
  'msi',
  'bat',
  'cmd',
  'com',
  'scr',
  'pif',
  'ps1',
  'psm1',
  'vbs',
  'vbe',
  'js',
  'jse',
  'wsf',
  'wsh',
  'hta',
  'lnk',
  'url',
  'reg',
  'cpl',
  'jar',
  'msc',
  'dll',
  'appref-ms'
]

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp']

export function extensionOf(name: string): string {
  const m = name.toLowerCase().match(/\.([a-z0-9-]+)$/)
  return m ? m[1] : ''
}

export function isBlockedFile(name: string): boolean {
  return BLOCKED_EXTENSIONS.includes(extensionOf(name))
}

export function isImageName(name: string): boolean {
  return IMAGE_EXTENSIONS.includes(extensionOf(name))
}

export interface ParsedAttachment {
  kind: 'local' | 'link'
  /** 화면 표시 이름 */
  name: string
  ref: string
}

export function parseAttachment(ref: string): ParsedAttachment {
  if (ref.startsWith(LOCAL_PREFIX)) {
    const name = ref.slice(LOCAL_PREFIX.length).split('/').pop() ?? ref
    return { kind: 'local', name, ref }
  }
  let name = ref
  try {
    const u = new URL(ref)
    name = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? u.host)
  } catch {
    /* 링크가 아니면 그대로 표시 */
  }
  return { kind: 'link', name, ref }
}

/** 클립보드 이미지 기본 파일명 (예: screenshot-20261203-103015.png) */
export function screenshotName(date: Date = new Date(), ext = 'png'): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return (
    `screenshot-${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}` +
    `-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}.${ext}`
  )
}
