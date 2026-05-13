const API = '';

// ── Playlist automática (toca quando a fila está vazia) ──────────────────────
// Para adicionar músicas: busque no YouTube, copie o ID da URL e adicione aqui
const FALLBACK_PLAYLIST = [
  { videoId: 'OPf0YbXqDm0', title: 'Uptown Funk',              channel: 'Mark Ronson ft. Bruno Mars' },
  { videoId: 'ZbZSe6N_BXs', title: 'Happy',                    channel: 'Pharrell Williams'          },
  { videoId: 'nfWlot6h_JM', title: 'Shake It Off',             channel: 'Taylor Swift'               },
  { videoId: 'ru0K8uLW32k', title: "Can't Stop the Feeling",   channel: 'Justin Timberlake'          },
  { videoId: 'CevxZvSJLk8', title: 'Roar',                     channel: 'Katy Perry'                 },
  { videoId: 'q0yfMTifbBA', title: 'Whistle',                  channel: 'Flo Rida'                   },
  { videoId: 'hT_nvWreIhg', title: 'Counting Stars',           channel: 'OneRepublic'                },
  { videoId: 'TUVcZfQe-Kw', title: 'Levitating',               channel: 'Dua Lipa'                   },
];

function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── Estado ────────────────────────────────────────────────────────────────────
let ytPlayer            = null;
let currentItem         = null;
let isAdvancing         = false;
let isFallbackMode      = false;
let fallbackQueue       = [];
let fallbackIndex       = 0;
let fallbackCheckTimer  = null;

// ── YouTube IFrame Player ─────────────────────────────────────────────────────

function loadVideo(videoId) {
  if (ytPlayer) { ytPlayer.loadVideoById(videoId); return; }
  ytPlayer = new YT.Player('yt-player', {
    videoId,
    playerVars: { autoplay: 1, controls: 1, rel: 0, modestbranding: 1 },
    events: {
      onReady:       (e) => e.target.playVideo(),
      onStateChange: onPlayerStateChange,
      onError:       () => setTimeout(isFallbackMode ? nextFallback : advance, 3000),
    },
  });
}

function onPlayerStateChange(e) {
  if (e.data === YT.PlayerState.ENDED) {
    isFallbackMode ? nextFallback() : advance();
  }
}

// ── Controle de fila ──────────────────────────────────────────────────────────

async function fetchCurrent() {
  try {
    const item = await fetch(`${API}/api/queue/current`).then(r => r.json());
    handleItem(item);
  } catch {}
}

async function advance() {
  if (isAdvancing) return;
  isAdvancing = true;
  try {
    const next = await fetch(`${API}/api/queue/advance`, { method: 'POST' }).then(r => r.json());
    handleItem(next);
  } catch {} finally { isAdvancing = false; }
}

function handleItem(item) {
  if (!item) {
    // Fila vazia → entra no modo automático (se ainda não estiver)
    if (!isFallbackMode) enterFallback();
    return;
  }

  // Chegou uma música real → sai do modo automático
  exitFallback();

  if (currentItem?.id === item.id) return;
  currentItem = item;

  showNowPlaying(item.thumbnail, item.title, `${item.channel} · ${item.duration_label} · pedido por ${item.username}`);
  setStatus(true, `▶ ${item.title}`);

  const go = () => loadVideo(item.video_id);
  window._ytReady ? go() : (window._ytReadyCallback = go);

  refreshQueue();
}

// ── Modo automático ───────────────────────────────────────────────────────────

function enterFallback() {
  isFallbackMode     = true;
  currentItem        = null;
  fallbackQueue      = shuffled(FALLBACK_PLAYLIST);
  fallbackIndex      = 0;
  playFallbackTrack();
  // Verifica se alguém pediu uma música a cada 20s
  fallbackCheckTimer = setInterval(checkQueueInFallback, 20000);
}

function exitFallback() {
  if (!isFallbackMode) return;
  isFallbackMode = false;
  clearInterval(fallbackCheckTimer);
  fallbackCheckTimer = null;
}

function playFallbackTrack() {
  const track = fallbackQueue[fallbackIndex];
  showNowPlaying(
    `https://i.ytimg.com/vi/${track.videoId}/mqdefault.jpg`,
    track.title,
    `${track.channel} · 🔀 Modo automático`
  );
  setStatus(true, `🔀 Auto: ${track.title}`);
  renderQueue([]);

  const go = () => loadVideo(track.videoId);
  window._ytReady ? go() : (window._ytReadyCallback = go);
}

function nextFallback() {
  fallbackIndex++;
  if (fallbackIndex >= fallbackQueue.length) {
    fallbackQueue = shuffled(FALLBACK_PLAYLIST);
    fallbackIndex = 0;
  }
  checkQueueInFallback();
}

async function checkQueueInFallback() {
  try {
    const item = await fetch(`${API}/api/queue/current`).then(r => r.json());
    if (item) {
      handleItem(item); // música pedida → sai do automático
    } else {
      playFallbackTrack(); // ainda vazio → próxima automática
    }
  } catch {
    playFallbackTrack();
  }
}

// ── Painel de fila (lateral) ──────────────────────────────────────────────────

async function refreshQueue() {
  try {
    const items = await fetch(`${API}/api/queue/list`).then(r => r.json());
    renderQueue(items);
  } catch {}
}

function renderQueue(items) {
  const el = document.getElementById('queue-list');
  if (!items?.length) {
    el.innerHTML = '<div class="q-empty">Fila vazia · modo automático</div>';
    return;
  }
  el.innerHTML = items.map(item => `
    <div class="q-item${item.status === 'playing' ? ' playing' : ''}">
      <img src="${item.thumbnail || ''}" alt="" />
      <div class="q-item-meta">
        <div class="qt">${item.title}</div>
        <div class="qu">${item.username} · ${item.duration_label}</div>
      </div>
    </div>`).join('');
}

// ── UI helpers ────────────────────────────────────────────────────────────────

function showNowPlaying(thumb, title, sub) {
  document.getElementById('idle-screen').style.display        = 'none';
  document.getElementById('player-container').style.display   = '';
  document.getElementById('now-playing-info').style.display   = 'flex';
  document.getElementById('now-thumb').src                    = thumb;
  document.getElementById('now-title').textContent            = title;
  document.getElementById('now-sub').textContent              = sub;
}

function setStatus(live, text) {
  document.getElementById('status-dot').classList.toggle('live', live);
  document.getElementById('status-text').textContent = text;
}

// ── Boot ──────────────────────────────────────────────────────────────────────
fetchCurrent();
setInterval(refreshQueue, 15000);
