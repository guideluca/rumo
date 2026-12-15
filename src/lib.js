// Constantes, datas e o interpretador da captura rápida.

export const AREAS = {
  Pessoal: '#A3B1E8',
  Trabalho: '#B9A3E8',
  Estudos: '#6FC3D9',
  Viagens: '#E8A3C4',
  'Finanças': '#9CCB8A',
  'Saúde': '#7FD1BE',
};
export const AREA_LIST = Object.keys(AREAS);

export const PRIORITIES = {
  alta: { label: 'Alta', color: '#E8857A' },
  media: { label: 'Média', color: '#E0B565' },
  baixa: { label: 'Baixa', color: '#7FC2A8' },
};

export const COLUMNS = [
  { id: 'entrada', title: 'Entrada', color: '#8FB3C6', hint: 'Chegou pelo Gmail ou captura rápida' },
  { id: 'afazer', title: 'A fazer', color: '#9AA8C7' },
  { id: 'fazendo', title: 'Fazendo', color: '#E0B565' },
  { id: 'feito', title: 'Feito', color: '#9CCB8A' },
];

export const SOURCES = {
  manual: { label: 'Manual', d: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z' },
  gmail: { label: 'Gmail', d: 'M3 5h18v14H3zM3 7l9 6 9-6' },
  agenda: { label: 'Agenda', d: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4' },
  retorno: { label: 'Retorno', d: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5' },
  rotina: { label: 'Rotina', d: 'M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4' },
  conta: { label: 'Conta', d: 'M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 7l12-3v3M16 14h2' },
};

export const BANKS = ['Itaú', 'Nubank', 'Mercado Pago', 'PicPay', 'Banco Inter'];

export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

export function uid(prefix = 'id') {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---------- datas (sempre no fuso local, formato YYYY-MM-DD) ----------
const pad = (n) => String(n).padStart(2, '0');
export const daysInMonth = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
export const monthOffset = (iso, n) => { const [y, m] = iso.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const todayISO = () => toISO(new Date());
export const addDays = (iso, n) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
export const addMonths = (iso, n) => {
  const d = fromISO(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISO(d);
};
export const diffDays = (a, b) => Math.round((fromISO(b) - fromISO(a)) / 86400000);
export const startOfWeek = (iso) => {
  const d = fromISO(iso);
  const wd = (d.getDay() + 6) % 7; // segunda = 0
  return addDays(iso, -wd);
};

const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WD_LONG = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MO_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export const wdShort = (iso) => WD[fromISO(iso).getDay()];
export const dayNum = (iso) => fromISO(iso).getDate();
export const fmtShort = (iso) => {
  if (!iso) return 'Sem data';
  const d = fromISO(iso);
  return `${WD[d.getDay()]}, ${d.getDate()} ${MO[d.getMonth()]}`;
};
export const fmtLong = (iso) => {
  const d = fromISO(iso);
  return `${WD_LONG[d.getDay()]}, ${d.getDate()} de ${MO_LONG[d.getMonth()]}`;
};
export const fmtMonthYear = (iso) => {
  const d = fromISO(iso);
  return `${MO[d.getMonth()]}/${d.getFullYear()}`;
};
export const fmtMonthName = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return `${MO_LONG[m - 1]} de ${y}`;
};

// Texto curto e relativo para prazos: "Hoje", "Amanhã", "Atrasado", "Qua, 16 dez"
export function relDue(iso, today = todayISO()) {
  if (!iso) return { text: 'Sem data', late: false };
  const n = diffDays(today, iso);
  if (n < 0) return { text: n === -1 ? 'Ontem' : `Atrasado ${-n}d`, late: true };
  if (n === 0) return { text: 'Hoje', late: false };
  if (n === 1) return { text: 'Amanhã', late: false };
  return { text: fmtShort(iso), late: false };
}

export const timeToMin = (t) => {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};
export const minToTime = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;

export const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
};

export const money = (v) =>
  (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// ---------- captura rápida ----------
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const AREA_KEYS = {
  pessoal: 'Pessoal', trabalho: 'Trabalho', estudos: 'Estudos', estudo: 'Estudos',
  viagens: 'Viagens', viagem: 'Viagens', financas: 'Finanças', financa: 'Finanças',
  saude: 'Saúde', medico: 'Saúde',
};
const WEEKDAYS = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };

// "Pagar aluguel sexta 18h #finanças !alta" → { title, area, priority, date, start, end }
export function parseQuick(text, today = todayISO()) {
  let s = ' ' + text.trim() + ' ';
  const out = { area: null, priority: null, date: '', start: '', end: '' };

  s = s.replace(/\s#([\p{L}]+)/gu, (m, w) => {
    const a = AREA_KEYS[norm(w)];
    if (a) { out.area = a; return ' '; }
    return m;
  });
  s = s.replace(/\s!(alta|m[eé]dia|baixa|urgente)\b/giu, (m, w) => {
    const k = norm(w);
    out.priority = k === 'urgente' ? 'alta' : k;
    return ' ';
  });

  // horário: 18h, 18h30, 18:30, às 18h, 14h-15h30
  const T = '(\\d{1,2})(?:[:h](\\d{2})|h)';
  const range = new RegExp(`\\s(?:[àa]s\\s)?${T}\\s?(?:-|até|a)\\s?${T}(?=\\s)`, 'iu');
  const single = new RegExp(`\\s(?:[àa]s\\s)?${T}(?=\\s)`, 'iu');
  const toT = (h, m) => (Number(h) <= 23 ? `${String(h).padStart(2, '0')}:${m || '00'}` : '');
  let m = s.match(range);
  if (m) {
    out.start = toT(m[1], m[2]);
    out.end = toT(m[3], m[4]);
    s = s.replace(m[0], ' ');
  } else if ((m = s.match(single))) {
    out.start = toT(m[1], m[2]);
    s = s.replace(m[0], ' ');
  }

  // data
  const n = norm(s);
  let dm;
  if (/\sdepois de amanha\s/.test(n)) {
    out.date = addDays(today, 2);
    s = s.replace(/\sdepois de amanh[ãa]\s/i, ' ');
  } else if (/\samanha\s/.test(n)) {
    out.date = addDays(today, 1);
    s = s.replace(/\samanh[ãa]\s/i, ' ');
  } else if (/\shoje\s/.test(n)) {
    out.date = today;
    s = s.replace(/\shoje\s/i, ' ');
  } else if ((dm = s.match(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/))) {
    const t = fromISO(today);
    let y = dm[3] ? Number(dm[3].length === 2 ? '20' + dm[3] : dm[3]) : t.getFullYear();
    let cand = toISO(new Date(y, Number(dm[2]) - 1, Number(dm[1])));
    if (!dm[3] && cand < today) cand = toISO(new Date(y + 1, Number(dm[2]) - 1, Number(dm[1])));
    out.date = cand;
    s = s.replace(dm[0], ' ');
  } else if ((dm = s.match(/\sdia\s(\d{1,2})(?=\s)/i))) {
    const t = fromISO(today);
    let d = new Date(t.getFullYear(), t.getMonth(), Number(dm[1]));
    if (toISO(d) < today) d = new Date(t.getFullYear(), t.getMonth() + 1, Number(dm[1]));
    out.date = toISO(d);
    s = s.replace(dm[0], ' ');
  } else {
    for (const [word, wd] of Object.entries(WEEKDAYS)) {
      const re = new RegExp(`\\s(?:na |no |nesta |neste |pr[óo]xima |pr[óo]ximo )?${word}(?:-feira)?(?=\\s)`, 'i');
      const hit = norm(s).match(re);
      if (hit) {
        const cur = fromISO(today).getDay();
        let delta = (wd - cur + 7) % 7;
        out.date = addDays(today, delta);
        // remove a palavra original (com acento) na mesma posição
        s = s.slice(0, hit.index) + ' ' + s.slice(hit.index + hit[0].length);
        break;
      }
    }
  }

  if (out.start && !out.date) out.date = today;
  if (out.start && !out.end) out.end = minToTime(timeToMin(out.start) + 60);

  let title = s.replace(/\s+/g, ' ').trim().replace(/\s(?:[àa]s|de|no|na|para|pra)$/i, '').trim();
  title = title.charAt(0).toUpperCase() + title.slice(1);
  return { ...out, title };
}
