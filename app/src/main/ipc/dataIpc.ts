import { ipcMain, shell } from 'electron'
import { IpcChannel } from '../../shared/ipc'
import { DomainError, notFound } from '../repo/errors'
import { isBlockedFile } from '../../shared/attachments'
import type { AttachmentStore } from '../attachments/attachmentStore'
import type { AttachmentService } from '../attachments/attachmentService'
import { toResult } from './toResult'
import type { ItemRepository } from '../repo/itemRepository'
import type { ActivityRepository } from '../repo/activityRepository'
import type { ConfigRepository } from '../repo/configRepository'

const str = (v: unknown): string => (typeof v === 'string' ? v : '')

export interface DataRepos {
  items: ItemRepository
  activity: ActivityRepository
  config: ConfigRepository
  attachmentStore: AttachmentStore
  attachments: AttachmentService
}

// renderer에서 온 인자는 모두 unknown으로 받고 저장소에서 검사한다
export function registerDataIpc(repos: DataRepos): void {
  const { items, activity, config, attachmentStore, attachments } = repos
  const handle = (channel: string, fn: (...args: unknown[]) => unknown): void => {
    ipcMain.handle(channel, (_e, ...args) => toResult(() => fn(...args)))
  }

  handle(IpcChannel.ItemsList, (filter) => items.list(filter))
  handle(IpcChannel.ItemsGet, (id) => {
    const item = items.get(str(id))
    if (!item) throw notFound('항목')
    return item
  })
  handle(IpcChannel.ItemsCreate, (input) => items.create(input))
  handle(IpcChannel.ItemsUpdate, (id, patch, expected) =>
    items.update(str(id), patch, str(expected))
  )

  handle(IpcChannel.CommentsList, (itemId) => activity.listComments(str(itemId)))
  handle(IpcChannel.CommentsAdd, (itemId, content) => activity.addComment(itemId, content))
  handle(IpcChannel.RunsList, (itemId) => activity.listRuns(str(itemId)))
  handle(IpcChannel.RunsAdd, (input) => activity.addRun(input))
  handle(IpcChannel.RunsBuilds, () => activity.listBuilds())
  handle(IpcChannel.RunsForBuild, (build) => activity.latestRunsForBuild(str(build).trim()))

  handle(IpcChannel.ConfigAreas, () => config.listAreas())
  handle(IpcChannel.ConfigUsers, () => config.listUsers())

  handle(IpcChannel.AttachmentsAdd, (itemId, name, data) => attachments.add(itemId, name, data))
  handle(IpcChannel.AttachmentsRemove, (itemId, ref) => attachments.remove(itemId, ref))
  handle(IpcChannel.AttachmentsPreview, (ref) => attachmentStore.preview(ref))
  // shell 호출은 비동기라 ipcMain.handle을 직접 사용
  ipcMain.handle(IpcChannel.AttachmentsOpen, async (_e, ref: unknown) => {
    const r = str(ref)
    if (/^https?:\/\//i.test(r)) {
      await shell.openExternal(r)
      return { ok: true, data: null }
    }
    const path = attachmentStore.resolve(r)
    if (!path || isBlockedFile(path) || !attachmentStore.exists(r)) {
      return toResult(() => {
        throw notFound('첨부 파일')
      })
    }
    const err = await shell.openPath(path)
    return err
      ? toResult(() => {
          throw new DomainError({ code: 'internal', message: `파일을 열 수 없습니다: ${err}` })
        })
      : { ok: true, data: null }
  })
}
