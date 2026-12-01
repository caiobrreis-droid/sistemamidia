import { createWriteStream } from 'node:fs'
import { mkdir, unlink } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { id, pool } from './db.js'

/**
 * Files people attach to cards (videos, photos, audio) live on disk: a Railway volume in production
 * (RAILWAY_VOLUME_MOUNT_PATH), or ./uploads when running locally. Metadata lives in Postgres.
 */
export const UPLOAD_DIR = resolve(
  process.env.UPLOAD_DIR || (process.env.RAILWAY_VOLUME_MOUNT_PATH ? join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'uploads') : 'uploads'),
)
export const MAX_FILE_BYTES = Number(process.env.MAX_FILE_MB || 1024) * 1024 * 1024

export async function migrateFiles() {
  await mkdir(UPLOAD_DIR, { recursive: true })
  await pool.query(`
    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      card_id TEXT NOT NULL,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      mime TEXT NOT NULL,
      size BIGINT NOT NULL,
      voice BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS attachments_card_idx ON attachments (card_id, created_at);
  `)
  if (!process.env.RAILWAY_VOLUME_MOUNT_PATH && process.env.NODE_ENV === 'production') {
    console.warn(`Sem volume configurado: arquivos enviados ficam em ${UPLOAD_DIR} e somem a cada deploy.`)
  }
}

const toJson = (r) => ({
  id: r.id,
  cardId: r.card_id,
  userId: r.user_id,
  name: r.name,
  mime: r.mime,
  size: Number(r.size),
  voice: r.voice,
  createdAt: r.created_at,
  url: `/api/files/${r.id}`,
})

/** All attachments grouped by card, for the board payload. */
export async function attachmentsByCard() {
  const { rows } = await pool.query('SELECT * FROM attachments ORDER BY created_at')
  const out = {}
  for (const r of rows) (out[r.card_id] ||= []).push(toJson(r))
  return out
}

export async function getAttachment(fileId) {
  const { rows } = await pool.query('SELECT * FROM attachments WHERE id = $1', [fileId])
  return rows[0] ? { ...toJson(rows[0]), path: join(UPLOAD_DIR, rows[0].id) } : null
}

class TooLarge extends Error {}

/** Streams the request body to disk, so big videos never sit in memory. */
export async function saveUpload(req, { cardId, userId, name, mime, voice }) {
  const fileId = id()
  const dest = join(UPLOAD_DIR, fileId)
  let size = 0
  const counter = new Transform({
    transform(chunk, _enc, cb) {
      size += chunk.length
      if (size > MAX_FILE_BYTES) cb(new TooLarge())
      else cb(null, chunk)
    },
  })
  try {
    await pipeline(req, counter, createWriteStream(dest))
  } catch (e) {
    await unlink(dest).catch(() => {})
    if (e instanceof TooLarge) return { error: 'too-large' }
    throw e
  }
  if (size === 0) {
    await unlink(dest).catch(() => {})
    return { error: 'empty' }
  }
  const { rows } = await pool.query(
    'INSERT INTO attachments (id, card_id, user_id, name, mime, size, voice) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
    [fileId, cardId, userId, name, mime, size, voice],
  )
  return { attachment: toJson(rows[0]) }
}

export async function deleteAttachment(fileId) {
  const { rows } = await pool.query('DELETE FROM attachments WHERE id = $1 RETURNING id, card_id, name', [fileId])
  if (rows[0]) await unlink(join(UPLOAD_DIR, rows[0].id)).catch(() => {})
  return rows[0] || null
}

export async function deleteCardFiles(cardId) {
  const { rows } = await pool.query('DELETE FROM attachments WHERE card_id = $1 RETURNING id', [cardId])
  await Promise.all(rows.map((r) => unlink(join(UPLOAD_DIR, r.id)).catch(() => {})))
}
