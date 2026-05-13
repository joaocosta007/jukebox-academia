const API = '';
let ytPlayer = null;
let currentItem = null;
let pollInterval = null;
let isAdvancing = false;

// ── YouTube Player ────────────────────────────────────────────────────────────

function createPlayer(videoId) {
  if (ytPlayer) {
    ytPlayer.loadVideoById(videoId);
    return;
  }

  ytPlayer = new YT.Player('yt-player', {
    videoId,
    playerVars: {
      autoplay: 1,
      controls: 1,
      rel: 0,
      modestbranding: 1,
    },
    events: {
      onReady: (e) => e.target.playVideo(),
      onStateChange: onPlayerStateChange,
      onError: onPlayerError,
    },
  });
}

function onPlayerStateChange(event) {
  // state 0 = ended
  if (event.data === YT.PlayerState.ENDED) {
    advance();
  }
}

function onPlayerError() {
  // Vídeo indisponível — avança automaticamente
  setTimeout(advance, 2000);
}

// ── Queue Control ─────────────────────────────────────────────────────────────

async function fetchCurrent() {
  try {
    const res = await fetch(`${API}/api/queue/current`);
    const item = await res.json();
    handleItem(item);
  } catch { /* silencioso */ }
}

async function advance() {
  if (isAdvancing) return;
  isAdvancing = true;

  try {
    const res = await fetch(`${API}/api/queue/advance`, { method: 'POST' });
    const next = await res.json();
    handleItem(next);
  } catch { /* silencioso */ } finally {
    isAdvancing = false;
  }
}

function handleItem(item) {
  if (!item) {
    showIdle();
    currentItem = null;
    startIdlePoll();
    return;
  }

  if (currentItem && currentItem.id === item.id) return;

  currentItem = item;
  stopIdlePoll();
  showPlayer(item);

  const initPlayer = () => createPlayer(item.video_id);

  if (window._ytReady) {
    initPlayer();
  } else {
    window._ytReadyCallback = initPlayer;
  }

  refreshQueue();
}

// ── Idle Polling ──────────────────────────────────────────────────────────────
// Quando a fila está vazia, verifica a cada 10s se entrou nova música

function startIdlePoll() {
  if (pollInterval) return;
  pollInterval = setInterval(fetchCurrent, 10000);
}

function stopIdlePoll() {
  if (pollInterval) { clearInterval(pollInterval); pollInterval = null; }
}

// ── Queue List ────────────────────────────────────────────────────────────────

async function refreshQueue() {
  try {
    const res = await fetch(`${API}/api/queue/list`);
    const items = await res.json();
    renderQueue(items);
  } catch { /* silencioso */ }
}

function renderQueue(items) {
  const el = document.getElementById('queue-list');

  if (!items || items.length === 0) {
    el.innerHTML = '<div class="q-empty">Fila vazia</div>';
    return;
  }

  el.innerHTML = items.map((item) => {
    const isPlaying = item.status === 'playing';
    const thumb = item.thumbnail || '';
    return `
      <div class="q-item${isPlaying ? ' playing' : ''}">
        <img src="${thumb}" alt="" />
        <div class="q-item-meta">
          <div class="qt">${item.title}</div>
          <div class="qu">${item.username} · ${item.duration_label}</div>
        </div>
      </div>`;
  }).join('');
}

// ── UI State ──────────────────────────────────────────────────────────────────

function showIdle() {
  document.getElementById('idle-screen').style.display = 'flex';
  document.getElementById('player-container').style.display = 'none';
  document.getElementById('now-playing-info').style.display = 'none';
  setStatus(false, 'Aguardando músicas...');
  renderQueue([]);
}

function showPlayer(item) {
  document.getElementById('idle-screen').style.display = 'none';
  document.getElementById('player-container').style.display = '';
  document.getElementById('now-playing-info').style.display = 'flex';

  document.getElementById('now-thumb').src = item.thumbnail || '';
  document.getElementById('now-title').textContent = item.title;
  document.getElementById('now-sub').textContent =
    `${item.channel} · ${item.duration_label} · Pedido por ${item.username}`;

  setStatus(true, `Tocando: ${item.title}`);
}

function setStatus(live, text) {
  const dot = document.getElementById('status-dot');
  dot.classList.toggle('live', live);
  document.getElementById('status-text').textContent = text;
}

// ── Boot ──────────────────────────────────────────────────────────────────────
fetchCurrent();
setInterval(refreshQueue, 15000);
