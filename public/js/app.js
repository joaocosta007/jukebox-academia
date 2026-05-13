const API = '';
let token = localStorage.getItem('jukebox_token');
let currentUser = JSON.parse(localStorage.getItem('jukebox_user') || 'null');
let statusInterval = null;
let searchDebounce = null;

// ── Init ──────────────────────────────────────────────────────────────────────

function init() {
  if (token && currentUser) {
    showApp();
  } else {
    showAuth();
  }
}

function showAuth() {
  document.getElementById('auth-section').style.display = '';
  document.getElementById('app-section').style.display = 'none';
  document.getElementById('user-info').style.display = 'none';
}

function showApp() {
  document.getElementById('auth-section').style.display = 'none';
  document.getElementById('app-section').style.display = '';
  document.getElementById('user-info').style.display = 'flex';
  document.getElementById('user-name').textContent = currentUser.name;
  startStatusPolling();
}

// ── Auth Tabs ─────────────────────────────────────────────────────────────────

function showTab(tab) {
  const isLogin = tab === 'login';
  document.getElementById('form-login').style.display = isLogin ? '' : 'none';
  document.getElementById('form-register').style.display = isLogin ? 'none' : '';
  document.getElementById('tab-login').classList.toggle('active', isLogin);
  document.getElementById('tab-register').classList.toggle('active', !isLogin);
  clearAlert('auth-alert');
}

function showAlert(elementId, message, type = 'error') {
  const el = document.getElementById(elementId);
  el.innerHTML = `<div class="alert alert-${type}">${message}</div>`;
}

function clearAlert(elementId) {
  document.getElementById(elementId).innerHTML = '';
}

// ── Register / Login ──────────────────────────────────────────────────────────

async function doRegister() {
  const name = document.getElementById('reg-name').value.trim();
  const username = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value;

  if (!name || !username || !password) {
    return showAlert('auth-alert', 'Preencha todos os campos.');
  }

  try {
    const res = await fetch(`${API}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, username, password }),
    });
    const data = await res.json();
    if (!res.ok) return showAlert('auth-alert', data.error);

    saveSession(data);
    showApp();
  } catch {
    showAlert('auth-alert', 'Erro de conexão. Tente novamente.');
  }
}

async function doLogin() {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;

  if (!username || !password) {
    return showAlert('auth-alert', 'Preencha usuário e senha.');
  }

  try {
    const res = await fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) return showAlert('auth-alert', data.error);

    saveSession(data);
    showApp();
  } catch {
    showAlert('auth-alert', 'Erro de conexão. Tente novamente.');
  }
}

function saveSession(data) {
  token = data.token;
  currentUser = { name: data.name, username: data.username };
  localStorage.setItem('jukebox_token', token);
  localStorage.setItem('jukebox_user', JSON.stringify(currentUser));
}

document.getElementById('btn-logout').addEventListener('click', () => {
  localStorage.removeItem('jukebox_token');
  localStorage.removeItem('jukebox_user');
  token = null;
  currentUser = null;
  clearInterval(statusInterval);
  document.getElementById('results-area').innerHTML = '';
  showAuth();
});

// ── Status da música do usuário ───────────────────────────────────────────────

function startStatusPolling() {
  fetchMyStatus();
  fetchLiveQueue();
  statusInterval = setInterval(() => {
    fetchMyStatus();
    fetchLiveQueue();
  }, 8000);
}

async function fetchMyStatus() {
  try {
    const res = await fetch(`${API}/api/queue/my-status`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401 || res.status === 403) { doLogout(); return; }

    const item = await res.json();
    renderMyStatus(item);
  } catch { /* silencioso — polling */ }
}

function renderMyStatus(item) {
  const banner = document.getElementById('my-status-banner');
  if (!item) {
    banner.style.display = 'none';
    return;
  }

  banner.style.display = 'flex';
  document.getElementById('status-thumb').src = item.thumbnail || 'https://via.placeholder.com/52x52/1a1a1a/888?text=♪';
  document.getElementById('status-title').textContent = item.title;
  document.getElementById('status-channel').textContent = item.channel + ' · ' + item.duration_label;

  const label = document.getElementById('status-label');
  if (item.status === 'playing') {
    label.textContent = '▶ Tocando agora';
    label.style.color = '#1db954';
  } else {
    label.textContent = '⏳ Na fila';
    label.style.color = '#f0a500';
  }
}

// ── Search ────────────────────────────────────────────────────────────────────

document.getElementById('search-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') doSearch();
});

async function doSearch() {
  const q = document.getElementById('search-input').value.trim();
  if (!q) return;

  const area = document.getElementById('results-area');
  area.innerHTML = '<div class="spinner">Buscando...</div>';
  clearAlert('app-alert');

  try {
    const res = await fetch(`${API}/api/search?q=${encodeURIComponent(q)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();

    if (!res.ok) {
      area.innerHTML = '';
      return showAlert('app-alert', data.error);
    }

    if (!data.videos || data.videos.length === 0) {
      area.innerHTML = '<div class="spinner">Nenhum resultado encontrado.</div>';
      return;
    }

    area.innerHTML = `<div class="section-title">Resultados</div><div class="video-list">${data.videos.map(renderVideoCard).join('')}</div>`;
  } catch {
    area.innerHTML = '';
    showAlert('app-alert', 'Erro ao buscar. Verifique sua conexão.');
  }
}

function renderVideoCard(v) {
  const thumb = v.thumbnail || 'https://via.placeholder.com/80x56/1a1a1a/888?text=♪';
  const safeTitle = v.title.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const safeChannel = v.channel.replace(/"/g, '&quot;');
  const safeThumb = thumb.replace(/"/g, '&quot;');

  return `
    <div class="video-card">
      <img src="${safeThumb}" alt="" loading="lazy" />
      <div class="video-meta">
        <div class="vtitle">${v.title}</div>
        <div class="vchannel">${v.channel}</div>
        <div class="vduration">⏱ ${v.duration_label || '?'}</div>
      </div>
      <button class="btn-add" onclick='addToQueue(${JSON.stringify(v)}, this)'>+ Pedir</button>
    </div>`;
}

// ── Add to Queue ──────────────────────────────────────────────────────────────

async function addToQueue(video, btn) {
  btn.disabled = true;
  btn.textContent = '...';
  clearAlert('app-alert');

  try {
    const res = await fetch(`${API}/api/queue/add`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(video),
    });

    const data = await res.json();

    if (!res.ok) {
      btn.disabled = false;
      btn.textContent = '+ Pedir';
      return showAlert('app-alert', data.error, 'error');
    }

    showAlert('app-alert', data.message, 'success');
    btn.textContent = '✓ Pedido';
    fetchMyStatus();
    fetchLiveQueue();
  } catch {
    btn.disabled = false;
    btn.textContent = '+ Pedir';
    showAlert('app-alert', 'Erro ao adicionar. Tente novamente.');
  }
}

// ── Fila ao vivo ──────────────────────────────────────────────────────────────

async function fetchLiveQueue() {
  try {
    const res = await fetch(`${API}/api/queue/list`);
    const items = await res.json();
    renderLiveQueue(items);
  } catch { /* silencioso */ }
}

function renderLiveQueue(items) {
  const section = document.getElementById('live-queue-section');
  const list    = document.getElementById('live-queue-list');

  if (!items || items.length === 0) {
    section.style.display = 'none';
    return;
  }

  section.style.display = '';
  list.innerHTML = items.map((item) => {
    const isPlaying = item.status === 'playing';
    const thumb = item.thumbnail || '';
    return `
      <div class="lq-item${isPlaying ? ' lq-playing' : ''}">
        <img src="${thumb}" alt="" loading="lazy" />
        <div class="lq-meta">
          <div class="lq-title">${item.title}</div>
          <div class="lq-sub">${item.username} · ${item.duration_label}</div>
        </div>
        ${isPlaying ? '<span class="lq-badge">▶ Tocando</span>' : '<span class="lq-pos">Na fila</span>'}
      </div>`;
  }).join('');
}

// ── Start ─────────────────────────────────────────────────────────────────────
init();
