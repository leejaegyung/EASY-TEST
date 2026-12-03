import type { Item } from '../../shared/domain'
import { LOCAL_PREFIX } from '../../shared/attachments'
import type { ItemRepository } from '../repo/itemRepository'
import { notFound } from '../repo/errors'
import type { AttachmentStore } from './attachmentStore'

/** 첨부 파일과 항목의 attachments 목록을 함께 맞춘다 */
export class AttachmentService {
  constructor(
    private readonly items: ItemRepository,
    private readonly store: AttachmentStore
  ) {}

  add(itemId: unknown, name: unknown, data: unknown): Item {
    const id = typeof itemId === 'string' ? itemId : ''
    if (!this.items.exists(id)) throw notFound('항목')
    const ref = this.store.save(id, name, data)
    try {
      return this.items.addAttachment(id, ref)
    } catch (err) {
      this.store.remove(ref) // DB 반영 실패 시 파일도 지워 고아 파일을 남기지 않음
      throw err
    }
  }

  remove(itemId: unknown, ref: unknown): Item {
    const id = typeof itemId === 'string' ? itemId : ''
    const r = typeof ref === 'string' ? ref : ''
    const item = this.items.removeAttachment(id, r)
    // 이 항목 폴더의 로컬 파일만 지운다
    if (r.startsWith(`${LOCAL_PREFIX}${id}/`)) this.store.remove(r)
    return item
  }
}
