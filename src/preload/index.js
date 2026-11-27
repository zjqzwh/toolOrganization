import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  loadWorkspace: () => ipcRenderer.invoke('workspace:load'),
  saveWorkspace: (workspace) => ipcRenderer.invoke('workspace:save', workspace),
  runTool: (target) => ipcRenderer.invoke('tool:run', target),
  pickToolScript: (kind) => ipcRenderer.invoke('tool:pick-script', kind),
  revealToolDir: (payload) => ipcRenderer.invoke('tool:reveal-dir', payload),
  inspectScript: (payload) => ipcRenderer.invoke('tool:inspect-script', payload),
  listInterpreters: () => ipcRenderer.invoke('interpreter:list'),
  openInterpreterShell: (payload) => ipcRenderer.invoke('interpreter:open-shell', payload),
  loadHistory: () => ipcRenderer.invoke('history:list'),
  openHistoryWindow: () => ipcRenderer.invoke('history:open'),
  // 主进程追加记录后实时推送；返回取消订阅的函数。
  onHistoryChanged: (callback) => {
    const listener = (_event, entries) => callback(entries)
    ipcRenderer.on('history:changed', listener)
    return () => ipcRenderer.removeListener('history:changed', listener)
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  window.electron = electronAPI
  window.api = api
}
