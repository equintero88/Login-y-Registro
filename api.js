

const DB_KEY = 'sid_db';
const TOKEN_TTL = 24 * 60 * 60 * 1000; 

function load() {
  try { return JSON.parse(localStorage.getItem(DB_KEY)) || { users:{}, tokens:{} }; }
  catch { return { users:{}, tokens:{} }; }
}
function save(db) { localStorage.setItem(DB_KEY, JSON.stringify(db)); }

function pub(u) { return u ? { username: u.username, data: u.data || {} } : null; }

function tokenUserOr401(token) {
  const db = load();
  const t = db.tokens[token];
  if (!t) { const e = new Error('No autorizado'); e.status = 401; throw e; }
  if (Date.now() > t.exp) {
    delete db.tokens[token]; save(db);
    const e = new Error('Token expirado'); e.status = 401; throw e;
  }
  return { db, username: t.username };
}

function newToken() {

  return `${Date.now().toString(36)}.${Math.random().toString(36).slice(2)}`;
}

export async function registerUser(username, password) {
  const db = load();
  const u = String(username || '').trim();
  const p = String(password || '');
  if (!u || !p) throw new Error('Usuario y contraseña requeridos');
  if (db.users[u]) throw new Error('Usuario ya existe');

  db.users[u] = { username: u, password: p, data: { score: 0 } };
  save(db);
  return { usuario: pub(db.users[u]) };
}

export async function login(username, password) {
  const db = load();
  const u = db.users[String(username || '').trim()];
  if (!u || u.password !== String(password || '')) {
    throw new Error('Error en usuario o contraseña');
  }
  const token = newToken();
  db.tokens[token] = { username: u.username, exp: Date.now() + TOKEN_TTL };
  save(db);
  return { usuario: pub(u), token };
}

export async function getProfile(username, token) {
  const { db, username: owner } = tokenUserOr401(token);
  if (owner !== String(username || '')) { const e = new Error('No autorizado'); e.status = 401; throw e; }
  const u = db.users[owner];
  if (!u) throw new Error('Usuario no encontrado');
  return { usuario: pub(u) };
}

export async function updateUser(username, data, token) {
  const { db, username: owner } = tokenUserOr401(token);
  if (owner !== String(username || '')) { const e = new Error('No autorizado'); e.status = 401; throw e; }
  const u = db.users[owner];
  if (!u) throw new Error('Usuario no encontrado');
  u.data = { ...(u.data || {}), ...(data || {}) };
  save(db);
  return { usuario: pub(u) };
}

export async function listUsers({ limit = 20, skip = 0, sort = true } = {}, token) {
  const { db } = tokenUserOr401(token);
  let arr = Object.values(db.users).map(pub);
  if (sort) arr.sort((a, b) => (b?.data?.score ?? 0) - (a?.data?.score ?? 0));
  const s = Math.max(0, Number(skip) || 0);
  const e = s + Math.max(1, Number(limit) || 20);
  return { usuarios: arr.slice(s, e) };
}
