# Rumo

App pessoal de organização: tarefas em Kanban, semana no estilo Google Agenda, captura rápida em português ("pagar aluguel sexta 18h #finanças !alta"), viagens, saúde (consultas e retornos), finanças e avisos por e-mail e notificação no celular.

**No ar:** https://guidelluca.github.io/rumo/

Tudo gratuito:

| Parte | Onde roda |
| --- | --- |
| App (PWA, instala no celular) | GitHub Pages |
| Dados, Google Agenda, Gmail e e-mails | Google Apps Script na sua conta pessoal, com uma planilha como banco |
| Notificações push | GitHub Actions, a cada 15 min |

Sem conectar nada, o app abre com dados de exemplo salvos só no navegador.

## Como ligar o Google Agenda e os e-mails

Faça uma vez, de preferência no computador pessoal (leva uns 5 minutos):

1. **Crie a planilha.** Logado em `guilhermedeluca75@gmail.com`, abra [sheets.new](https://sheets.new) e dê o nome **Rumo — dados**.
2. **Abra o editor de script.** Na planilha: **Extensões → Apps Script**. Apague o que estiver no arquivo `Código.gs` e cole todo o conteúdo de [`apps-script/Code.gs`](apps-script/Code.gs) (botão “Copy raw file”). Salve (ícone de disquete).
3. **Rode o setup.** No topo do editor, escolha a função **setup** e clique em **Executar**. O Google vai pedir autorização:
   **Revisar permissões → sua conta → Avançado → Acessar Rumo (não seguro) → Permitir.**
   (O aviso aparece porque o script é seu e não passou pela verificação do Google; ele só acessa a sua conta.)
   No fim, a planilha mostra uma janela com o **código de acesso**. Copie. Se não aparecer, veja em **Execuções** ou rode `mostrarToken`.
   O setup cria: as abas da planilha, a agenda **Rumo** no Google Agenda, o marcador **Rumo** no Gmail e os gatilhos (a cada 15 min, resumo das 7:30 e de domingo).
4. **Publique como app da Web.** **Implantar → Nova implantação → ⚙ → App da Web**.
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
   Clique em **Implantar** e copie o **URL do app da Web** (termina em `/exec`).
5. **Conecte o app.** Abra o Rumo → **Integrações** → cole o URL e o código → **Conectar**.
6. **Notificações no celular.** No GitHub: **Settings → Secrets and variables → Actions → New repository secret** e crie:
   - `RUMO_API_URL` = o URL do passo 4
   - `RUMO_TOKEN` = o código do passo 3

   (`VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` já estão configurados.)
   No celular: abra o site → **Compartilhar → Adicionar à Tela de Início** (iPhone, iOS 16.4+) → abra o Rumo pela tela de início → **Integrações → Ativar neste aparelho**.

### Como usar no dia a dia

- **Gmail → tarefa:** aplique o marcador **Rumo** em qualquer e-mail. Em até 15 min ele vira um card na **Entrada** e o marcador muda para *Rumo/Importado*.
- **Agenda → tarefa:** crie um evento na agenda **Rumo** do Google Agenda e ele vira um card em *A fazer*. Mudou o horário lá, muda aqui.
- **Tarefa → agenda:** toda tarefa com dia e horário vira evento na agenda Rumo, com cor por área.
- **Consultas:** ao registrar uma consulta com retorno, o Rumo cria a tarefa “Marcar retorno” 30 dias antes da data prevista.
- **Atalho:** tecla `N` abre uma nova tarefa no computador.

### Atualizar o script depois

Cole a nova versão de `Code.gs` e vá em **Implantar → Gerenciar implantações → ✏️ → Versão: Nova versão → Implantar**. Assim o URL continua o mesmo.

## Desenvolvimento

```bash
npm install
npm run dev
```

Cada push na `main` publica o site automaticamente (workflow *Publicar no GitHub Pages*).
