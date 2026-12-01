import { pool } from './db.js'
import { notifyUsers } from './push.js'

// The team works in Brasília time (no daylight saving since 2019).
const TZ = '-03:00'
const HOUR = 60 * 60 * 1000

export async function migrateReminders() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS reminders_sent (
      card_id TEXT NOT NULL,
      due_key TEXT NOT NULL,
      sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (card_id, due_key)
    );
  `)
}

/** Which reminder (if any) a card should get right now. `key` changes when the deadline changes. */
export function reminderFor(card, now = Date.now()) {
  if (!card?.due || !card.memberIds?.length) return null
  if (card.dueTime) {
    const deadline = Date.parse(`${card.due}T${card.dueTime}:00${TZ}`)
    if (Number.isNaN(deadline) || now < deadline - 2 * HOUR || now >= deadline) return null
    return { key: `${card.due}T${card.dueTime}`, title: '⏰ Entrega em até 2 horas', body: `${card.title} · às ${card.dueTime}` }
  }
  const from = Date.parse(`${card.due}T09:00:00${TZ}`)
  const until = Date.parse(`${card.due}T23:59:00${TZ}`)
  if (Number.isNaN(from) || now < from || now > until) return null
  return { key: card.due, title: '📅 Entrega hoje', body: card.title }
}

async function run() {
  try {
    const { rows } = await pool.query("SELECT id, data FROM cards WHERE column_id <> 'concluido' AND data ? 'due'")
    for (const r of rows) {
      const rem = reminderFor(r.data)
      if (!rem) continue
      const sent = await pool.query(
        'INSERT INTO reminders_sent (card_id, due_key) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING card_id',
        [r.id, rem.key],
      )
      if (!sent.rowCount) continue
      await notifyUsers(r.data.memberIds, { title: rem.title, body: rem.body, url: `/?card=${encodeURIComponent(r.id)}`, tag: `due-${r.id}` })
    }
  } catch (e) {
    console.error('Falha ao enviar lembretes:', e.message)
  }
}

export function startReminders() {
  setTimeout(run, 15_000)
  setInterval(run, 5 * 60 * 1000)
}
