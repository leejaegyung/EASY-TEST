import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'fs'
import { basename, extname, join, relative, resolve, sep } from 'path'
import {
  LOCAL_PREFIX,
  MAX_ATTACHMENT_BYTES,
  extensionOf,
  isBlockedFile,
  isImageName
} from '../../shared/attachments'
import { isValidId } from '../../shared/id'
import { invalid } from '../repo/errors'

const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp'
}
const MAX_PREVIEW_BYTES = 10 * 1024 * 1024

/** Windows에서 쓸 수 없는 문자·예약 이름을 정리하고 길이를 제한 */
export function sanitizeFileName(raw: string): string {
  let name = basename(String(raw).replace(/\\/g, '/'))
    // Windows 파일명 금지 문자와 제어 문자 제거
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '')
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) name = '_' + name
  if (!name) name = 'file'
  if (name.length > 120) {
    const ext = extname(name).slice(0, 20)
    name = name.slice(0, 120 - ext.length) + ext
  }
  return name
}

/**
 * 로컬 첨부 파일 저장소: {root}/{항목ID}/{파일명}
 * 참조 문자열(local:ID/파일명)만 renderer와 주고받고, 실제 경로는 main 안에서만 다룬다.
 */
export class AttachmentStore {
  private readonly root: string

  constructor(root: string) {
    this.root = resolve(root)
  }

  /** 파일을 저장하고 참조를 돌려준다. 같은 이름이 있으면 (1), (2)… 를 붙인다 */
  save(itemId: string, rawName: unknown, data: unknown): string {
    if (!isValidId(itemId)) throw invalid({ attachments: '항목 ID가 올바르지 않습니다' })
    const name = sanitizeFileName(typeof rawName === 'string' ? rawName : '')
    if (isBlockedFile(name)) {
      throw invalid({ attachments: `실행 파일 형식(.${extensionOf(name)})은 첨부할 수 없습니다` })
    }
    const bytes = toBytes(data)
    if (!bytes) throw invalid({ attachments: '파일 내용을 읽을 수 없습니다' })
    if (bytes.byteLength === 0) throw invalid({ attachments: '빈 파일입니다' })
    if (bytes.byteLength > MAX_ATTACHMENT_BYTES) {
      throw invalid({
        attachments: `파일은 ${MAX_ATTACHMENT_BYTES / 1024 / 1024}MB 이하만 첨부할 수 있습니다`
      })
    }

    const dir = join(this.root, itemId)
    mkdirSync(dir, { recursive: true })
    const ext = extname(name)
    const stem = name.slice(0, name.length - ext.length)
    let candidate = name
    for (let i = 1; existsSync(join(dir, candidate)); i++) candidate = `${stem} (${i})${ext}`
    writeFileSync(join(dir, candidate), bytes, { flag: 'wx' })
    return `${LOCAL_PREFIX}${itemId}/${candidate}`
  }

  /** 참조 → 실제 경로. 저장소 폴더 밖을 가리키면 null (경로 조작 방지) */
  resolve(ref: unknown): string | null {
    if (typeof ref !== 'string' || !ref.startsWith(LOCAL_PREFIX)) return null
    const parts = ref.slice(LOCAL_PREFIX.length).split('/')
    if (parts.length !== 2 || !isValidId(parts[0]) || sanitizeFileName(parts[1]) !== parts[1]) {
      return null
    }
    const full = resolve(this.root, parts[0], parts[1])
    const rel = relative(this.root, full)
    if (rel.startsWith('..') || rel.includes(`..${sep}`)) return null
    return full
  }

  exists(ref: unknown): boolean {
    const p = this.resolve(ref)
    return !!p && existsSync(p)
  }

  /** 이미지 미리보기 data URL (이미지가 아니거나 너무 크면 null) */
  preview(ref: unknown): string | null {
    const p = this.resolve(ref)
    if (!p || !isImageName(p) || !existsSync(p)) return null
    if (statSync(p).size > MAX_PREVIEW_BYTES) return null
    return `data:${MIME[extensionOf(p)]};base64,${readFileSync(p).toString('base64')}`
  }

  remove(ref: unknown): void {
    const p = this.resolve(ref)
    if (p) rmSync(p, { force: true })
  }
}

function toBytes(data: unknown): Uint8Array | null {
  if (data instanceof Uint8Array) return data
  if (data instanceof ArrayBuffer) return new Uint8Array(data)
  return null
}
