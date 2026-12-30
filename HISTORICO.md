# Histórico — extensão Kanban e recorrência

Solicitações, decisões e alterações desta extensão. A entrada mais recente
fica no topo. **Toda alteração ganha uma entrada aqui, no mesmo PR.**

## Pendências e ideias

- [ ] Arrastar cards com o dedo no celular (hoje: setas e seletor de coluna).
- [ ] Recorrência em dias da semana específicos (ex.: seg/qua/sex).
- [ ] Limite de cards e cor por coluna.
- [ ] Ver a "série" de uma tarefa recorrente.

---

## 1.0.0 — 2026-12-30 · Primeira versão como extensão externa

**Contexto**: a extensão nasceu dentro do app (branch
`feature/extensao-kanban` do repositório `auctoritas`, nunca integrada). O
usuário decidiu que ela deve ser **instalável**, com código num repositório
próprio, distribuída pelo catálogo oficial (`auctoritas-extensions`).

**Solicitação original**
- Quadro Kanban com status pelos quais as tarefas passam, e colunas editáveis.
- Tarefas recorrentes com intervalo configurável, criadas só quando a anterior
  é concluída, ou ao entrar num status configurável.
- A recorrência conta a partir da data limite da tarefa anterior.
- Coluna inicial configurável.
- A nova ocorrência traz todos os recursos da anterior, como uma cópia.

**Decisões**
- Colunas padrão: A fazer, Fazendo e Concluído (até 12). O quadro tem:
  - **coluna inicial**;
  - **coluna das concluídas**, ligada ao "concluída" nos dois sentidos;
  - **coluna-gatilho** opcional para a recorrência.
- Status em `task.ext.kanban.status`. Se faltar status (ou a coluna não
  existir mais), a tarefa vai para a coluna inicial, ou para a das
  concluídas se estiver concluída.
- Recorrência em `task.ext.kanban.recurrence`:
  - próxima data = data limite anterior + intervalo;
  - `anchorDay` guarda o dia original para mensal e anual;
  - `skipPast` (padrão ligado) pula datas que já passaram;
  - sem data limite, conta a partir do dia da conclusão;
  - `spawnedTaskId` garante uma única ocorrência por tarefa;
  - a cópia leva tudo (itens desmarcados, dados de outras extensões), começa
    na coluna inicial e também é recorrente.
- Eventos processados numa fila única, para não gerar duas ocorrências.
- No celular, cards se movem por setas e por seletor; no computador, também
  arrastando.

**Arquivos**: `src/` (index, board, recurrence, KanbanView, KanbanSection,
ColumnsEditor, kanban.css), `test/kanban.test.ts`, `extension.json`, `dist/`.
