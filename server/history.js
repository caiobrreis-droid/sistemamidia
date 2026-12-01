import { pool } from './db.js'

export async function migrateHistory() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS card_events (
      id BIGSERIAL PRIMARY KEY,
      card_id TEXT NOT NULL,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      user_name TEXT,
      kind TEXT NOT NULL,
      detail JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS card_events_card_idx ON card_events (card_id, created_at DESC);
  `)
}

/** Human labels for the fields people can change on a card. */
const FIELDS = [
  ['title', 'o título'],
  ['description', 'o briefing'],
  ['mandato', 'o mandato'],
  ['formato', 'os formatos'],
  ['formatos', 'os formatos'],
  ['prioridade', 'a prioridade'],
  ['start', 'as datas'],
  ['due', 'as datas'],
  ['dueTime', 'o horário'],
  ['memberIds', 'os responsáveis'],
  ['checklist', 'o checklist'],
  ['caption', 'a legenda'],
  ['links', 'os links'],
  ['postUrls', 'o link da publicação'],
  ['cover', 'a capa'],
  ['coverTheme', 'a capa'],
]

export function changedFields(prev = {}, next = {}) {
  const out = new Set()
  for (const [key, label] of FIELDS) {
    if (JSON.stringify(prev[key] ?? null) !== JSON.stringify(next[key] ?? null)) out.add(label)
  }
  return [...out]
}

/** Never let history logging break the actual request. */
async function safe(fn) {
  try {
    await fn()
  } catch (e) {
    console.error('Falha ao registrar histórico:', e.message)
  }
}

export const recordEvent = (cardId, user, kind, detail = {}) =>
  safe(() =>
    pool.query('INSERT INTO card_events (card_id, user_id, user_name, kind, detail) VALUES ($1, $2, $3, $4, $5)', [cardId, user.id, user.name, kind, detail]),
  )

/**
 * Edits are saved while people type, so consecutive edits by the same person within
 * 10 minutes are merged into one history entry instead of dozens.
 */
export const recordEdit = (cardId, user, fields) =>
  safe(async () => {
    if (!fields.length) return
    const { rows } = await pool.query(
      `SELECT id, detail FROM card_events
        WHERE card_id = $1 AND user_id = $2 AND kind = 'edit' AND created_at > now() - interval '10 minutes'
        ORDER BY created_at DESC LIMIT 1`,
      [cardId, user.id],
    )
    // Only merge into the latest event of the card, so the timeline stays in order.
    const latest = await pool.query('SELECT id FROM card_events WHERE card_id = $1 ORDER BY created_at DESC LIMIT 1', [cardId])
    if (rows[0] && latest.rows[0]?.id === rows[0].id) {
      const merged = [...new Set([...(rows[0].detail.fields || []), ...fields])]
      await pool.query('UPDATE card_events SET detail = $2, created_at = now() WHERE id = $1', [rows[0].id, { fields: merged }])
    } else {
      await pool.query("INSERT INTO card_events (card_id, user_id, user_name, kind, detail) VALUES ($1, $2, $3, 'edit', $4)", [cardId, user.id, user.name, { fields }])
    }
  })

export async function listEvents(cardId) {
  const { rows } = await pool.query(
    'SELECT id, user_id, user_name, kind, detail, created_at FROM card_events WHERE card_id = $1 ORDER BY created_at DESC LIMIT 60',
    [cardId],
  )
  return rows.map((r) => ({ id: String(r.id), userId: r.user_id, userName: r.user_name, kind: r.kind, detail: r.detail, createdAt: r.created_at }))
}

export const deleteEvents = (cardId) => safe(() => pool.query('DELETE FROM card_events WHERE card_id = $1', [cardId]))
