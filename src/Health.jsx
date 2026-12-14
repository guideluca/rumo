import { useState } from 'react';
import { todayISO, addMonths, addDays, diffDays, fmtShort, fmtMonthYear } from './lib.js';
import { useStore, upsert, remove } from './store.js';
import { Icon, Check, Field, Empty } from './ui.jsx';

const MINT = '#6FE3C9';
const SPECIALTIES = ['Clínico geral', 'Dentista', 'Dermatologista', 'Oftalmologista', 'Cardiologista', 'Ortopedista', 'Psicólogo', 'Nutricionista', 'Outro'];
const RETURNS = [[1, '1 mês'], [3, '3 meses'], [6, '6 meses'], [12, '1 ano'], [0, 'Sem retorno']];

export function computeReturns(consults, t = todayISO()) {
  const bySpec = {};
  for (const c of consults) (bySpec[c.specialty] ||= []).push(c);
  const rows = [];
  for (const [spec, list] of Object.entries(bySpec)) {
    const past = list.filter((c) => c.date && c.date <= t).sort((a, b) => b.date.localeCompare(a.date));
    const future = list.filter((c) => c.date && c.date > t).sort((a, b) => a.date.localeCompare(b.date));
    const last = past[0];
    if (future[0]) {
      rows.push({ spec, last, status: 'booked', label: `Agendado · ${fmtShort(future[0].date)}`, color: MINT, sortKey: future[0].date });
      continue;
    }
    if (!last || !Number(last.returnMonths)) continue;
    const due = addMonths(last.date, Number(last.returnMonths));
    const n = diffDays(t, due);
    if (n < 0) rows.push({ spec, last, due, status: 'late', label: 'Passou do prazo', color: '#FF7A6B', sortKey: '0' + due });
    else if (n <= 45) rows.push({ spec, last, due, status: 'soon', label: `Marcar até ${fmtShort(due)}`, color: '#F5B544', sortKey: '1' + due });
    else rows.push({ spec, last, due, status: 'ok', label: `Em dia · ${fmtMonthYear(due)}`, color: MINT, sortKey: '2' + due });
  }
  return rows.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
}

export default function Health() {
  const s = useStore();
  const t = todayISO();
  const returns = computeReturns(s.consults, t);
  const upcoming = s.consults.filter((c) => c.date >= t).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const history = s.consults.filter((c) => c.date < t).sort((a, b) => b.date.localeCompare(a.date));
  const pending = returns.filter((r) => r.status === 'late' || r.status === 'soon');
  const blank = { specialty: 'Clínico geral', professional: '', date: t, time: '', place: '', returnMonths: 6, notes: '' };
  const [form, setForm] = useState(blank);
  const [exam, setExam] = useState('');
  const up = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!form.date) return;
    await upsert('consults', form);
    setForm(blank);
  };
  const due = form.returnMonths ? addMonths(form.date || t, Number(form.returnMonths)) : null;

  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow" style={{ color: MINT, background: 'rgba(111,227,201,0.12)' }}><span className="dot" style={{ background: MINT }} />Saúde</span>
          <h1>Consultas, exames e retornos</h1>
        </div>
      </header>

      <div className="stats">
        <div className="stat"><div><span className="stat-label">Próxima consulta</span><strong className="stat-big">{upcoming[0] ? upcoming[0].specialty : 'Nenhuma'}</strong><span className="stat-note" style={{ color: MINT }}>{upcoming[0] ? `${fmtShort(upcoming[0].date)}${upcoming[0].time ? ' · ' + upcoming[0].time : ''}` : 'Registre ao lado'}</span></div></div>
        <div className="stat"><div><span className="stat-label">Retornos a marcar</span><strong className="stat-big">{pending.length} pendente{pending.length === 1 ? '' : 's'}</strong><span className="stat-note" style={{ color: pending.some((r) => r.status === 'late') ? '#FF9A8E' : '#9AA8C7' }}>{pending.filter((r) => r.status === 'late').length} passou do prazo</span></div></div>
        <div className="stat"><div><span className="stat-label">Plano de saúde</span><strong className="stat-big">Care Plus</strong><span className="stat-note">Carteirinha no app da Care Plus</span></div></div>
      </div>

      <div className="two wide-left">
        <div className="stack">
          <section className="panel">
            <div className="row-between"><h2>Retornos</h2><span className="small muted">Calculados a partir da última consulta</span></div>
            {!returns.length && <Empty>Registre uma consulta com retorno e o Rumo te avisa quando marcar.</Empty>}
            {returns.map((r) => (
              <div key={r.spec} className="row-card">
                <div className="grow">
                  <strong>{r.spec}</strong>
                  <span className="small muted">{r.last ? `Última: ${fmtMonthYear(r.last.date)} · retorno em ${r.last.returnMonths} ${Number(r.last.returnMonths) === 1 ? 'mês' : 'meses'}` : 'Primeira consulta'}</span>
                </div>
                <span className="status-pill" style={{ background: `${r.color}29` }}><span className="dot" style={{ background: r.color }} />{r.label}</span>
                {r.status !== 'booked' && (
                  <button className="btn ghost sm" onClick={() => { setForm({ ...blank, specialty: r.spec, date: '' }); document.getElementById('consult-form')?.scrollIntoView({ behavior: 'smooth' }); }}>Agendar</button>
                )}
              </div>
            ))}
          </section>

          <section className="panel">
            <h2>Próximas consultas</h2>
            {!upcoming.length && <Empty>Nenhuma consulta marcada.</Empty>}
            {upcoming.map((c) => (
              <div key={c.id} className="row-card">
                <div className="grow"><strong>{c.specialty}{c.notes ? ` — ${c.notes}` : ''}</strong><span className="small muted">{fmtShort(c.date)}{c.time ? ` · ${c.time}` : ''}{c.place ? ` · ${c.place}` : ''}{c.professional ? ` · ${c.professional}` : ''}</span></div>
                <button className="icon-btn sm" aria-label="Apagar consulta" onClick={() => remove('consults', c.id)}><Icon d="trash" size={15} /></button>
              </div>
            ))}
          </section>

          <section className="panel">
            <h2>Exames</h2>
            {s.exams.map((e) => (
              <div key={e.id} className="check-row">
                <Check on={e.status === 'feito'} color={MINT} label={e.label} onChange={(v) => upsert('exams', { ...e, status: v ? 'feito' : 'pendente' })} />
                <span className={e.status === 'feito' ? 'done' : ''}>{e.label}</span>
                <button className="icon-btn sm" aria-label="Apagar exame" onClick={() => remove('exams', e.id)}><Icon d="x" size={14} /></button>
              </div>
            ))}
            <div className="sub add">
              <input placeholder="Ex.: Pedido de exame de sangue — agendar coleta" value={exam} onChange={(e) => setExam(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && exam.trim()) { upsert('exams', { label: exam.trim(), status: 'pendente', notes: '' }); setExam(''); } }} />
              <button className="btn ghost sm" onClick={() => { if (exam.trim()) { upsert('exams', { label: exam.trim(), status: 'pendente', notes: '' }); setExam(''); } }}>Adicionar</button>
            </div>
          </section>

          {history.length > 0 && (
            <section className="panel">
              <h2>Histórico</h2>
              {history.map((c) => (
                <div key={c.id} className="row-card slim">
                  <div className="grow"><strong>{c.specialty}</strong><span className="small muted">{fmtShort(c.date)}{Number(c.returnMonths) ? ` · retorno em ${c.returnMonths} ${Number(c.returnMonths) === 1 ? 'mês' : 'meses'}` : ''}</span></div>
                  <button className="icon-btn sm" aria-label="Apagar do histórico" onClick={() => remove('consults', c.id)}><Icon d="trash" size={15} /></button>
                </div>
              ))}
            </section>
          )}
        </div>

        <section className="panel accent" id="consult-form">
          <h2>Registrar consulta</h2>
          <Field label="Especialidade">
            <select value={form.specialty} onChange={(e) => up('specialty', e.target.value)}>
              {[...new Set([...SPECIALTIES, form.specialty])].map((x) => <option key={x}>{x}</option>)}
            </select>
          </Field>
          <div className="grid2">
            <Field label="Data"><input type="date" value={form.date} onChange={(e) => up('date', e.target.value)} /></Field>
            <Field label="Horário"><input type="time" value={form.time} onChange={(e) => up('time', e.target.value)} /></Field>
          </div>
          <Field label="Profissional e local"><input value={form.place} onChange={(e) => up('place', e.target.value)} placeholder="Nome do médico · clínica" /></Field>
          <Field label="Observação"><input value={form.notes} onChange={(e) => up('notes', e.target.value)} placeholder="Ex.: limpeza, levar exames" /></Field>
          <div className="field">
            <span>O médico pediu retorno em</span>
            <div className="seg wrap">
              {RETURNS.map(([v, l]) => (
                <button key={v} type="button" className={Number(form.returnMonths) === v ? 'on' : ''} onClick={() => up('returnMonths', v)}>{l}</button>
              ))}
            </div>
          </div>
          <div className="callout" style={{ borderColor: 'rgba(111,227,201,0.4)', background: 'rgba(111,227,201,0.1)' }}>
            {due
              ? `Retorno previsto para ${fmtShort(due)}. Você recebe um lembrete em ${fmtShort(addDays(due, -30))} para marcar, e a tarefa aparece no quadro.`
              : 'Sem retorno: a consulta fica só no histórico.'}
          </div>
          <p className="hint">Se a data for futura, a consulta entra no seu Google Agenda.</p>
          <button className="btn primary" onClick={save} disabled={!form.date}>Salvar consulta</button>
        </section>
      </div>
    </>
  );
}
