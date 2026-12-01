import type { Attachment, BoardState, Card, CardEvent, Member, Prefs } from './types'

export type Review = { review: 'approved' | 'changes'; note?: string }

/** Uploads a file to a card with progress (fetch can't report upload progress). */
export function uploadFile(cardId: string, file: Blob, name: string, opts: { voice?: boolean; onProgress?: (f: number) => void } = {}) {
  return new Promise<Attachment>((resolve, reject) => {
    const q = new URLSearchParams({ name, type: file.type || 'application/octet-stream' })
    if (opts.voice) q.set('voice', '1')
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `/api/cards/${encodeURIComponent(cardId)}/files?${q}`)
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.setRequestHeader('X-Client-Id', CLIENT_ID)
    xhr.upload.onprogress = (e) => e.lengthComputable && opts.onProgress?.(e.loaded / e.total)
    xhr.onload = () => {
      let data: { attachment?: Attachment; error?: string } = {}
      try {
        data = JSON.parse(xhr.responseText)
      } catch {
        /* non-JSON error page */
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.attachment) resolve(data.attachment)
      else reject(new ApiError(xhr.status, data.error || (xhr.status === 413 ? 'Arquivo grande demais' : 'Falha ao enviar o arquivo')))
    }
    xhr.onerror = () => reject(new ApiError(0, 'Sem conexão. O arquivo não foi enviado.'))
    xhr.send(file)
  })
}

/** Identifies this browser tab so we can ignore our own realtime echoes. */
export const CLIENT_ID = Math.random().toString(36).slice(2)

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-Client-Id': CLIENT_ID },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error || 'Falha na comunicação com o servidor')
  return data as T
}

export const api = {
  me: () => req<{ user: Member }>('GET', '/api/me'),
  login: (email: string, password: string) => req<{ user: Member }>('POST', '/api/login', { email, password }),
  logout: () => req('POST', '/api/logout'),
  board: () => req<BoardState>('GET', '/api/board'),
  addCard: (columnId: string, card: Card) => req('POST', '/api/cards', { columnId, card }),
  updateCard: (card: Card) => req('PUT', `/api/cards/${card.id}`, { card }),
  moveCard: (id: string, toColumn: string, toIndex: number, review?: Review) => req('POST', `/api/cards/${id}/move`, { toColumn, toIndex, ...review }),
  deleteFile: (id: string) => req('DELETE', `/api/files/${encodeURIComponent(id)}`),
  removeCard: (id: string) => req('DELETE', `/api/cards/${id}`),
  addUser: (u: { name: string; email: string; password: string; role: string; isAdmin: boolean }) => req<{ user: Member }>('POST', '/api/users', u),
  removeUser: (id: string) => req('DELETE', `/api/users/${id}`),
  history: (cardId: string) => req<{ events: CardEvent[] }>('GET', `/api/cards/${encodeURIComponent(cardId)}/history`),
  savePrefs:(prefs: Prefs) => req('PUT', '/api/me/prefs', { prefs }),
  changePassword:(current: string, next: string) => req('PUT', '/api/me/password', { current, next }),
}
