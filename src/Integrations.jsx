import { useState } from 'react';
import { useStore, getConn, isConnected, connect, disconnect, load, savePrefs, sendTestEmail, savePushSubscription, testPush, toast } from './store.js';
import { Icon, Toggle, Field } from './ui.jsx';
import { VAPID_PUBLIC_KEY, GUIDE_URL } from './config.js';

const BLUE = '#8EA6FF';

function b64ToUint8(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

async function enablePush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    toast('Este navegador não aceita notificações. No iPhone, instale o Rumo na tela de início primeiro.');
    return false;
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    toast('Permissão de notificação negada');
    return false;
  }
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(VAPID_PUBLIC_KEY) });
  const device = /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Computador';
  await savePushSubscription(sub.toJSON(), device);
  toast('Notificações ativadas neste aparelho');
  return true;
}

function Row({ title, desc, on, onChange }) {
  return (
    <div className="pref-row">
      <div className="grow"><strong>{title}</strong><span className="small muted">{desc}</span></div>
      <Toggle on={on} onChange={onChange} label={title} />
    </div>
  );
}

export default function Integrations() {
  const s = useStore();
  const p = s.prefs;
  const c = getConn();
  const [url, setUrl] = useState(c.apiUrl);
  const [token, setToken] = useState(c.token);
  const [busy, setBusy] = useState(false);
  const connected = isConnected();
  const leads = p.leads || {};
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow" style={{ color: BLUE, background: 'rgba(142,166,255,0.12)' }}><span className="dot" style={{ background: BLUE }} />Configurações</span>
          <h1>Integrações e avisos</h1>
        </div>
      </header>

      <section className={'panel' + (connected ? '' : ' accent')}>
        <div className="row-between">
          <div className="grow">
            <h2>Sua conta Google</h2>
            <span className="small muted">
              {connected ? 'Conectado. Os dados ficam numa planilha sua, no seu Google Drive.' : s.demo ? 'Você está vendo dados de demonstração. Conecte para usar de verdade.' : 'Desconectado: os dados ficam só neste aparelho.'}
            </span>
          </div>
          <span className="status-pill" style={{ background: connected ? 'rgba(143,214,127,0.16)' : 'rgba(245,181,68,0.16)' }}>
            <span className="dot" style={{ background: connected ? '#8FD67F' : '#F5B544' }} />
            {connected ? (s.status === 'loading' ? 'Sincronizando…' : 'Conectado') : 'Não conectado'}
          </span>
        </div>
        {!connected ? (
          <>
            <div className="grid2">
              <Field label="Endereço do script (URL do app da Web)"><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec" /></Field>
              <Field label="Código de acesso"><input value={token} onChange={(e) => setToken(e.target.value)} placeholder="aparece quando você roda o setup" /></Field>
            </div>
            {s.status === 'error' && <p className="hint" style={{ color: '#FF9A8E' }}>Não deu certo: {s.error}</p>}
            <div className="row-gap">
              <button className="btn primary" disabled={busy || !url || !token} onClick={async () => { setBusy(true); await connect(url, token); setBusy(false); }}>{busy ? 'Conectando…' : 'Conectar'}</button>
              <a className="btn ghost" href={GUIDE_URL} target="_blank" rel="noreferrer"><Icon d="external" size={15} />Como instalar o script (5 min)</a>
            </div>
          </>
        ) : (
          <div className="row-gap">
            <button className="btn ghost" onClick={load}><Icon d="refresh" size={15} />Sincronizar agora</button>
            <button className="btn ghost danger" onClick={() => confirm('Desconectar este aparelho? Seus dados continuam na planilha.') && disconnect()}>Desconectar</button>
          </div>
        )}
      </section>

      <div className="two">
        <section className="panel">
          <div className="row-between"><h2>Google Agenda</h2><span className="small muted">Agenda “Rumo”, cor por área</span></div>
          <div className="flow"><strong>Rumo</strong><span><Icon d="chevR" color={BLUE} /><Icon d="chevL" color={BLUE} /></span><strong>Google Agenda</strong></div>
          <Row title="Rumo → Agenda" desc="Toda tarefa com dia e horário vira evento. Mudou aqui, muda lá." on={p.calFromRumo} onChange={(v) => savePrefs({ calFromRumo: v })} />
          <Row title="Agenda → Rumo" desc="Evento criado na agenda “Rumo” vira card em A fazer; mudou o horário lá, muda aqui." on={p.calToRumo} onChange={(v) => savePrefs({ calToRumo: v })} />
          <Row title="Tarefas só com data viram evento de dia inteiro" desc="Desligado: ficam só no Rumo, sem poluir a agenda." on={p.allDayEvents} onChange={(v) => savePrefs({ allDayEvents: v })} />
          <Row title="Concluir no Rumo marca o evento como feito" desc="O título ganha um ✓ no Google Agenda." on={p.doneMarksEvent} onChange={(v) => savePrefs({ doneMarksEvent: v })} />
        </section>

        <section className="panel">
          <div className="row-between"><h2>Avisos por e-mail</h2><button className="btn ghost sm" onClick={sendTestEmail}><Icon d="mail" size={14} />Testar</button></div>
          <Row title="Quando eu criar uma tarefa" desc="Confirmação com data, área e link para a agenda." on={p.emailOnCreate} onChange={(v) => savePrefs({ emailOnCreate: v })} />
          <Row title="Quando o prazo estiver chegando" desc="Nos momentos escolhidos abaixo. Vale para contas também." on={p.emailOnDue} onChange={(v) => savePrefs({ emailOnDue: v })} />
          <Row title="Resumo do dia às 7:30" desc="Agenda, tarefas do dia e o que está atrasado." on={p.emailDaily} onChange={(v) => savePrefs({ emailDaily: v })} />
          <Row title="Resumo da semana no domingo" desc="O que ficou pendente e o que vem pela frente." on={p.emailWeekly} onChange={(v) => savePrefs({ emailWeekly: v })} />
          <div className="field">
            <span>Avisar sobre prazos</span>
            <div className="seg wrap">
              {[['week', '1 semana antes'], ['day', '1 dia antes'], ['hour', '1 hora antes'], ['morning', 'No dia, às 8:00']].map(([k, l]) => (
                <button key={k} type="button" className={leads[k] ? 'on' : ''} onClick={() => savePrefs({ leads: { ...leads, [k]: !leads[k] } })}>{l}</button>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className="two">
        <section className="panel">
          <div className="row-between"><h2>Notificações no celular</h2><Toggle on={p.pushOnDue} onChange={(v) => savePrefs({ pushOnDue: v })} label="Notificações de prazo" /></div>
          <span className="small muted">Os mesmos avisos de prazo chegam como notificação. Ative em cada aparelho.</span>
          {!isStandalone && /iPhone|iPad/.test(navigator.userAgent) && (
            <div className="callout">No iPhone: toque em Compartilhar → “Adicionar à Tela de Início”, abra o Rumo por lá e volte aqui para ativar.</div>
          )}
          <div className="row-gap">
            <button className="btn primary" onClick={() => enablePush().catch((e) => toast('Falhou: ' + e.message))}><Icon d="bell" size={15} />Ativar neste aparelho</button>
            <button className="btn ghost" onClick={testPush}>Enviar teste</button>
          </div>
        </section>
        <section className="panel">
          <h2>App de finanças</h2>
          <Field label="Endereço do seu app de finanças">
            <input defaultValue={p.financeAppUrl} onBlur={(e) => e.target.value !== p.financeAppUrl && savePrefs({ financeAppUrl: e.target.value })} />
          </Field>
          <span className="small muted">O botão “Abrir app de finanças” e as metas da seção Finanças usam este endereço.</span>
        </section>
      </div>
    </>
  );
}
