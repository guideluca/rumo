import { useState } from 'react';
import { todayISO, diffDays, fmtShort, money } from './lib.js';
import { useStore, upsert, remove } from './store.js';
import { Icon, Check, Modal, Field, Empty } from './ui.jsx';

const PINK = '#F59AC6';

export function readiness(trip) {
  const items = [...(trip.checklist || []).map((c) => c.done), ...(trip.legs || []).flatMap((l) => [l.transportOk, l.stayOk])];
  return items.length ? Math.round((items.filter(Boolean).length / items.length) * 100) : 0;
}

function NewTrip({ onClose, onCreated }) {
  const [f, setF] = useState({ name: '', start: '', end: '' });
  const save = async () => {
    if (!f.name.trim()) return;
    const it = await upsert('trips', {
      ...f, name: f.name.trim(), legs: [],
      checklist: ['Documentos em dia', 'Passagens', 'Hospedagem', 'Seguro viagem', 'Lista da mala'].map((t) => ({ t, done: false })),
      budget: ['Passagens', 'Hospedagem', 'Alimentação', 'Passeios'].map((label) => ({ label, plan: 0, spent: 0 })),
      notes: '',
    });
    onCreated(it.id);
    onClose();
  };
  return (
    <Modal title="Nova viagem" onClose={onClose} footer={<><span style={{ flex: 1 }} /><button className="btn ghost" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>Criar</button></>}>
      <Field label="Destino"><input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ex.: Réveillon em Maceió" /></Field>
      <div className="grid2">
        <Field label="Ida"><input type="date" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></Field>
        <Field label="Volta"><input type="date" value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

export default function Trips() {
  const s = useStore();
  const trips = [...s.trips].sort((a, b) => (a.start || '9').localeCompare(b.start || '9'));
  const [sel, setSel] = useState(null);
  const [creating, setCreating] = useState(false);
  const trip = trips.find((x) => x.id === sel) || trips[0];
  const t = todayISO();
  const save = (patch) => upsert('trips', { ...trip, ...patch });

  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow" style={{ color: PINK, background: 'rgba(245,154,198,0.12)' }}><span className="dot" style={{ background: PINK }} />Viagens</span>
          <h1>Tudo pronto antes de sair de casa</h1>
        </div>
        <button className="btn primary" onClick={() => setCreating(true)}><Icon d="plus" size={16} width={2.4} />Nova viagem</button>
      </header>

      {!trips.length ? (
        <Empty>Nenhuma viagem ainda. Crie a primeira e o Rumo monta a checklist e o orçamento.</Empty>
      ) : (
        <>
          <div className="trip-cards">
            {trips.map((x) => {
              const pct = readiness(x);
              const n = x.start ? diffDays(t, x.start) : null;
              return (
                <button key={x.id} className={'trip-card' + (trip && x.id === trip.id ? ' on' : '')} onClick={() => setSel(x.id)}>
                  <span className="row-between small"><span>{x.start ? `${fmtShort(x.start)}${x.end ? ' – ' + fmtShort(x.end) : ''}` : 'Data a definir'}</span><strong style={{ color: PINK }}>{n === null ? 'ideia' : n > 0 ? `faltam ${n} dias` : n === 0 ? 'é hoje!' : 'já foi'}</strong></span>
                  <strong className="trip-name">{x.name}</strong>
                  <span className="bar"><span style={{ width: pct + '%', background: PINK }} /></span>
                  <span className="small muted">{pct}% pronto</span>
                </button>
              );
            })}
          </div>

          {trip && (
            <div className="two wide-left">
              <section className="panel">
                <div className="row-between"><h2>Roteiro</h2><button className="btn ghost sm" onClick={() => save({ legs: [...trip.legs, { city: 'Nova cidade', dates: '', transport: 'Transporte', transportOk: false, stay: 'Hospedagem', stayOk: false }] })}><Icon d="plus" size={14} />Trecho</button></div>
                {!trip.legs.length && <Empty>Adicione as cidades da viagem.</Empty>}
                {trip.legs.map((l, i) => {
                  const setLeg = (p) => save({ legs: trip.legs.map((x, j) => (j === i ? { ...x, ...p } : x)) });
                  return (
                    <div key={trip.id + '-' + i + '-' + l.city} className="leg">
                      <div className="leg-line"><span className="leg-dot" /><span className="leg-rail" /></div>
                      <div className="leg-body">
                        <div className="row-between">
                          <input className="inline strong" defaultValue={l.city} onBlur={(e) => e.target.value !== l.city && setLeg({ city: e.target.value })} aria-label="Cidade" />
                          <input className="inline small right" defaultValue={l.dates} placeholder="datas" onBlur={(e) => e.target.value !== l.dates && setLeg({ dates: e.target.value })} aria-label="Datas" />
                        </div>
                        <div className="leg-tags">
                          <span className={'status-tag' + (l.transportOk ? ' ok' : '')}>
                            <Check on={l.transportOk} color={l.transportOk ? '#8FD67F' : '#F5B544'} label="Transporte reservado" onChange={(v) => setLeg({ transportOk: v })} />
                            <input className="inline" defaultValue={l.transport} onBlur={(e) => e.target.value !== l.transport && setLeg({ transport: e.target.value })} aria-label="Transporte" />
                          </span>
                          <span className={'status-tag' + (l.stayOk ? ' ok' : '')}>
                            <Check on={l.stayOk} color={l.stayOk ? '#8FD67F' : '#F5B544'} label="Hospedagem reservada" onChange={(v) => setLeg({ stayOk: v })} />
                            <input className="inline" defaultValue={l.stay} onBlur={(e) => e.target.value !== l.stay && setLeg({ stay: e.target.value })} aria-label="Hospedagem" />
                          </span>
                          <button className="icon-btn sm" aria-label="Remover trecho" onClick={() => save({ legs: trip.legs.filter((_, j) => j !== i) })}><Icon d="x" size={14} /></button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <h2 style={{ marginTop: 18 }}>Reservas e documentos</h2>
                <textarea rows={4} defaultValue={trip.notes} key={trip.id + 'n'} placeholder="Códigos de reserva, links, endereços dos hotéis…" onBlur={(e) => e.target.value !== trip.notes && save({ notes: e.target.value })} />
                <button className="btn ghost danger sm" style={{ alignSelf: 'flex-start' }} onClick={() => confirm(`Apagar a viagem “${trip.name}”?`) && remove('trips', trip.id)}><Icon d="trash" size={14} />Apagar viagem</button>
              </section>

              <div className="stack">
                <Checklist trip={trip} save={save} />
                <section className="panel">
                  <div className="row-between"><h2>Orçamento</h2><span className="small" style={{ color: '#8FD67F' }}>{money(trip.budget.reduce((a, b) => a + Number(b.spent || 0), 0))} de {money(trip.budget.reduce((a, b) => a + Number(b.plan || 0), 0))}</span></div>
                  {trip.budget.map((b, i) => {
                    const pct = b.plan ? Math.min(100, (b.spent / b.plan) * 100) : 0;
                    const setB = (p) => save({ budget: trip.budget.map((x, j) => (j === i ? { ...x, ...p } : x)) });
                    return (
                      <div key={trip.id + '-' + i} className="budget">
                        <div className="row-between small">
                          <span>{b.label}</span>
                          <span className="muted num">
                            R$ <input className="inline num" style={{ width: 70 }} type="number" defaultValue={b.spent} onBlur={(e) => setB({ spent: Number(e.target.value) })} aria-label={`Gasto em ${b.label}`} /> /
                            <input className="inline num" style={{ width: 70 }} type="number" defaultValue={b.plan} onBlur={(e) => setB({ plan: Number(e.target.value) })} aria-label={`Planejado para ${b.label}`} />
                          </span>
                        </div>
                        <span className="bar"><span style={{ width: pct + '%', background: '#8FD67F' }} /></span>
                      </div>
                    );
                  })}
                </section>
              </div>
            </div>
          )}
        </>
      )}
      {creating && <NewTrip onClose={() => setCreating(false)} onCreated={setSel} />}
    </>
  );
}

function Checklist({ trip, save }) {
  const [txt, setTxt] = useState('');
  const done = trip.checklist.filter((c) => c.done).length;
  const add = () => {
    if (!txt.trim()) return;
    save({ checklist: [...trip.checklist, { t: txt.trim(), done: false }] });
    setTxt('');
  };
  return (
    <section className="panel">
      <div className="row-between"><h2>Checklist</h2><span className="small muted">{done} de {trip.checklist.length}</span></div>
      {trip.checklist.map((c, i) => (
        <div key={i} className="check-row">
          <Check on={c.done} color={PINK} label={c.t} onChange={(v) => save({ checklist: trip.checklist.map((x, j) => (j === i ? { ...x, done: v } : x)) })} />
          <span className={c.done ? 'done' : ''}>{c.t}</span>
          <button className="icon-btn sm" aria-label="Remover item" onClick={() => save({ checklist: trip.checklist.filter((_, j) => j !== i) })}><Icon d="x" size={14} /></button>
        </div>
      ))}
      <div className="sub add">
        <input placeholder="Adicionar item" value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn ghost sm" onClick={add}>Adicionar</button>
      </div>
    </section>
  );
}
