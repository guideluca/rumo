// Estado do app: dados em cache local + servidor (Google Apps Script) quando conectado.
import { useSyncExternalStore } from 'react';
import { addDays, addMonths, todayISO, uid, startOfWeek, BANKS } from './lib.js';

const KEY_CONN = 'rumo.conn';
const KEY_DATA = 'rumo.data';

export const COLLECTIONS = ['tasks', 'trips', 'consults', 'exams', 'bills', 'banks'];

export const DEFAULT_PREFS = {
  id: 'prefs',
  calToRumo: true,
  calFromRumo: true,
  allDayEvents: false,
  doneMarksEvent: true,
  emailOnCreate: true,
  emailOnDue: true,
  emailDaily: true,
  emailWeekly: false,
  leads: { week: true, day: true, hour: false, morning: true },
  pushOnDue: true,
  financeAppUrl: 'https://guidelluca.github.io/finance-novo/',
};

const readJSON = (k, fallback) => {
  try {
    const v = JSON.parse(localStorage.getItem(k));
    return v ?? fallback;
  } catch (e) {
    return fallback;
  }
};

let conn = readJSON(KEY_CONN, { apiUrl: '', token: '' });
let state = {
  ...emptyData(),
  ...readJSON(KEY_DATA, {}),
  events: [],
  status: 'idle', // idle | loading | ok | error
  error: '',
  toast: '',
};
if (!state.prefs) state.prefs = { ...DEFAULT_PREFS };
if (!conn.apiUrl && !readJSON(KEY_DATA, null)) Object.assign(state, demoData());

const listeners = new Set();
function emit() {
  for (const l of listeners) l();
}
function set(patch, persist = true) {
  state = { ...state, ...patch };
  if (persist) {
    const toSave = {};
    for (const c of COLLECTIONS) toSave[c] = state[c];
    toSave.prefs = state.prefs;
    toSave.demo = state.demo;
    localStorage.setItem(KEY_DATA, JSON.stringify(toSave));
  }
  emit();
}

export function useStore() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state
  );
}
export const getState = () => state;
export const getConn = () => conn;
export const isConnected = () => !!(conn.apiUrl && conn.token);

function emptyData() {
  const d = {};
  for (const c of COLLECTIONS) d[c] = [];
  d.prefs = { ...DEFAULT_PREFS };
  d.demo = false;
  return d;
}

let toastTimer;
export function toast(msg) {
  set({ toast: msg }, false);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => set({ toast: '' }, false), 3200);
}

// ---------- servidor ----------
async function api(action, payload = {}) {
  const res = await fetch(conn.apiUrl, {
    method: 'POST',
    // text/plain evita a verificação CORS extra que o Apps Script não responde
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token: conn.token, action, payload }),
    redirect: 'follow',
  });
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Erro no servidor');
  return json.data;
}

export async function connect(apiUrl, token) {
  const prev = conn;
  conn = { apiUrl: apiUrl.trim(), token: token.trim() };
  try {
    set({ status: 'loading' }, false);
    await api('ping');
    localStorage.setItem(KEY_CONN, JSON.stringify(conn));
    // começa do zero com os dados do servidor (sai do modo demonstração)
    set({ ...emptyData() });
    await load();
    toast('Conectado à sua conta Google');
    return true;
  } catch (e) {
    conn = prev;
    set({ status: 'error', error: String(e.message || e) }, false);
    return false;
  }
}

export function disconnect() {
  conn = { apiUrl: '', token: '' };
  localStorage.removeItem(KEY_CONN);
  set({ ...emptyData(), ...demoData(), status: 'idle', error: '' });
}

export async function load() {
  if (!isConnected()) return;
  set({ status: 'loading' }, false);
  try {
    const data = await api('bootstrap');
    const patch = { status: 'ok', error: '', demo: false };
    for (const c of COLLECTIONS) patch[c] = data[c] || [];
    patch.prefs = { ...DEFAULT_PREFS, ...(data.prefs || {}) };
    set(patch);
  } catch (e) {
    set({ status: 'error', error: String(e.message || e) }, false);
  }
}

export async function loadEvents(fromISO, toISO) {
  if (!isConnected()) {
    set({ events: state.demo ? demoEvents() : [] }, false);
    return;
  }
  try {
    const events = await api('events', { from: fromISO, to: toISO });
    set({ events }, false);
  } catch (e) {
    /* a semana ainda mostra as tarefas */
  }
}

export async function upsert(collection, item) {
  const now = new Date().toISOString();
  const isNew = !item.id;
  const it = { ...item, id: item.id || uid(collection.slice(0, 2)), updatedAt: now, createdAt: item.createdAt || now };
  const list = state[collection];
  const exists = list.some((x) => x.id === it.id);
  set({ [collection]: exists ? list.map((x) => (x.id === it.id ? it : x)) : [...list, it] });
  if (isConnected()) {
    try {
      const saved = await api('save', { collection, item: it, isNew });
      // o servidor pode devolver itens extras (ex.: tarefa de retorno criada pela consulta)
      const merged = { ...state };
      const apply = (coll, x) => {
        const l = merged[coll];
        merged[coll] = l.some((y) => y.id === x.id) ? l.map((y) => (y.id === x.id ? x : y)) : [...l, x];
      };
      apply(collection, saved.item);
      for (const extra of saved.extra || []) apply(extra.collection, extra.item);
      const patch = {};
      for (const c of COLLECTIONS) patch[c] = merged[c];
      set(patch);
    } catch (e) {
      toast('Não consegui salvar no servidor: ' + (e.message || e));
    }
  } else if (collection === 'consults') {
    // modo local: cria o lembrete de retorno aqui mesmo
    const extra = returnTaskFor(it);
    if (extra) upsertLocal('tasks', extra);
  }
  return it;
}

function upsertLocal(collection, it) {
  const list = state[collection];
  set({ [collection]: list.some((x) => x.id === it.id) ? list.map((x) => (x.id === it.id ? it : x)) : [...list, it] });
}

export async function remove(collection, id) {
  set({ [collection]: state[collection].filter((x) => x.id !== id) });
  if (isConnected()) {
    try {
      await api('delete', { collection, id });
    } catch (e) {
      toast('Não consegui apagar no servidor: ' + (e.message || e));
    }
  }
}

export async function savePrefs(patch) {
  const prefs = { ...state.prefs, ...patch };
  set({ prefs });
  if (isConnected()) {
    try {
      await api('savePrefs', { prefs });
    } catch (e) {
      toast('Não consegui salvar as preferências: ' + (e.message || e));
    }
  }
}

export async function sendTestEmail() {
  if (!isConnected()) return toast('Conecte sua conta Google primeiro');
  try {
    await api('testEmail');
    toast('E-mail de teste enviado para o seu Gmail');
  } catch (e) {
    toast('Falhou: ' + (e.message || e));
  }
}

export async function savePushSubscription(sub, device) {
  if (!isConnected()) throw new Error('Conecte sua conta Google primeiro');
  await api('subscribePush', { subscription: sub, device });
}

export async function testPush() {
  if (!isConnected()) return toast('Conecte sua conta Google primeiro');
  try {
    await api('testPush');
    toast('Notificação de teste na fila: chega em até 15 min');
  } catch (e) {
    toast('Falhou: ' + (e.message || e));
  }
}

// Tarefa "Marcar retorno" criada a partir de uma consulta (mesma regra do servidor)
export function returnTaskFor(consult) {
  const months = Number(consult.returnMonths) || 0;
  if (!months || !consult.date) return null;
  const due = addMonths(consult.date, months);
  return {
    id: 'ret_' + consult.id,
    title: `Marcar retorno — ${consult.specialty}`,
    area: 'Saúde',
    priority: 'media',
    status: 'afazer',
    date: addDays(due, -30),
    start: '',
    end: '',
    notes: `Retorno previsto para ${due}. Consulta de ${consult.date}.`,
    source: 'retorno',
    subtasks: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

// ---------- dados de demonstração (antes de conectar) ----------
function demoData() {
  const t = todayISO();
  const task = (title, area, priority, status, date, extra = {}) => ({
    id: uid('ta'), title, area, priority, status, date, start: '', end: '', notes: '', source: 'manual', subtasks: [], ...extra,
  });
  const tasks = [
    task('Confirmar reserva do hotel', 'Viagens', 'alta', 'entrada', t, { source: 'gmail' }),
    task('Boleto do aluguel — imobiliária', 'Finanças', 'alta', 'entrada', addDays(t, 4), { source: 'gmail' }),
    task('Novo módulo no Trailhead', 'Estudos', 'baixa', 'entrada', '', { source: 'gmail' }),
    task('Marcar retorno do oftalmologista', 'Saúde', 'alta', 'afazer', addDays(t, -3), { source: 'retorno' }),
    task('Revisar Segmentação — Data 360', 'Estudos', 'media', 'afazer', addDays(t, 2), { start: '08:00', end: '09:00', subtasks: [{ t: 'Ler o módulo', done: true }, { t: 'Fazer o quiz', done: false }, { t: 'Anotar dúvidas', done: false }] }),
    task('Agendar exame prático da CNH', 'Pessoal', 'media', 'afazer', addDays(t, 4)),
    task('Preparar demo do agente para o cliente', 'Trabalho', 'alta', 'fazendo', addDays(t, 1), { start: '10:00', end: '11:30', subtasks: [{ t: 'Roteiro', done: true }, { t: 'Dados de teste', done: true }, { t: 'Ensaiar', done: false }] }),
    task('Montar portfólio da faculdade', 'Pessoal', 'media', 'fazendo', addDays(t, 6)),
    task('Fechar caixinha do mês da república', 'Finanças', 'media', 'feito', t),
  ];
  const y = new Date().getFullYear();
  const trips = [
    {
      id: uid('tr'), name: 'Europa', start: `${y + 1}-05-15`, end: `${y + 1}-05-23`,
      legs: [
        { city: 'Barcelona', dates: '15 – 17 mai', transport: 'Chegada', transportOk: true, stay: 'Hospedagem reservada', stayOk: true },
        { city: 'Nice', dates: '17 – 18 mai', transport: 'Voo BCN → NCE', transportOk: false, stay: 'Hospedagem', stayOk: false },
        { city: 'Roma', dates: '18 – 20 mai', transport: 'Voo NCE → FCO', transportOk: true, stay: 'Hospedagem', stayOk: false },
        { city: 'Malta', dates: '20 – 22 mai', transport: 'Voo FCO → MLA', transportOk: false, stay: 'Hospedagem', stayOk: false },
        { city: 'Barcelona → São Paulo', dates: '23 mai', transport: 'Voo de volta', transportOk: false, stay: '—', stayOk: true },
      ],
      checklist: [
        { t: 'Passaporte válido', done: true }, { t: 'Cartão sem IOF / conta global', done: true },
        { t: 'Seguro viagem (Schengen)', done: false }, { t: 'Avisar o banco', done: true },
        { t: 'eSIM com dados', done: false }, { t: 'Lista da mala', done: false }, { t: 'Mapas offline', done: false },
      ],
      budget: [
        { label: 'Passagens', plan: 4500, spent: 1900 }, { label: 'Hospedagem', plan: 3000, spent: 600 },
        { label: 'Alimentação', plan: 2000, spent: 0 }, { label: 'Passeios', plan: 1200, spent: 0 },
      ],
      notes: '',
    },
  ];
  const consults = [
    { id: uid('co'), specialty: 'Oftalmologista', professional: '', date: addMonths(t, -13), time: '', place: '', returnMonths: 12, notes: '' },
    { id: uid('co'), specialty: 'Dermatologista', professional: '', date: addMonths(t, -2), time: '', place: '', returnMonths: 3, notes: '' },
    { id: uid('co'), specialty: 'Dentista', professional: '', date: addDays(t, 8), time: '10:00', place: '', returnMonths: 6, notes: 'Limpeza' },
  ];
  const exams = [{ id: uid('ex'), label: 'Exame de sangue — agendar coleta', status: 'pendente', notes: '' }];
  const bills = [
    { id: uid('bi'), name: 'Aluguel da república', due: addDays(t, 4), value: 1150, paid: false, source: 'gmail' },
    { id: uid('bi'), name: 'Fatura Itaú', due: addDays(t, 6), value: 842.3, paid: false, source: 'manual' },
    { id: uid('bi'), name: 'Internet da casa', due: addDays(t, -4), value: 119.9, paid: true, source: 'manual' },
  ];
  const ym = t.slice(0, 7);
  const banks = [{ id: ym, month: ym, done: Object.fromEntries(BANKS.map((b, i) => [b, i < 3])) }];
  return { tasks, trips, consults, exams, bills, banks, prefs: { ...DEFAULT_PREFS }, demo: true };
}

function demoEvents() {
  const w = startOfWeek(todayISO());
  return [
    { id: 'e1', title: 'Daily do projeto', date: w, start: '09:00', end: '09:30', calendar: 'Principal' },
    { id: 'e2', title: 'Academia', date: w, start: '19:00', end: '20:00', calendar: 'Principal' },
    { id: 'e3', title: '1:1 com gestor', date: addDays(w, 2), start: '15:00', end: '16:00', calendar: 'Principal' },
    { id: 'e4', title: 'Aula prática CNH', date: addDays(w, 3), start: '18:30', end: '19:30', calendar: 'Principal' },
  ];
}
