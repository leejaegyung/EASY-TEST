import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannel, type RendererApi } from '../shared/ipc'

// renderer에는 ipcRenderer를 직접 노출하지 않고, 정해진 함수만 노출한다.
const api: RendererApi = {
  getAppInfo: () => ipcRenderer.invoke(IpcChannel.GetAppInfo),
  getSettings: () => ipcRenderer.invoke(IpcChannel.GetSettings),
  saveSettings: (settings) => ipcRenderer.invoke(IpcChannel.SaveSettings, settings),
  getSecretStatus: () => ipcRenderer.invoke(IpcChannel.GetSecretStatus),
  setSecret: (key, value) => ipcRenderer.invoke(IpcChannel.SetSecret, key, value),
  deleteSecret: (key) => ipcRenderer.invoke(IpcChannel.DeleteSecret, key)
}

contextBridge.exposeInMainWorld('api', api)
