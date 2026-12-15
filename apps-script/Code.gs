/**
 * Rumo — servidor no Google Apps Script (roda na SUA conta Google).
 *
 * O que ele faz:
 *  - guarda os dados do app nesta planilha (uma aba por tipo de dado);
 *  - sincroniza tarefas com o Google Agenda nos dois sentidos (agenda "Rumo");
 *  - transforma e-mails com o marcador "Rumo" no Gmail em tarefas na Entrada;
 *  - manda e-mails com design: tarefa criada, prazo chegando, resumo do dia e da semana;
 *  - deixa as notificações push numa fila que o GitHub Actions entrega no celular.
 *
 * Instalação: veja o README do repositório (seção "Como ligar o Google Agenda e os e-mails").
 * Depois de colar este arquivo, rode a função setup() uma vez.
 */

const TZ = 'America/Sao_Paulo';
const APP_URL = 'https://guideluca.github.io/rumo/';
const COLLECTIONS = ['tasks', 'trips', 'consults', 'exams', 'bills', 'banks', 'routines'];
const DEFAULT_ROUTINES = [
  { id: 'rot_aluguel', title: 'Pagar aluguel — Lanza Imóveis', area: 'Finanças', priority: 'alta', day: 10, notes: 'Pagar entre os dias 10 e 15. Conferir os Pix dos moradores antes.', active: true },
  { id: 'rot_internet', title: 'Pedir reembolso da internet no Concur', area: 'Trabalho', priority: 'media', day: 5, notes: 'Anexar a fatura da internet do mês.', active: true },
  { id: 'rot_forma', title: 'Pedir reembolso da parcela do intercâmbio na Forma', area: 'Finanças', priority: 'media', day: 5, notes: 'Anexar o comprovante da parcela do mês.', active: true },
];
const AREA_COLORS = { Pessoal: '#A3B1E8', Trabalho: '#B9A3E8', Estudos: '#6FC3D9', Viagens: '#E8A3C4', 'Finanças': '#9CCB8A', 'Saúde': '#7FD1BE' };
const PRIO = { alta: ['Alta', '#E8857A'], media: ['Média', '#E0B565'], baixa: ['Baixa', '#7FC2A8'] };
const DEFAULT_PREFS = {
  id: 'prefs', calToRumo: true, calFromRumo: true, allDayEvents: false, doneMarksEvent: true,
  emailOnCreate: true, emailOnDue: true, emailDaily: true, emailWeekly: false,
  leads: { week: true, day: true, hour: false, morning: true }, pushOnDue: true,
  financeAppUrl: 'https://guidelluca.github.io/finance-novo/',
};

/* =========================================================================
 * Instalação
 * ========================================================================= */

function setup() {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('TOKEN')) props.setProperty('TOKEN', Utilities.getUuid().replace(/-/g, ''));
  if (!props.getProperty('SPREADSHEET_ID')) props.setProperty('SPREADSHEET_ID', SpreadsheetApp.getActiveSpreadsheet().getId());
  for (const c of COLLECTIONS.concat(['prefs'])) sheet_(c, ['id', 'updatedAt', 'json']);
  sheet_('push', ['endpoint', 'device', 'createdAt', 'json']);
  sheet_('notificacoes', ['id', 'createdAt', 'title', 'body', 'url', 'tag', 'sentAt']);
  sheet_('enviados', ['key', 'at']);
  rumoCalendar_();
  if (!GmailApp.getUserLabelByName('Rumo')) GmailApp.createLabel('Rumo');
  if (!GmailApp.getUserLabelByName('Rumo/Importado')) GmailApp.createLabel('Rumo/Importado');

  for (const t of ScriptApp.getProjectTriggers()) ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('dailyDigest').timeBased().atHour(7).nearMinute(30).everyDays(1).inTimezone(TZ).create();
  ScriptApp.newTrigger('weeklyDigest').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(18).inTimezone(TZ).create();

  const msg = 'Pronto! Seu código de acesso é:\n\n' + props.getProperty('TOKEN') +
    '\n\nAgora: Implantar → Nova implantação → App da Web (Executar como: Eu; Quem pode acessar: Qualquer pessoa).';
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { /* rodando pelo editor */ }
}

function mostrarToken() {
  Logger.log(PropertiesService.getScriptProperties().getProperty('TOKEN'));
}

/* =========================================================================
 * API (o app chama via POST)
 * ========================================================================= */

function doGet() {
  return ContentService.createTextOutput('Rumo API funcionando. Use este endereço no app.');
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'Pedido inválido' });
  }
  if (!body.token || body.token !== PropertiesService.getScriptProperties().getProperty('TOKEN')) {
    return json_({ ok: false, error: 'Código de acesso inválido' });
  }
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const data = route_(body.action, body.payload || {});
    return json_({ ok: true, data: data });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function route_(action, p) {
  switch (action) {
    case 'ping':
      return { email: Session.getEffectiveUser().getEmail() };
    case 'bootstrap': {
      seedRoutines_();
      generateRoutineTasks_(prefs_());
      const out = { prefs: prefs_() };
      for (const c of COLLECTIONS) out[c] = readAll_(c);
      return out;
    }
    case 'save':
      return save_(p.collection, p.item, p.isNew);
    case 'delete':
      return delete_(p.collection, p.id);
    case 'savePrefs':
      upsert_('prefs', Object.assign({}, DEFAULT_PREFS, p.prefs, { id: 'prefs' }));
      return true;
    case 'events':
      return events_(p.from, p.to);
    case 'testEmail':
      sendCreatedEmail_({ title: 'Teste do Rumo', area: 'Pessoal', priority: 'media', status: 'afazer', date: today_(), start: '', end: '', calendarEventId: '' }, 'E-mail de teste');
      return true;
    case 'subscribePush':
      return subscribePush_(p.subscription, p.device);
    case 'testPush':
      notify_('Rumo', 'Notificações funcionando neste aparelho.', APP_URL, 'teste');
      return true;
    case 'pushQueue':
      return pushQueue_();
    case 'pushResult':
      return pushResult_(p.expired || []);
    default:
      throw new Error('Ação desconhecida: ' + action);
  }
}

function save_(collection, item, isNew) {
  if (COLLECTIONS.indexOf(collection) < 0) throw new Error('Coleção inválida');
  const prefs = prefs_();
  const extra = [];
  if (collection === 'tasks') {
    syncTaskToCalendar_(item, prefs);
    upsert_('tasks', item);
    if (isNew && prefs.emailOnCreate) sendCreatedEmail_(item);
  } else if (collection === 'consults') {
    syncConsultToCalendar_(item);
    upsert_('consults', item);
    const ret = returnTaskFor_(item);
    if (ret) {
      const existing = readAll_('tasks').filter(function (t) { return t.id === ret.id; })[0];
      const task = existing ? Object.assign({}, existing, { date: ret.date, notes: ret.notes, title: ret.title }) : ret;
      syncTaskToCalendar_(task, prefs);
      upsert_('tasks', task);
      extra.push({ collection: 'tasks', item: task });
      if (isNew && prefs.emailOnCreate) sendCreatedEmail_(task, 'Retorno agendado para lembrar');
    }
  } else if (collection === 'routines') {
    upsert_('routines', item);
    // atualiza as tarefas do mês que ainda não foram feitas
    const t = today_();
    readAll_('tasks').forEach(function (task) {
      if (task.routineId !== item.id || task.status === 'feito' || task.date < t) return;
      const ym = task.date.slice(0, 7);
      if (!item.active) {
        if (task.calendarEventId) deleteEvent_(task.calendarEventId);
        deleteRow_('tasks', task.id);
        return;
      }
      Object.assign(task, { title: item.title, area: item.area, priority: item.priority, notes: item.notes || '', date: routineDate_(ym, item.day) });
      syncTaskToCalendar_(task, prefs);
      upsert_('tasks', task);
      extra.push({ collection: 'tasks', item: task });
    });
    generateRoutineTasks_(prefs).forEach(function (task) { extra.push({ collection: 'tasks', item: task }); });
  } else {
    upsert_(collection, item);
  }
  return { item: item, extra: extra };
}

function delete_(collection, id) {
  if (COLLECTIONS.indexOf(collection) < 0) throw new Error('Coleção inválida');
  const item = readAll_(collection).filter(function (x) { return x.id === id; })[0];
  if (item && item.calendarEventId) deleteEvent_(item.calendarEventId);
  if (collection === 'tasks' && item && item.routineId) {
    const r = readAll_('routines').filter(function (x) { return x.id === item.routineId; })[0];
    if (r) { r.skipped = (r.skipped || []).concat([item.date.slice(0, 7)]); upsert_('routines', r); }
  }
  if (collection === 'consults') {
    const ret = readAll_('tasks').filter(function (t) { return t.id === 'ret_' + id && t.status !== 'feito'; })[0];
    if (ret) {
      if (ret.calendarEventId) deleteEvent_(ret.calendarEventId);
      deleteRow_('tasks', ret.id);
    }
  }
  deleteRow_(collection, id);
  return true;
}

/* =========================================================================
 * Planilha
 * ========================================================================= */

function ss_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function sheet_(name, header) {
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (header) {
      sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  }
  return sh;
}

function readAll_(name) {
  const sh = sheet_(name, ['id', 'updatedAt', 'json']);
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, 3).getValues()
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      try { return JSON.parse(r[2]); } catch (e) { return null; }
    })
    .filter(Boolean);
}

function upsert_(name, item) {
  const sh = sheet_(name, ['id', 'updatedAt', 'json']);
  const last = sh.getLastRow();
  const row = [item.id, new Date().toISOString(), JSON.stringify(item)];
  if (last >= 2) {
    const ids = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      if (ids[i][0] === item.id) {
        sh.getRange(i + 2, 1, 1, 3).setValues([row]);
        return;
      }
    }
  }
  sh.appendRow(row);
}

function deleteRow_(name, id) {
  const sh = sheet_(name, ['id', 'updatedAt', 'json']);
  const last = sh.getLastRow();
  if (last < 2) return;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] === id) sh.deleteRow(i + 2);
}

function prefs_() {
  const row = readAll_('prefs')[0];
  return Object.assign({}, DEFAULT_PREFS, row || {});
}

/* =========================================================================
 * Datas
 * ========================================================================= */

function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function at_(date, time) { return Utilities.parseDate(date + ' ' + (time || '00:00'), TZ, 'yyyy-MM-dd HH:mm'); }
function ymd_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }
function hm_(d) { return Utilities.formatDate(d, TZ, 'HH:mm'); }
function addDays_(date, n) { const d = at_(date, '12:00'); d.setDate(d.getDate() + n); return ymd_(d); }
function addMonths_(date, n) {
  const p = date.split('-').map(Number);
  let y = p[0];
  let m = p[1] - 1 + n;
  y += Math.floor(m / 12);
  m = ((m % 12) + 12) % 12;
  const last = new Date(y, m + 1, 0).getDate();
  const d = Math.min(p[2], last);
  return y + '-' + ('0' + (m + 1)).slice(-2) + '-' + ('0' + d).slice(-2);
}
const WD_ = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MO_ = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function fmtDate_(date) {
  if (!date) return 'Sem data';
  const d = at_(date, '12:00');
  return WD_[Number(Utilities.formatDate(d, TZ, 'u')) % 7] + ', ' + Number(Utilities.formatDate(d, TZ, 'd')) + ' ' + MO_[Number(Utilities.formatDate(d, TZ, 'M')) - 1];
}
function addMinutes_(time, m) {
  const p = time.split(':').map(Number);
  const t = Math.min(p[0] * 60 + p[1] + m, 23 * 60 + 59);
  return ('0' + Math.floor(t / 60)).slice(-2) + ':' + ('0' + (t % 60)).slice(-2);
}

/* =========================================================================
 * Google Agenda
 * ========================================================================= */

function rumoCalendar_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('CALENDAR_ID');
  let cal = id ? CalendarApp.getCalendarById(id) : null;
  if (!cal) {
    const found = CalendarApp.getCalendarsByName('Rumo');
    cal = found.length ? found[0] : CalendarApp.createCalendar('Rumo', { color: CalendarApp.Color.BLUE, summary: 'Tarefas do app Rumo' });
    props.setProperty('CALENDAR_ID', cal.getId());
  }
  return cal;
}

function eventColor_(area) {
  const C = CalendarApp.EventColor;
  return ({ Pessoal: C.BLUE, Trabalho: C.MAUVE, Estudos: C.CYAN, Viagens: C.PALE_RED, 'Finanças': C.GREEN, 'Saúde': C.PALE_GREEN })[area] || C.BLUE;
}

function getEvent_(id) {
  if (!id) return null;
  try { return rumoCalendar_().getEventById(id); } catch (e) { return null; }
}

function deleteEvent_(id) {
  const ev = getEvent_(id);
  if (ev) try { ev.deleteEvent(); } catch (e) {}
}

function syncTaskToCalendar_(task, prefs) {
  if (!prefs.calFromRumo) return;
  const wants = !!task.date && (!!task.start || prefs.allDayEvents);
  let ev = getEvent_(task.calendarEventId);
  if (!wants) {
    if (ev) ev.deleteEvent();
    task.calendarEventId = '';
    task.calSnapshot = '';
    return;
  }
  const cal = rumoCalendar_();
  const title = (task.status === 'feito' && prefs.doneMarksEvent ? '✓ ' : '') + task.title;
  const desc = [task.notes || '', '', 'Área: ' + task.area + ' · Prioridade: ' + (PRIO[task.priority] || PRIO.media)[0], 'Abrir no Rumo: ' + APP_URL].join('\n').trim();
  if (task.start) {
    const start = at_(task.date, task.start);
    const end = at_(task.date, task.end && task.end > task.start ? task.end : addMinutes_(task.start, 60));
    if (ev && ev.isAllDayEvent()) { ev.deleteEvent(); ev = null; }
    if (!ev) ev = cal.createEvent(title, start, end, { description: desc });
    else { ev.setTitle(title); ev.setTime(start, end); ev.setDescription(desc); }
  } else {
    const day = at_(task.date, '12:00');
    if (ev && !ev.isAllDayEvent()) { ev.deleteEvent(); ev = null; }
    if (!ev) ev = cal.createAllDayEvent(title, day, { description: desc });
    else { ev.setTitle(title); ev.setAllDayDate(day); ev.setDescription(desc); }
  }
  ev.setColor(eventColor_(task.area));
  ev.setTag('rumoTaskId', task.id);
  task.calendarEventId = ev.getId();
  task.calSnapshot = snapshot_(ev);
}

function snapshot_(ev) {
  return ev.isAllDayEvent()
    ? ymd_(ev.getAllDayStartDate()) + '|' + ev.getTitle()
    : ymd_(ev.getStartTime()) + ' ' + hm_(ev.getStartTime()) + '-' + hm_(ev.getEndTime()) + '|' + ev.getTitle();
}

function syncConsultToCalendar_(c) {
  const wants = c.date && c.date >= today_();
  let ev = getEvent_(c.calendarEventId);
  if (!wants) return;
  const title = 'Consulta: ' + c.specialty + (c.notes ? ' — ' + c.notes : '');
  const desc = [c.place || '', c.professional || '', 'Abrir no Rumo: ' + APP_URL + '#/saude'].join('\n').trim();
  const cal = rumoCalendar_();
  if (ev) ev.deleteEvent();
  ev = c.time
    ? cal.createEvent(title, at_(c.date, c.time), at_(c.date, addMinutes_(c.time, 60)), { description: desc, location: c.place || '' })
    : cal.createAllDayEvent(title, at_(c.date, '12:00'), { description: desc, location: c.place || '' });
  ev.setColor(eventColor_('Saúde'));
  ev.setTag('rumoConsultId', c.id);
  c.calendarEventId = ev.getId();
}

function returnTaskFor_(c) {
  const months = Number(c.returnMonths) || 0;
  if (!months || !c.date) return null;
  const due = addMonths_(c.date, months);
  const now = new Date().toISOString();
  return {
    id: 'ret_' + c.id, title: 'Marcar retorno — ' + c.specialty, area: 'Saúde', priority: 'media', status: 'afazer',
    date: addDays_(due, -30), start: '', end: '', notes: 'Retorno previsto para ' + fmtDate_(due) + '. Consulta de ' + fmtDate_(c.date) + '.',
    source: 'retorno', subtasks: [], createdAt: now, updatedAt: now,
  };
}

function events_(from, to) {
  const start = at_(from, '00:00');
  const end = at_(addDays_(to, 1), '00:00');
  const cals = [CalendarApp.getDefaultCalendar(), rumoCalendar_()];
  const out = [];
  cals.forEach(function (cal, idx) {
    cal.getEvents(start, end).forEach(function (ev) {
      const allDay = ev.isAllDayEvent();
      const s = allDay ? ev.getAllDayStartDate() : ev.getStartTime();
      out.push({
        id: ev.getId() + '_' + ymd_(s),
        title: ev.getTitle(),
        date: ymd_(s),
        start: allDay ? '' : hm_(ev.getStartTime()),
        end: allDay ? '' : hm_(ev.getEndTime()),
        allDay: allDay,
        calendar: idx === 0 ? 'Principal' : 'Rumo',
        taskId: ev.getTag('rumoTaskId') || '',
      });
    });
  });
  return out;
}

// Agenda → Rumo: mudanças feitas direto no Google Agenda
function pullCalendar_(prefs) {
  if (!prefs.calToRumo) return;
  const tasks = readAll_('tasks');
  const byId = {};
  tasks.forEach(function (t) { byId[t.id] = t; });

  tasks.forEach(function (t) {
    if (!t.calendarEventId) return;
    const ev = getEvent_(t.calendarEventId);
    if (!ev) {
      t.calendarEventId = '';
      t.calSnapshot = '';
      upsert_('tasks', t);
      return;
    }
    const snap = snapshot_(ev);
    if (snap === t.calSnapshot) return;
    const title = ev.getTitle().replace(/^✓\s*/, '');
    if (ev.isAllDayEvent()) {
      t.date = ymd_(ev.getAllDayStartDate());
      t.start = '';
      t.end = '';
    } else {
      t.date = ymd_(ev.getStartTime());
      t.start = hm_(ev.getStartTime());
      t.end = hm_(ev.getEndTime());
    }
    t.title = title;
    t.calSnapshot = snap;
    t.updatedAt = new Date().toISOString();
    upsert_('tasks', t);
  });

  // eventos novos criados na agenda "Rumo" viram cards em "A fazer"
  const cal = rumoCalendar_();
  const from = new Date();
  from.setDate(from.getDate() - 1);
  const to = new Date();
  to.setDate(to.getDate() + 90);
  cal.getEvents(from, to).forEach(function (ev) {
    if (ev.getTag('rumoTaskId') || ev.getTag('rumoConsultId')) return;
    const allDay = ev.isAllDayEvent();
    const now = new Date().toISOString();
    const t = {
      id: 'ag_' + Utilities.getUuid().slice(0, 12), title: ev.getTitle(), area: 'Pessoal', priority: 'media', status: 'afazer',
      date: ymd_(allDay ? ev.getAllDayStartDate() : ev.getStartTime()), start: allDay ? '' : hm_(ev.getStartTime()), end: allDay ? '' : hm_(ev.getEndTime()),
      notes: ev.getDescription() || '', source: 'agenda', subtasks: [], createdAt: now, updatedAt: now,
      calendarEventId: ev.getId(),
    };
    ev.setTag('rumoTaskId', t.id);
    t.calSnapshot = snapshot_(ev);
    upsert_('tasks', t);
  });
}

/* =========================================================================
 * Rotinas mensais
 * ========================================================================= */

function seedRoutines_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('ROUTINES_SEEDED')) return;
  if (!readAll_('routines').length) {
    const now = new Date().toISOString();
    DEFAULT_ROUTINES.forEach(function (r) { upsert_('routines', Object.assign({}, r, { createdAt: now, updatedAt: now })); });
  }
  props.setProperty('ROUTINES_SEEDED', '1');
}

function monthOffset_(today, n) {
  const p = today.split('-').map(Number);
  const d = new Date(p[0], p[1] - 1 + n, 1);
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
}

function routineDate_(ym, day) {
  const p = ym.split('-').map(Number);
  const last = new Date(p[0], p[1], 0).getDate();
  return ym + '-' + ('0' + Math.min(Number(day) || 1, last)).slice(-2);
}

// Mês atual: sempre (a não ser que a data já tenha passado antes de a rotina existir).
// Próximo mês: quando faltar 10 dias ou menos.
function generateRoutineTasks_(prefs) {
  const t = today_();
  const tasks = readAll_('tasks');
  const have = {};
  tasks.forEach(function (x) { have[x.id] = true; });
  const created = [];
  readAll_('routines').forEach(function (r) {
    if (!r.active) return;
    [0, 1].forEach(function (off) {
      const ym = monthOffset_(t, off);
      const date = routineDate_(ym, r.day);
      const id = 'rt_' + r.id + '_' + ym;
      if (have[id] || (r.skipped || []).indexOf(ym) >= 0) return;
      if (off === 0 && date < t && String(r.createdAt || '').slice(0, 10) > date) return;
      if (off === 1 && (at_(date, '12:00') - at_(t, '12:00')) / 86400000 > 10) return;
      const now = new Date().toISOString();
      const task = { id: id, title: r.title, area: r.area, priority: r.priority, status: 'afazer', date: date, start: r.start || '', end: r.end || '',
        notes: r.notes || '', source: 'rotina', routineId: r.id, subtasks: [], createdAt: now, updatedAt: now };
      syncTaskToCalendar_(task, prefs);
      upsert_('tasks', task);
      created.push(task);
    });
  });
  return created;
}

/* =========================================================================
 * Gmail → Entrada
 * ========================================================================= */

function guessArea_(text) {
  const s = text.toLowerCase();
  if (/boleto|fatura|pagamento|cobran|aluguel|pix|vencimento/.test(s)) return 'Finanças';
  if (/voo|hotel|reserva|passagem|check-in|airbnb|booking/.test(s)) return 'Viagens';
  if (/consulta|exame|cl[ií]nica|m[eé]dic|laborat/.test(s)) return 'Saúde';
  if (/curso|aula|trailhead|certifica|prova/.test(s)) return 'Estudos';
  return 'Pessoal';
}

function importGmail_() {
  const label = GmailApp.getUserLabelByName('Rumo');
  if (!label) return;
  const done = GmailApp.getUserLabelByName('Rumo/Importado') || GmailApp.createLabel('Rumo/Importado');
  const threads = label.getThreads(0, 20);
  threads.forEach(function (th) {
    const subject = th.getFirstMessageSubject() || '(sem assunto)';
    const msg = th.getMessages()[0];
    const now = new Date().toISOString();
    const t = {
      id: 'gm_' + th.getId(), title: subject, area: guessArea_(subject + ' ' + msg.getPlainBody().slice(0, 500)), priority: 'media', status: 'entrada',
      date: '', start: '', end: '', source: 'gmail', subtasks: [], createdAt: now, updatedAt: now,
      notes: 'De: ' + msg.getFrom() + '\nAbrir no Gmail: https://mail.google.com/mail/u/0/#all/' + th.getId(),
    };
    upsert_('tasks', t);
    th.removeLabel(label);
    th.addLabel(done);
  });
}

/* =========================================================================
 * Lembretes, resumos e notificações
 * ========================================================================= */

function tick() {
  const prefs = prefs_();
  try { pullCalendar_(prefs); } catch (e) { Logger.log('Agenda: ' + e); }
  try { importGmail_(); } catch (e) { Logger.log('Gmail: ' + e); }
  try { generateRoutineTasks_(prefs); } catch (e) { Logger.log('Rotinas: ' + e); }
  try { reminders_(prefs); } catch (e) { Logger.log('Lembretes: ' + e); }
}

function reminders_(prefs) {
  if (!prefs.emailOnDue && !prefs.pushOnDue) return;
  const now = new Date();
  const leads = prefs.leads || {};
  const sent = sentKeys_();
  const items = [];
  readAll_('tasks').forEach(function (t) {
    if (t.status !== 'feito' && t.date) items.push({ kind: 'task', id: t.id, title: t.title, area: t.area, priority: t.priority, date: t.date, start: t.start, raw: t });
  });
  readAll_('bills').forEach(function (b) {
    if (!b.paid && b.due) items.push({ kind: 'bill', id: b.id, title: b.name, area: 'Finanças', priority: 'alta', date: b.due, start: '', value: b.value, raw: b });
  });

  items.forEach(function (it) {
    const due = at_(it.date, it.start || '09:00');
    const plan = [];
    if (leads.week) plan.push(['week', new Date(at_(addDays_(it.date, -7), '09:00')), 'Vence em 1 semana']);
    if (leads.day) plan.push(['day', it.start ? new Date(due.getTime() - 86400000) : at_(addDays_(it.date, -1), '09:00'), 'Vence amanhã']);
    if (leads.hour && it.start) plan.push(['hour', new Date(due.getTime() - 3600000), 'Começa em 1 hora']);
    if (leads.morning) plan.push(['morning', at_(it.date, '08:00'), 'É hoje']);
    plan.forEach(function (p) {
      const key = it.kind + ':' + it.id + ':' + it.date + ':' + p[0];
      // só avisa dentro de uma janela de 6 h, para não mandar avisos antigos de uma vez
      if (sent[key] || now < p[1] || now - p[1] > 6 * 3600000) return;
      if (prefs.emailOnDue) sendDueEmail_(it, p[2]);
      if (prefs.pushOnDue) notify_(p[2] + ': ' + it.title, (it.start ? fmtDate_(it.date) + ' · ' + it.start : fmtDate_(it.date)) + ' · ' + it.area, APP_URL, key);
      markSent_(key);
    });
  });
}

function sentKeys_() {
  const sh = sheet_('enviados', ['key', 'at']);
  const last = sh.getLastRow();
  const out = {};
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) { out[r[0]] = true; });
  return out;
}
function markSent_(key) {
  sheet_('enviados', ['key', 'at']).appendRow([key, new Date().toISOString()]);
}

function dailyDigest() {
  const prefs = prefs_();
  const t = today_();
  const tasks = readAll_('tasks').filter(function (x) { return x.status !== 'feito'; });
  const todays = tasks.filter(function (x) { return x.date === t; }).sort(function (a, b) { return (a.start || '99').localeCompare(b.start || '99'); });
  const late = tasks.filter(function (x) { return x.date && x.date < t; });
  const evs = CalendarApp.getDefaultCalendar().getEventsForDay(at_(t, '12:00'));
  const bills = readAll_('bills').filter(function (b) { return !b.paid && b.due && b.due <= addDays_(t, 3); });

  // aviso de fechamento do mês: no penúltimo dia útil, se faltar extrato
  const banksMsg = monthCloseMessage_(t);

  if (prefs.pushOnDue && (todays.length || late.length)) {
    notify_('Seu dia no Rumo', todays.length + ' tarefa(s) para hoje' + (late.length ? ' · ' + late.length + ' atrasada(s)' : ''), APP_URL + '#/hoje', 'diario-' + t);
  }
  if (banksMsg && prefs.pushOnDue) notify_('Fechamento do mês', banksMsg, APP_URL + '#/financas', 'banks-' + t);
  if (!prefs.emailDaily) return;

  const list = [];
  evs.forEach(function (ev) { list.push({ dot: '#8EA3AE', text: ev.getTitle(), meta: ev.isAllDayEvent() ? 'Dia todo' : hm_(ev.getStartTime()) }); });
  todays.forEach(function (x) { list.push({ dot: (PRIO[x.priority] || PRIO.media)[1], text: x.title, meta: x.start || 'Hoje' }); });
  const lateList = late.map(function (x) { return { dot: '#E8857A', text: x.title, meta: 'desde ' + fmtDate_(x.date) }; });
  const billList = bills.map(function (b) { return { dot: '#9CCB8A', text: b.name + ' · ' + money_(b.value), meta: fmtDate_(b.due) }; });

  sendMail_('Seu dia — ' + fmtDate_(t), emailShell_({
    accent: '#8FB3C6', badge: ['Resumo do dia', '#8FB3C6'], eyebrow: fmtDate_(t), title: 'Bom dia, Guilherme',
    subtitle: todays.length + ' tarefa(s) para hoje · ' + evs.length + ' evento(s) na agenda' + (late.length ? ' · ' + late.length + ' atrasada(s)' : ''),
    sections: [
      list.length ? { title: 'Hoje', items: list } : null,
      lateList.length ? { title: 'Atrasadas', items: lateList } : null,
      billList.length ? { title: 'Contas nos próximos dias', items: billList } : null,
    ].filter(Boolean),
    callout: banksMsg ? [banksMsg, '#E0B565'] : null,
    buttons: [['Abrir o Rumo', APP_URL + '#/hoje', true]],
    footer: 'Resumo diário às 7:30, como você configurou.',
  }));
}

function weeklyDigest() {
  const prefs = prefs_();
  if (!prefs.emailWeekly) return;
  const t = today_();
  const tasks = readAll_('tasks');
  const open = tasks.filter(function (x) { return x.status !== 'feito'; });
  const next = open.filter(function (x) { return x.date && x.date > t && x.date <= addDays_(t, 7); }).sort(function (a, b) { return a.date.localeCompare(b.date); });
  const pending = open.filter(function (x) { return !x.date || x.date <= t; });
  const doneWeek = tasks.filter(function (x) { return x.status === 'feito' && x.updatedAt && x.updatedAt.slice(0, 10) >= addDays_(t, -7); });
  sendMail_('Sua semana no Rumo', emailShell_({
    accent: '#B9A3E8', badge: ['Resumo da semana', '#B9A3E8'], eyebrow: 'Semana de ' + fmtDate_(addDays_(t, 1)), title: doneWeek.length + ' concluídas na semana',
    subtitle: pending.length + ' pendente(s) · ' + next.length + ' com prazo nos próximos 7 dias',
    sections: [
      next.length ? { title: 'Próximos 7 dias', items: next.map(function (x) { return { dot: AREA_COLORS[x.area] || '#8EA3AE', text: x.title, meta: fmtDate_(x.date) }; }) } : null,
      pending.length ? { title: 'Ficou pendente', items: pending.slice(0, 10).map(function (x) { return { dot: (PRIO[x.priority] || PRIO.media)[1], text: x.title, meta: x.date ? fmtDate_(x.date) : 'sem data' }; }) } : null,
    ].filter(Boolean),
    buttons: [['Planejar a semana', APP_URL + '#/planejamento', true]],
    footer: 'Resumo semanal aos domingos, como você configurou.',
  }));
}

function monthCloseMessage_(t) {
  const p = t.split('-').map(Number);
  const last = new Date(p[0], p[1], 0).getDate();
  const business = [];
  for (let d = last; d > 0 && business.length < 2; d--) {
    const wd = new Date(p[0], p[1] - 1, d).getDay();
    if (wd !== 0 && wd !== 6) business.push(d);
  }
  if (p[2] !== business[1]) return '';
  const ym = t.slice(0, 7);
  const doc = readAll_('banks').filter(function (b) { return b.id === ym; })[0] || { done: {} };
  const missing = ['Itaú', 'Nubank', 'Mercado Pago', 'PicPay', 'Banco Inter'].filter(function (b) { return !doc.done[b]; });
  return missing.length ? 'Hoje é dia de fechar o mês. Faltam os extratos de: ' + missing.join(', ') + '.' : '';
}

/* ---------- push (entregue pelo GitHub Actions) ---------- */

function notify_(title, body, url, tag) {
  sheet_('notificacoes', ['id', 'createdAt', 'title', 'body', 'url', 'tag', 'sentAt'])
    .appendRow([Utilities.getUuid(), new Date().toISOString(), title, body, url || APP_URL, tag || '', '']);
}

function subscribePush_(sub, device) {
  if (!sub || !sub.endpoint) throw new Error('Inscrição inválida');
  const sh = sheet_('push', ['endpoint', 'device', 'createdAt', 'json']);
  const last = sh.getLastRow();
  if (last >= 2) {
    const eps = sh.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < eps.length; i++) if (eps[i][0] === sub.endpoint) {
      sh.getRange(i + 2, 4).setValue(JSON.stringify(sub));
      return true;
    }
  }
  sh.appendRow([sub.endpoint, device || '', new Date().toISOString(), JSON.stringify(sub)]);
  return true;
}

function pushQueue_() {
  const subsSh = sheet_('push', ['endpoint', 'device', 'createdAt', 'json']);
  const subs = subsSh.getLastRow() < 2 ? [] : subsSh.getRange(2, 4, subsSh.getLastRow() - 1, 1).getValues().map(function (r) { try { return JSON.parse(r[0]); } catch (e) { return null; } }).filter(Boolean);
  const sh = sheet_('notificacoes', ['id', 'createdAt', 'title', 'body', 'url', 'tag', 'sentAt']);
  const last = sh.getLastRow();
  const out = [];
  if (last >= 2) {
    const rows = sh.getRange(2, 1, last - 1, 7).getValues();
    const stamp = new Date().toISOString();
    const cutoff = new Date(Date.now() - 7 * 86400000).toISOString();
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (!r[6]) {
        out.push({ title: r[2], body: r[3], url: r[4], tag: r[5] });
        sh.getRange(i + 2, 7).setValue(stamp);
      } else if (String(r[1]) < cutoff) {
        sh.deleteRow(i + 2);
      }
    }
  }
  return { subscriptions: subs, notifications: out.reverse() };
}

function pushResult_(expired) {
  const sh = sheet_('push', ['endpoint', 'device', 'createdAt', 'json']);
  const last = sh.getLastRow();
  if (last < 2 || !expired.length) return true;
  const eps = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = eps.length - 1; i >= 0; i--) if (expired.indexOf(eps[i][0]) >= 0) sh.deleteRow(i + 2);
  return true;
}

/* =========================================================================
 * E-mails com design
 * ========================================================================= */

function money_(v) {
  return 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
function esc_(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function rgba_(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

function sendMail_(subject, html) {
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: subject, htmlBody: html, name: 'Rumo' });
}

function chip_(text, color, tinted) {
  return '<span style="display:inline-block;margin:0 6px 6px 0;padding:5px 11px;border-radius:99px;font-size:12px;font-weight:600;background:' +
    (tinted ? rgba_(color, 0.16) : '#1A2C34') + ';color:' + (tinted ? color : '#C3CDE6') + ';">' + esc_(text) + '</span>';
}

function emailShell_(o) {
  const F = "font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;";
  const H = "font-family:Outfit,Inter,Segoe UI,Helvetica,Arial,sans-serif;";
  let h = '<!doctype html><html><body style="margin:0;padding:0;background:#E8EDEF;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#E8EDEF;padding:24px 12px;"><tr><td align="center">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#0F1C22;border-radius:20px;overflow:hidden;' + F + 'color:#E7EEF1;">' +
    '<tr><td style="height:4px;background:' + o.accent + ';font-size:0;line-height:0;">&nbsp;</td></tr>' +
    '<tr><td style="background:#0C171C;padding:22px 32px;border-bottom:1px solid #1C2E36;">' +
    '<table role="presentation" width="100%"><tr><td style="' + H + 'font-size:20px;font-weight:300;color:#FFFFFF;">' +
    '<span style="display:inline-block;width:28px;height:28px;border-radius:9px;border:1px solid #8FB3C6;color:#8FB3C6;text-align:center;line-height:26px;font-size:15px;margin-right:8px;vertical-align:middle;">✓</span>' +
    '<span style="vertical-align:middle;">Rumo</span></td>' +
    '<td align="right">' + (o.badge ? chip_(o.badge[0], o.badge[1], true) : '') + '</td></tr></table></td></tr>' +
    '<tr><td style="padding:30px 32px 8px;">';
  if (o.dateBox) {
    h += '<table role="presentation"><tr><td style="width:92px;height:92px;border-radius:20px;background:#13232A;border:1px solid #22363F;text-align:center;vertical-align:middle;">' +
      '<div style="font-size:12px;font-weight:600;color:' + o.accent + ';text-transform:uppercase;letter-spacing:.06em;">' + esc_(o.dateBox[0]) + '</div>' +
      '<div style="' + H + 'font-size:34px;font-weight:200;line-height:1.1;color:#fff;">' + esc_(o.dateBox[1]) + '</div>' +
      '<div style="font-size:12px;color:#8EA3AE;">' + esc_(o.dateBox[2]) + '</div></td><td style="padding-left:18px;vertical-align:middle;">';
  }
  h += '<div style="font-size:13px;font-weight:600;color:' + o.accent + ';margin-bottom:6px;">' + esc_(o.eyebrow || '') + '</div>' +
    '<div style="' + H + 'font-size:28px;font-weight:300;line-height:1.25;color:#FFFFFF;letter-spacing:-.02em;">' + esc_(o.title) + '</div>' +
    (o.subtitle ? '<div style="font-size:14px;color:#BCCAD2;margin-top:6px;">' + esc_(o.subtitle) + '</div>' : '');
  if (o.dateBox) h += '</td></tr></table>';
  h += '</td></tr>';
  if (o.chips && o.chips.length) h += '<tr><td style="padding:14px 32px 0;">' + o.chips.join('') + '</td></tr>';
  if (o.rows && o.rows.length) {
    h += '<tr><td style="padding:14px 32px 0;"><table role="presentation" width="100%" style="background:#13232A;border:1px solid #22363F;border-radius:14px;" cellpadding="0" cellspacing="0">';
    o.rows.forEach(function (r, i) {
      h += '<tr><td style="padding:13px 20px;font-size:14px;color:#8EA3AE;' + (i < o.rows.length - 1 ? 'border-bottom:1px solid #1C2E36;' : '') + '">' + esc_(r[0]) +
        '</td><td align="right" style="padding:13px 20px;font-size:14px;font-weight:600;color:#fff;' + (i < o.rows.length - 1 ? 'border-bottom:1px solid #1C2E36;' : '') + '">' + esc_(r[1]) + '</td></tr>';
    });
    h += '</table></td></tr>';
  }
  if (o.callout) {
    h += '<tr><td style="padding:14px 32px 0;"><div style="background:' + rgba_(o.callout[1], 0.12) + ';border:1px solid ' + rgba_(o.callout[1], 0.4) + ';border-radius:12px;padding:12px 16px;font-size:14px;color:#E7EEF1;">' + esc_(o.callout[0]) + '</div></td></tr>';
  }
  if (o.buttons && o.buttons.length) {
    h += '<tr><td style="padding:20px 32px 0;"><table role="presentation" width="100%"><tr>';
    o.buttons.forEach(function (b, i) {
      h += '<td style="' + (i ? 'padding-left:10px;' : '') + '"><a href="' + b[1] + '" style="display:block;text-align:center;padding:14px 10px;border-radius:12px;font-size:15px;font-weight:600;text-decoration:none;' +
        (b[2] ? 'background:#4E7589;color:#FFFFFF;' : 'border:1px solid #4E7589;color:#BCCAD2;') + '">' + esc_(b[0]) + '</a></td>';
    });
    h += '</tr></table></td></tr>';
  }
  (o.sections || []).forEach(function (s) {
    h += '<tr><td style="padding:20px 32px 0;"><table role="presentation" width="100%" style="background:#13232A;border:1px solid #22363F;border-radius:14px;" cellpadding="0" cellspacing="0">' +
      '<tr><td colspan="3" style="padding:16px 20px 6px;' + H + 'font-size:16px;font-weight:400;color:#fff;">' + esc_(s.title) + '</td></tr>';
    s.items.forEach(function (it, i) {
      const bb = i < s.items.length - 1 ? 'border-bottom:1px solid #1C2E36;' : '';
      h += '<tr><td style="padding:10px 0 10px 20px;width:14px;' + bb + '"><span style="display:inline-block;width:8px;height:8px;border-radius:99px;background:' + it.dot + ';"></span></td>' +
        '<td style="padding:10px 8px;font-size:14px;color:#E7EEF1;' + bb + '">' + esc_(it.text) + '</td>' +
        '<td align="right" style="padding:10px 20px 10px 0;font-size:13px;color:#8EA3AE;white-space:nowrap;' + bb + '">' + esc_(it.meta) + '</td></tr>';
    });
    h += '<tr><td colspan="3" style="height:8px;"></td></tr></table></td></tr>';
  });
  h += '<tr><td style="padding:24px 32px 26px;"><div style="border-top:1px solid #1C2E36;padding-top:16px;font-size:12px;line-height:1.6;color:#8EA3AE;">' + esc_(o.footer || '') +
    ' <a href="' + APP_URL + '#/integracoes" style="color:#8FB3C6;">Ajustar avisos</a></div></td></tr>' +
    '</table></td></tr></table></body></html>';
  return h;
}

function sendCreatedEmail_(task, eyebrow) {
  const area = task.area || 'Pessoal';
  const color = AREA_COLORS[area] || '#8FB3C6';
  const pr = PRIO[task.priority] || PRIO.media;
  const prefs = prefs_();
  prefs.leads = prefs.leads || {};
  const leadsTxt = [];
  if (prefs.leads.week) leadsTxt.push('1 semana antes');
  if (prefs.leads.day) leadsTxt.push('1 dia antes');
  if (prefs.leads.hour) leadsTxt.push('1 hora antes');
  if (prefs.leads.morning) leadsTxt.push('no dia, às 8:00');
  const rows = [['Quando', task.date ? fmtDate_(task.date) + (task.start ? ' · ' + task.start + (task.end ? '–' + task.end : '') : '') : 'Sem data']];
  if (task.date && prefs.emailOnDue && leadsTxt.length) rows.push(['Lembretes', leadsTxt.join(', ')]);
  rows.push(['Coluna', ({ entrada: 'Entrada', afazer: 'A fazer', fazendo: 'Fazendo', feito: 'Feito' })[task.status] || 'A fazer']);
  const buttons = [['Abrir no Rumo', APP_URL + '#/planejamento', true]];
  if (task.calendarEventId) buttons.push(['Ver no Google Agenda', 'https://calendar.google.com/calendar/r/day/' + task.date.replace(/-/g, '/'), false]);
  sendMail_('Nova tarefa — ' + task.title, emailShell_({
    accent: color, eyebrow: eyebrow || 'Nova tarefa adicionada', title: task.title,
    chips: [chip_(area, color, true), chip_('Prioridade ' + pr[0].toLowerCase(), pr[1], true)],
    rows: rows,
    callout: task.calendarEventId ? ['✓ Adicionada ao seu Google Agenda, na agenda Rumo', '#9CCB8A'] : null,
    buttons: buttons,
    footer: 'Você recebe este e-mail porque ativou o aviso “Quando eu criar uma tarefa”.',
  }));
}

function sendDueEmail_(it, label) {
  const d = at_(it.date, '12:00');
  const color = '#E0B565';
  const pr = PRIO[it.priority] || PRIO.media;
  const t = today_();
  const soon = readAll_('tasks')
    .filter(function (x) { return x.status !== 'feito' && x.date && x.date >= t && x.date <= addDays_(t, 5) && x.id !== it.id; })
    .sort(function (a, b) { return a.date.localeCompare(b.date); })
    .slice(0, 4)
    .map(function (x) { return { dot: (PRIO[x.priority] || PRIO.media)[1], text: x.title, meta: fmtDate_(x.date) }; });
  sendMail_(label + ' — ' + it.title, emailShell_({
    accent: color, badge: ['Prazo chegando', color],
    dateBox: [WD_[Number(Utilities.formatDate(d, TZ, 'u')) % 7], Utilities.formatDate(d, TZ, 'd'), MO_[Number(Utilities.formatDate(d, TZ, 'M')) - 1]],
    eyebrow: label, title: it.title,
    subtitle: it.kind === 'bill' ? 'Conta · ' + money_(it.value) : (it.start ? 'Às ' + it.start : ''),
    chips: [chip_(it.area, AREA_COLORS[it.area] || '#8FB3C6', true), chip_('Prioridade ' + pr[0].toLowerCase(), pr[1], true)],
    buttons: [[it.kind === 'bill' ? 'Ver contas' : 'Abrir no Rumo', APP_URL + (it.kind === 'bill' ? '#/financas' : '#/planejamento'), true]],
    sections: soon.length ? [{ title: 'Também nos próximos dias', items: soon }] : [],
    footer: 'Aviso de prazo enviado como você configurou.',
  }));
}

/* ========================================================================= */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
