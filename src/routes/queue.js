const express = require('express');
const db = require('../db/database');
const authMiddleware = require('../middleware/auth');

const router = express.Router();

// ── Blocklist de gêneros ───────────────────────────────────────────────────────
// Palavras verificadas no título + canal (case-insensitive, palavra inteira)
const BLOCKED_GENRES = [
  {
    name: 'Funk',
    keywords: ['funk', 'baile funk', 'pancadão', 'bonde', 'ostentação'],
  },
  {
    name: 'Trap',
    keywords: ['trap', 'drill', 'phonk', 'pluggnb'],
  },
  {
    name: 'Rock Pesado',
    keywords: [
      'death metal', 'black metal', 'metalcore', 'deathcore',
      'grindcore', 'thrash metal', 'heavy metal', 'hard rock',
      'doom metal', 'sludge', 'noise rock',
    ],
  },
];

function detectBlockedGenre(title, channel) {
  const text = `${title} ${channel}`.toLowerCase();
  for (const genre of BLOCKED_GENRES) {
    for (const kw of genre.keywords) {
      // Verifica palavra inteira (não pega "funky", "trapped", etc.)
      const regex = new RegExp(`(?<![a-záéíóúãõ])${kw}(?![a-záéíóúãõ])`, 'i');
      if (regex.test(text)) {
        return genre.name;
      }
    }
  }
  return null;
}

// Adicionar música à fila (aluno autenticado)
router.post('/add', authMiddleware, (req, res) => {
  const { videoId, title, channel, thumbnail, duration_seconds, duration_label } = req.body;
  const { id: user_id, username } = req.user;

  if (!videoId || !title) {
    return res.status(400).json({ error: 'Dados do vídeo incompletos.' });
  }

  // REGRA: gêneros bloqueados
  const blocked = detectBlockedGenre(title, channel);
  if (blocked) {
    return res.status(403).json({
      error: `Músicas do gênero ${blocked} não são permitidas na academia. Escolha outro estilo!`,
    });
  }

  // REGRA CRÍTICA: 1 música ativa por usuário (pending ou playing)
  const active = db.prepare(
    `SELECT id, title, status FROM queue
     WHERE user_id = ? AND status IN ('pending', 'playing')
     LIMIT 1`
  ).get(user_id);

  if (active) {
    const statusLabel = active.status === 'playing' ? 'tocando agora' : 'aguardando na fila';
    return res.status(429).json({
      error: `Você já tem uma música ${statusLabel}: "${active.title}". Aguarde ela terminar para pedir outra.`,
    });
  }

  db.prepare(
    `INSERT INTO queue (user_id, username, video_id, title, channel, thumbnail, duration_seconds, duration_label)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    user_id, username, videoId, title, channel,
    thumbnail || '', duration_seconds || 0, duration_label || '0:00'
  );

  res.status(201).json({ message: `"${title}" adicionada à fila!` });
});

// Retorna a música atual (playing) ou promove a próxima (pending → playing)
// Usado pelo player admin ao iniciar ou após um avanço
router.get('/current', (req, res) => {
  let current = db.prepare(
    `SELECT * FROM queue WHERE status = 'playing' ORDER BY added_at LIMIT 1`
  ).get();

  if (!current) {
    const next = db.prepare(
      `SELECT * FROM queue WHERE status = 'pending' ORDER BY added_at LIMIT 1`
    ).get();

    if (next) {
      db.prepare(`UPDATE queue SET status = 'playing' WHERE id = ?`).run(next.id);
      current = { ...next, status: 'playing' };
    }
  }

  res.json(current || null);
});

// Marca a música atual como done e promove a próxima
// Chamado pelo player quando o vídeo termina (state === 0)
router.post('/advance', (req, res) => {
  db.prepare(`UPDATE queue SET status = 'done' WHERE status = 'playing'`).run();

  const next = db.prepare(
    `SELECT * FROM queue WHERE status = 'pending' ORDER BY added_at LIMIT 1`
  ).get();

  if (next) {
    db.prepare(`UPDATE queue SET status = 'playing' WHERE id = ?`).run(next.id);
    return res.json({ ...next, status: 'playing' });
  }

  res.json(null);
});

// Lista completa da fila (admin) — pending + playing, excluindo done
router.get('/list', (req, res) => {
  const items = db.prepare(
    `SELECT id, username, title, channel, thumbnail, duration_label, status, added_at
     FROM queue
     WHERE status IN ('pending', 'playing')
     ORDER BY added_at ASC`
  ).all();

  res.json(items);
});

// Consulta o status da própria música na fila (aluno)
router.get('/my-status', authMiddleware, (req, res) => {
  const { id: user_id } = req.user;

  const item = db.prepare(
    `SELECT title, channel, thumbnail, duration_label, status, added_at
     FROM queue
     WHERE user_id = ? AND status IN ('pending', 'playing')
     LIMIT 1`
  ).get(user_id);

  res.json(item || null);
});

module.exports = router;
