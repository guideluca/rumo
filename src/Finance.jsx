import { useState } from 'react';
import { todayISO, toISO, fromISO, fmtShort, relDue, money, BANKS, fmtMonthName } from './lib.js';
import { useStore, upsert, remove } from './store.js';
import { Icon, Check, Empty } from './ui.jsx';
import { readiness } from './Trips.jsx';

const GREEN = '#8FD67F';

// Dia 15 e penúltimo dia útil do mês (sem contar feriados)
function paydays(year, month) {
  const last = new Date(year, month + 1, 0);
  const business = [];
  for (let d = last.getDate(); d > 0 && business.length < 2; d--) {
    const wd = new Date(year, month, d).getDay();
    if (wd !== 0 && wd !== 6) business.push(d);
  }
  return [toISO(new Date(year, month, 15)), toISO(new Date(year, month, business[1]))];
}
export function nextPaydays(t = todayISO()) {
  const d = fromISO(t);
  const all = [...paydays(d.getFullYear(), d.getMonth()), ...paydays(d.getFullYear(), d.getMonth() + 1)];
  return all.filter((x) => x >= t).slice(0, 2);
}

export default function Finance() {
  const s = useStore();
  const t = todayISO();
  const ym = t.slice(0, 7);
  const [nb, setNb] = useState({ name: '', due: '', value: '' });
  const bills = [...s.bills].sort((a, b) => Number(a.paid) - Number(b.paid) || (a.due || '9').localeCompare(b.due || '9'));
  const open = bills.filter((b) => !b.paid);
  const monthDoc = s.banks.find((b) => b.id === ym) || { id: ym, month: ym, done: {} };
  const imported = BANKS.filter((b) => monthDoc.done[b]).length;
  const [p1, p2] = nextPaydays(t);
  const addBill = () => {
    if (!nb.name.trim()) return;
    upsert('bills', { name: nb.name.trim(), due: nb.due, value: Number(String(nb.value).replace(',', '.')) || 0, paid: false, source: 'manual' });
    setNb({ name: '', due: '', value: '' });
  };

  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow" style={{ color: GREEN, background: 'rgba(143,214,127,0.12)' }}><span className="dot" style={{ background: GREEN }} />Finanças</span>
          <h1>Contas, extratos e recebimentos</h1>
        </div>
        <a className="btn primary" href={s.prefs.financeAppUrl} target="_blank" rel="noreferrer"><Icon d="external" size={16} />Abrir app de finanças</a>
      </header>

      <div className="stats">
        <div className="stat"><div><span className="stat-label">Próximo salário</span><strong className="stat-big">{p1 ? fmtShort(p1) : '—'}</strong><span className="stat-note">Depois: {p2 ? fmtShort(p2) : '—'}</span></div></div>
        <div className="stat"><div><span className="stat-label">Contas em aberto</span><strong className="stat-big">{open.length} a pagar</strong><span className="stat-note" style={{ color: '#F5B544' }}>{open[0] ? `${open[0].name}: ${relDue(open[0].due).text.toLowerCase()}` : 'Tudo pago'}</span></div></div>
        <div className="stat"><div><span className="stat-label">Extratos de {fmtMonthName(ym).split(' ')[0]}</span><strong className="stat-big">{imported} de {BANKS.length} importados</strong><span className="stat-note">Lembrete no fechamento do mês</span></div></div>
      </div>

      <div className="two wide-left">
        <div className="stack">
          <section className="panel">
            <div className="row-between"><h2>Contas a pagar</h2><span className="small muted">Você recebe aviso antes do vencimento</span></div>
            {!bills.length && <Empty>Nenhuma conta cadastrada.</Empty>}
            {bills.map((b) => {
              const d = relDue(b.due);
              return (
                <div key={b.id} className={'row-card' + (b.paid ? ' faded' : '')}>
                  <div className="grow"><strong>{b.name}</strong><span className="small muted">Vence {b.due ? fmtShort(b.due) : 'sem data'}</span></div>
                  <strong className="num">{money(b.value)}</strong>
                  <span className="status-pill" style={{ background: b.paid ? 'rgba(143,214,127,0.16)' : d.late ? 'rgba(255,122,107,0.16)' : 'rgba(245,181,68,0.16)' }}>
                    <span className="dot" style={{ background: b.paid ? GREEN : d.late ? '#FF7A6B' : '#F5B544' }} />
                    {b.paid ? 'Pago' : d.late ? 'Vencida' : d.text}
                  </span>
                  <button className="btn ghost sm" onClick={() => upsert('bills', { ...b, paid: !b.paid })}>{b.paid ? 'Desfazer' : 'Marcar pago'}</button>
                  <button className="icon-btn sm" aria-label="Apagar conta" onClick={() => remove('bills', b.id)}><Icon d="trash" size={15} /></button>
                </div>
              );
            })}
            <div className="bill-add">
              <input placeholder="Nova conta" value={nb.name} onChange={(e) => setNb({ ...nb, name: e.target.value })} aria-label="Nome da conta" />
              <input type="date" value={nb.due} onChange={(e) => setNb({ ...nb, due: e.target.value })} aria-label="Vencimento" />
              <input inputMode="decimal" placeholder="R$" value={nb.value} onChange={(e) => setNb({ ...nb, value: e.target.value })} aria-label="Valor" />
              <button className="btn ghost sm" onClick={addBill}>Adicionar</button>
            </div>
          </section>

          <section className="panel">
            <h2>Metas ligadas a viagens</h2>
            {!s.trips.length && <Empty>Crie uma viagem para acompanhar o orçamento aqui.</Empty>}
            {s.trips.map((tr) => {
              const plan = tr.budget.reduce((a, b) => a + Number(b.plan || 0), 0);
              const spent = tr.budget.reduce((a, b) => a + Number(b.spent || 0), 0);
              const pct = plan ? Math.min(100, Math.round((spent / plan) * 100)) : 0;
              return (
                <div key={tr.id} className="budget">
                  <div className="row-between small"><span>{tr.name} · {readiness(tr)}% pronto</span><span className="muted num">{money(spent)} de {money(plan)}</span></div>
                  <span className="bar"><span style={{ width: pct + '%', background: '#F59AC6' }} /></span>
                </div>
              );
            })}
          </section>
        </div>

        <section className="panel">
          <h2>Fechamento do mês</h2>
          <span className="small muted">Importe o extrato de cada conta no seu app de finanças antes do salário do fim do mês ({p2 && p2.slice(0, 7) === ym ? fmtShort(p2) : 'fim do mês'}).</span>
          {BANKS.map((b) => (
            <div key={b} className="check-row">
              <Check on={!!monthDoc.done[b]} color={GREEN} label={b} onChange={(v) => upsert('banks', { ...monthDoc, done: { ...monthDoc.done, [b]: v } })} />
              <span>{b}</span>
              <span className="small" style={{ color: monthDoc.done[b] ? GREEN : '#F5B544' }}>{monthDoc.done[b] ? 'Importado' : 'Pendente'}</span>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
