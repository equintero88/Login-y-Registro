
import { registerUser, login, getProfile, updateUser, listUsers } from './api.js';

const $  = (sel) => document.querySelector(sel);


const state = {
  token: localStorage.getItem('token') || null,
  username: localStorage.getItem('username') || null
};

// Vistas
function showAuth()   { $('#view-auth').classList.remove('is-hidden'); $('#view-dashboard').classList.add('is-hidden'); }
function showDash()   { $('#view-dashboard').classList.remove('is-hidden'); $('#view-auth').classList.add('is-hidden'); }

// Tabs Auth
function switchAuthTab(which) {
  const isLogin = which === 'login';
  $('#tab-login').classList.toggle('is-active', isLogin);
  $('#tab-register').classList.toggle('is-active', !isLogin);
  $('#form-login').classList.toggle('is-active', isLogin);
  $('#form-register').classList.toggle('is-active', !isLogin);
}

// Sesión
function setAuth(token, username) {
  state.token = token;
  state.username = username;
  localStorage.setItem('token', token);
  localStorage.setItem('username', username);
}
function clearAuth() {
  state.token = null;
  state.username = null;
  localStorage.removeItem('token');
  localStorage.removeItem('username');
}

// Guard 401 centralizado
function handleUnauthorized(err) {
  if (err && err.status === 401) {
    clearAuth();
    // Limpiar formularios al cerrar sesión
    document.getElementById('form-login')?.reset();
    document.getElementById('form-register')?.reset();
    showAuth();
    switchAuthTab('login');
    return true;
  }
  return false;
}

// Watchdog: si tocan token/username en DevTools, cerrar sesión
function startTokenWatchdog() {
  setInterval(() => {
    const t = localStorage.getItem('token');
    const u = localStorage.getItem('username');
    if (t !== state.token || u !== state.username) {
      clearAuth();
      document.getElementById('form-login')?.reset();
      document.getElementById('form-register')?.reset();
      showAuth();
      switchAuthTab('login');
    }
  }, 1000);
}

// Render del perfil actual
function initialsFrom(username) {
  if (!username) return '?';
  const parts = String(username).split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function renderProfile(usuario) {
  const name = usuario?.username ?? '—';
  const score = usuario?.data?.score ?? 0;

  const avatarEl = document.getElementById('profile-avatar');
  const nameEl   = document.getElementById('profile-username');
  const scoreEl  = document.getElementById('profile-score');

  if (avatarEl) avatarEl.textContent = initialsFrom(name);
  if (nameEl)   nameEl.textContent   = name;
  if (scoreEl)  scoreEl.textContent  = String(score);
}


// Leaderboard: lista todos los usuarios locales guardados en este navegador
async function reloadLeaderboard() {
  try {
    const limit = Number($('#lb-limit').value || 20);
    const skip  = Number($('#lb-skip').value  || 0);

    const data = await listUsers({ limit, skip, sort: true }, state.token);
    const users = data?.usuarios || [];

    const tbody = $('#table-lb tbody');
    tbody.innerHTML = '';
    users.forEach((u, i) => {
      const tr = document.createElement('tr');
      if (u.username === state.username) tr.classList.add('me');
      tr.innerHTML = `<td>${i + 1 + skip}</td><td>${u.username}</td><td>${u?.data?.score ?? 0}</td>`;
      tbody.appendChild(tr);
    });
  } catch (err) {
    if (handleUnauthorized(err)) return;
    console.error('Error al cargar leaderboard:', err);
  }
}

// Restaurar sesión al cargar
async function tryRestoreSession() {
  if (!state.token || !state.username) {
    showAuth();
    switchAuthTab('login');
    return;
  }
  try {
    const res = await getProfile(state.username, state.token);
    const usuario = res?.usuario || res;
    renderProfile(usuario);
    showDash();
    await reloadLeaderboard();
  } catch (err) {
    if (!handleUnauthorized(err)) {
      console.error('Error al restaurar sesión:', err);
    }
  }
}

// Listeners
function bindAuthTabs() {
  $('#tab-login').addEventListener('click', () => switchAuthTab('login'));
  $('#tab-register').addEventListener('click', () => switchAuthTab('register'));
}

function bindForms() {
  // Registro
  $('#form-register').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const btn = f.querySelector('button[type="submit"]');
    const msg = $('#msg-register');

    const u = f.username.value.trim();
    const p = f.password.value;

    if (!u || !p) {
      msg.textContent = 'Completa usuario y contraseña.';
      return;
    }

    btn.disabled = true;
    msg.textContent = 'Creando...';
    try {
      await registerUser(u, p);
      msg.textContent = 'Usuario creado. Ahora inicia sesión.';
      f.reset();
      switchAuthTab('login');
    } catch (err) {
      msg.textContent = err.message || 'Error al registrar.';
    } finally {
      btn.disabled = false;
    }
  });

  // Login
  $('#form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const btn = f.querySelector('button[type="submit"]');
    const msg = $('#msg-login');

    const u = f.username.value.trim();
    const p = f.password.value;

    if (!u || !p) {
      msg.textContent = 'Completa usuario y contraseña.';
      return;
    }

    btn.disabled = true;
    msg.textContent = 'Autenticando...';
    try {
      const { usuario, token } = await login(u, p);
      setAuth(token, usuario?.username || u);
      msg.textContent = '';
      await tryRestoreSession();
    } catch (err) {
      if (handleUnauthorized(err)) return;
      msg.textContent = err.message || 'No se pudo iniciar sesión.';
    } finally {
      btn.disabled = false;
    }
  });

  // Logout
  $('#btn-logout').addEventListener('click', () => {
    clearAuth();
    // Limpiar formularios al cerrar sesión
    document.getElementById('form-login')?.reset();
    document.getElementById('form-register')?.reset();

    showAuth();
    switchAuthTab('login');
  });

  // Actualizar score
  $('#form-score').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const msg = $('#msg-score');
    const n = parseInt(f.score.value, 10);
    const score = Number.isFinite(n) ? Math.max(0, n) : NaN;

    if (Number.isNaN(score)) {
      msg.textContent = 'Ingresa un número válido.';
      return;
    }

    msg.textContent = 'Guardando...';
    try {
      await updateUser(state.username, { score }, state.token);
      const res = await getProfile(state.username, state.token);
      const usuario = res?.usuario || res;
      renderProfile(usuario);
      msg.textContent = 'Score actualizado.';
      await reloadLeaderboard();
    } catch (err) {
      if (handleUnauthorized(err)) return;
      msg.textContent = err.message || 'No se pudo actualizar.';
    }
  });

  // Recargar leaderboard
  $('#btn-reload-lb').addEventListener('click', reloadLeaderboard);
}

// Init
function init() {
  showAuth();
  switchAuthTab('login');
  bindAuthTabs();
  bindForms();
  tryRestoreSession();
  startTokenWatchdog(); // Vigilar cambios manuales de token/username
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
