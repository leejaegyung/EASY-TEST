import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannel as C, type RendererApi } from '../shared/ipc'

// renderer에는 ipcRenderer를 직접 노출하지 않고, 정해진 함수만 노출한다.
const invoke = ipcRenderer.invoke.bind(ipcRenderer)

const api: RendererApi = {
  getAppInfo: () => invoke(C.GetAppInfo),
  getSettings: () => invoke(C.GetSettings),
  saveSettings: (settings) => invoke(C.SaveSettings, settings),
  getSecretStatus: () => invoke(C.GetSecretStatus),
  setSecret: (key, value) => invoke(C.SetSecret, key, value),
  deleteSecret: (key) => invoke(C.DeleteSecret, key),

  items: {
    list: (filter) => invoke(C.ItemsList, filter),
    get: (id) => invoke(C.ItemsGet, id),
    create: (input) => invoke(C.ItemsCreate, input),
    update: (id, patch, expectedUpdatedAt) => invoke(C.ItemsUpdate, id, patch, expectedUpdatedAt)
  },
  comments: {
    list: (itemId) => invoke(C.CommentsList, itemId),
    add: (itemId, content) => invoke(C.CommentsAdd, itemId, content)
  },
  runs: {
    list: (itemId) => invoke(C.RunsList, itemId),
    add: (input) => invoke(C.RunsAdd, input),
    builds: () => invoke(C.RunsBuilds),
    forBuild: (build) => invoke(C.RunsForBuild, build)
  },
  config: {
    areas: () => invoke(C.ConfigAreas),
    users: () => invoke(C.ConfigUsers)
  },
  attachments: {
    add: (itemId, name, data) => invoke(C.AttachmentsAdd, itemId, name, data),
    remove: (itemId, ref) => invoke(C.AttachmentsRemove, itemId, ref),
    open: (ref) => invoke(C.AttachmentsOpen, ref),
    preview: (ref) => invoke(C.AttachmentsPreview, ref)
  },
  excel: {
    pickImport: () => invoke(C.ExcelImportPick),
    applyImport: (token) => invoke(C.ExcelImportApply, token),
    cancelImport: () => invoke(C.ExcelImportCancel),
    exportAll: () => invoke(C.ExcelExport)
  },
  dataLocation: {
    get: () => invoke(C.DataLocationGet),
    pick: () => invoke(C.DataLocationPick),
    checkDefault: () => invoke(C.DataLocationCheckDefault),
    apply: (dir, mode) => invoke(C.DataLocationApply, dir, mode),
    openFolder: () => invoke(C.DataLocationOpenFolder)
  }
}

contextBridge.exposeInMainWorld('api', api)
