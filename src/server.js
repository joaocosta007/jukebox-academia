require('dotenv').config();
const http = require('http');
const express = require('express');
const path = require('path');
const fs = require('fs');

const authRoutes = require('./routes/auth');
const searchRoutes = require('./routes/search');
const queueRoutes = require('./routes/queue');

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(process.cwd(), 'public');

app.use(express.json());

// Rotas da API
app.use('/api/auth', authRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/queue', queueRoutes);

// Páginas HTML
app.get('/', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(fs.readFileSync(path.join(PUBLIC_DIR, 'index.html')));
});

app.get('/player', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(fs.readFileSync(path.join(PUBLIC_DIR, 'player.html')));
});

// Arquivos estáticos (CSS, JS)
app.use(express.static(PUBLIC_DIR));

// Criar servidor HTTP explicitamente (evita bug do Express 5 + Node 24)
const server = http.createServer(app);

server.listen(PORT, () => {
  console.log(`\n🎵 Jukebox de Academia rodando!`);
  console.log(`   Alunos  → http://localhost:${PORT}`);
  console.log(`   Player  → http://localhost:${PORT}/player`);
  console.log(`   YouTube API Key: ${process.env.YOUTUBE_API_KEY ? 'OK' : 'AUSENTE'}\n`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Porta ${PORT} já está em uso. Mude PORT no .env.\n`);
  } else {
    console.error('Erro no servidor:', err);
  }
  process.exit(1);
});
