import { useState } from 'react';
import { Icon } from './ui.jsx';
import { GUIDE_URL } from './config.js';

const BLUE = '#8FB3C6';

// Perguntas frequentes (padrão FAQ) — respostas curtas, sem jargão.
const FAQ = [
  ['Como escrevo uma tarefa rápida?', 'Na captura rápida, escreva normalmente e acrescente: #área (#trabalho, #finanças, #saúde…), !prioridade (!alta, !média, !baixa), o dia (hoje, amanhã, sexta, 18/12, dia 20) e o horário (18h, 9h30, 14h-15h). Embaixo aparece o que o Rumo entendeu antes de você salvar.'],
  ['Como um e-mail vira tarefa?', 'No Gmail pessoal, aplique o marcador "Rumo" no e-mail. Em até 15 minutos ele aparece na Entrada, e o marcador muda para "Rumo/Importado".'],
  ['Como funciona com o Google Agenda?', 'Tarefas com dia e horário viram eventos na agenda "Rumo". Se você mudar o horário lá, muda aqui. Eventos criados na agenda "Rumo" viram cards em A fazer.'],
  ['Apaguei sem querer. E agora?', 'Logo depois de apagar ou concluir, aparece "Desfazer" no aviso embaixo da tela por alguns segundos.'],
  ['Fiquei sem internet. Perdi algo?', 'Não. O que você fizer offline fica salvo no aparelho e é enviado sozinho quando a conexão voltar.'],
  ['Apareceu "Failed to fetch" ao conectar.', 'Confira se o script foi implantado com acesso "Qualquer pessoa" e se o endereço termina em /exec. Redes de empresa podem bloquear o Google Apps Script: tente pelo celular ou pela rede de casa.'],
  ['Como separo trabalho e vida pessoal?', 'Use a chave Tudo · Pessoal · Trabalho no topo do menu (ou da tela, no celular). Tarefas da área Trabalho ficam no modo Trabalho; o resto, no Pessoal.'],
  ['Onde ficam meus dados?', 'Numa planilha no seu próprio Google Drive. O Rumo não usa servidores de terceiros nem vende ou compartilha nada.'],
];

// System Usability Scale (Brooke, 1996), versão em português — usada no estudo do app Meu PICC.
const SUS = [
  'Eu acho que gostaria de usar o Rumo com frequência.',
  'Eu acho o Rumo desnecessariamente complexo.',
  'Eu achei o Rumo fácil de usar.',
  'Eu acho que precisaria de ajuda de uma pessoa com conhecimentos técnicos para usar o Rumo.',
  'Eu acho que as várias funções do Rumo estão muito bem integradas.',
  'Eu acho que o Rumo apresenta muita inconsistência.',
  'Eu imagino que as pessoas aprenderão a usar o Rumo rapidamente.',
  'Eu achei o Rumo atrapalhado de usar.',
  'Eu me senti confiante ao usar o Rumo.',
  'Eu precisei aprender várias coisas novas antes de conseguir usar o Rumo.',
];
const LIKERT = ['Discordo totalmente', 'Discordo', 'Neutro', 'Concordo', 'Concordo totalmente'];

// Escala adjetiva de Bangor, Kortum e Miller (2009)
function adjective(score) {
  if (score >= 86) return ['Melhor imaginável', '#9CCB8A'];
  if (score >= 74) return ['Excelente', '#9CCB8A'];
  if (score >= 53) return ['Bom', '#E0B565'];
  if (score >= 39) return ['Mediano', '#E0B565'];
  if (score >= 21) return ['Pobre', '#E8857A'];
  return ['Pior imaginável', '#E8857A'];
}
export const susScore = (answers) =>
  answers.reduce((sum, r, i) => sum + (i % 2 === 0 ? r - 1 : 5 - r), 0) * 2.5;

const readHistory = () => {
  try { return JSON.parse(localStorage.getItem('rumo.sus')) || []; } catch (e) { return []; }
};

export default function Help({ textSize, onTextSize, onTour }) {
  const [answers, setAnswers] = useState(Array(10).fill(0));
  const [history, setHistory] = useState(readHistory);
  const [note, setNote] = useState('');
  const complete = answers.every(Boolean);
  const score = complete ? susScore(answers) : null;

  const save = () => {
    const entry = { at: new Date().toISOString(), score, note: note.trim() };
    const next = [entry, ...history].slice(0, 12);
    localStorage.setItem('rumo.sus', JSON.stringify(next));
    setHistory(next);
    setAnswers(Array(10).fill(0));
    setNote('');
  };

  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow" style={{ color: BLUE }}><span className="dot" style={{ background: BLUE }} />Ajuda</span>
          <h1>Ajuda e preferências</h1>
        </div>
        <button className="btn ghost" onClick={onTour}><Icon d="sun" size={15} />Ver o tour de novo</button>
      </header>

      <div className="two">
        <section className="panel">
          <h2>Perguntas frequentes</h2>
          {FAQ.map(([q, a]) => (
            <details key={q} className="faq">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
          <a className="btn ghost sm" style={{ alignSelf: 'flex-start' }} href={GUIDE_URL} target="_blank" rel="noreferrer"><Icon d="external" size={14} />Guia de instalação completo</a>
        </section>

        <div className="stack">
          <section className="panel">
            <h2>Leitura</h2>
            <span className="small muted">Deixe tudo maior se preferir ler com mais conforto. Vale só para este aparelho.</span>
            <div className="seg">
              {[['normal', 'Normal'], ['grande', 'Grande'], ['maior', 'Maior']].map(([k, l]) => (
                <button key={k} type="button" className={textSize === k ? 'on' : ''} onClick={() => onTextSize(k)}>{l}</button>
              ))}
            </div>
          </section>

          <section className="panel">
            <h2>Privacidade</h2>
            <p className="small muted" style={{ margin: 0, lineHeight: 1.6 }}>
              Seus dados ficam numa planilha no seu Google Drive e no próprio aparelho. O script roda na sua conta, os e-mails saem do seu Gmail e
              as notificações passam só pelo serviço de push do seu navegador, com o texto do aviso. Nada é vendido ou compartilhado.
            </p>
          </section>
        </div>
      </div>

      <section className="panel">
        <div className="row-between">
          <div className="grow">
            <h2>Como está sendo usar o Rumo?</h2>
            <span className="small muted">Questionário SUS (System Usability Scale), 10 frases, 1 minuto. Responda de tempos em tempos para ver se o app está ficando mais fácil.</span>
          </div>
          {score !== null && (
            <span className="sus-score" style={{ borderColor: adjective(score)[1] }}>
              <strong>{score}</strong><em style={{ color: adjective(score)[1] }}>{adjective(score)[0]}</em>
            </span>
          )}
        </div>
        <div className="sus">
          {SUS.map((q, i) => (
            <fieldset key={i} className="sus-q">
              <legend><span className="num muted">{i + 1}.</span> {q}</legend>
              <div className="sus-scale">
                {LIKERT.map((l, j) => (
                  <label key={j} className={answers[i] === j + 1 ? 'on' : ''} title={l}>
                    <input type="radio" name={`sus-${i}`} checked={answers[i] === j + 1} onChange={() => setAnswers(answers.map((a, k) => (k === i ? j + 1 : a)))} />
                    <span>{j + 1}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="sus-legend small muted"><span>1 = discordo totalmente</span><span>5 = concordo totalmente</span></div>
        </div>
        <textarea rows={2} placeholder="Opcional: o que mais atrapalhou ou ajudou?" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn primary" style={{ alignSelf: 'flex-start' }} disabled={!complete} onClick={save}>
          {complete ? `Salvar avaliação (${score})` : `Responda as ${answers.filter((a) => !a).length} frases restantes`}
        </button>
        {history.length > 0 && (
          <div className="sus-history">
            <span className="small muted">Suas avaliações</span>
            {history.map((h) => (
              <div key={h.at} className="row-card slim">
                <div className="grow"><strong>{h.score} · {adjective(h.score)[0]}</strong><span className="small muted">{new Date(h.at).toLocaleDateString('pt-BR')}{h.note ? ` · ${h.note}` : ''}</span></div>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
