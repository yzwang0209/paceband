/** IndexedDB 持久化：训练记录可能上百条，localStorage 5MB 不够 */
import type { StateStorage } from 'zustand/middleware'

const DB_NAME = 'paceband'
const DB_VERSION = 1
const STORE = 'kv'
const KEY = 'paceband-state'

let dbPromise: Promise<IDBDatabase | null> | null = null

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null)
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => resolve(null)
  })
  return dbPromise
}

async function withStore<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> {
  const db = await openDb()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

const memory = new Map<string, string>()

export const stateStorage: StateStorage = {
  async getItem(name) {
    const v = await withStore<string>('readonly', (s) => s.get(name) as IDBRequest<string>)
    if (v !== null && v !== undefined) return v
    if (typeof localStorage !== 'undefined') {
      try {
        return localStorage.getItem(name)
      } catch {
        return memory.get(name) ?? null
      }
    }
    return memory.get(name) ?? null
  },
  async setItem(name, value) {
    const ok = await withStore('readwrite', (s) => s.put(value, name) as IDBRequest<string>)
    if (ok === null && typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(name, value)
        return
      } catch {
        /* 容量不足时退回内存 */
      }
    }
    memory.set(name, value)
  },
  async removeItem(name) {
    await withStore('readwrite', (s) => s.delete(name) as unknown as IDBRequest<string>)
    memory.delete(name)
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(name)
      } catch {
        /* ignore */
      }
    }
  },
}

export const STORAGE_KEY = KEY
