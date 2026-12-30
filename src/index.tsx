import { defineExtension, type EditorSectionProps, type ExtensionContext, type Task } from 'auctoritas';
import {
  buildNextOccurrence,
  EXT_ID,
  readData,
  statusOf,
  storeFor,
  type KanbanData,
} from './board';
import { ColumnsEditor } from './ColumnsEditor';
import { KanbanSection } from './KanbanSection';
import { KanbanView } from './KanbanView';
import { describeRecurrence } from './recurrence';
import meta from '../extension.json';
import './kanban.css';

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Reage a cada alteração de tarefa:
 * 1. mantém coluna ⇄ "concluída" em sincronia (se houver coluna de concluídas);
 * 2. gera a próxima ocorrência de tarefas recorrentes ao concluir (ou ao
 *    entrar na coluna-gatilho), uma única vez por tarefa.
 * Exportado para os testes.
 */
export async function handleTaskUpdated(
  ctx: ExtensionContext,
  taskId: string,
  previous: Task,
  spawning: Set<string>,
  today = todayStr(),
): Promise<void> {
  const task = await ctx.tasks.get(taskId);
  if (!task) return;
  const board = storeFor(ctx).get();
  const data = readData(task);
  const prevStatus = statusOf(previous, board);
  let status = statusOf(task, board);
  let statusChanged = false;
  let donePatch: boolean | undefined;

  if (task.done && !previous.done && board.doneColumnId && status !== board.doneColumnId) {
    status = board.doneColumnId; // concluída em qualquer lugar → coluna de concluídas
    statusChanged = true;
  } else if (!task.done && previous.done && status === board.doneColumnId) {
    status = board.initialColumnId; // reaberta → volta para a coluna inicial
    statusChanged = true;
  } else if (status !== prevStatus && board.doneColumnId) {
    // Movida pelo quadro: entrar/sair da coluna de concluídas muda "concluída".
    if (status === board.doneColumnId && !task.done) donePatch = true;
    else if (prevStatus === board.doneColumnId && task.done) donePatch = false;
  }

  let next: KanbanData = { ...data };
  const rec = data.recurrence;
  const becameDone = (task.done && !previous.done) || donePatch === true;
  const enteredTrigger =
    !!board.triggerColumnId && status === board.triggerColumnId && prevStatus !== board.triggerColumnId;

  if (rec && !rec.spawnedTaskId && !spawning.has(task.id) && (becameDone || enteredTrigger)) {
    spawning.add(task.id);
    const created = await ctx.tasks.create(buildNextOccurrence(task, board, today));
    next = { ...next, recurrence: { ...rec, spawnedTaskId: created.id } };
    statusChanged = true; // força gravar o spawnedTaskId
    ctx.log('próxima ocorrência criada', created.id, created.dueDate);
  }

  if (!statusChanged && donePatch === undefined) return;
  next.status = status;
  if (donePatch !== undefined) await ctx.tasks.update(task.id, { done: donePatch, ext: { [EXT_ID]: next } });
  else await ctx.tasks.setData<KanbanData>(task.id, next);
}

export default defineExtension({
  // Manifesto vem do extension.json (fonte única: build, catálogo e app leem dele).
  manifest: { id: meta.id, name: meta.name, version: meta.version, description: meta.description, author: meta.author, apiVersion: 1 },

  async activate(ctx) {
    const store = storeFor(ctx);
    await store.load();

    // Fila única: processa uma alteração por vez (evita gerar duas ocorrências).
    let queue: Promise<void> = Promise.resolve();
    const enqueue = (fn: () => Promise<void>) => {
      queue = queue.then(fn).catch((err) => console.error('[ext:kanban]', err));
    };
    const spawning = new Set<string>();

    ctx.events.on('task.created', ({ task }) =>
      enqueue(async () => {
        if (readData(task).status) return;
        const fresh = await ctx.tasks.get(task.id);
        if (!fresh || readData(fresh).status) return;
        const board = store.get();
        await ctx.tasks.setData<KanbanData>(fresh.id, {
          ...readData(fresh),
          status: fresh.done && board.doneColumnId ? board.doneColumnId : board.initialColumnId,
        });
      }),
    );

    ctx.events.on('task.updated', ({ task, previous }) =>
      enqueue(() => handleTaskUpdated(ctx, task.id, previous, spawning)),
    );

    ctx.contribute.view({ id: 'quadro', title: 'Kanban', component: KanbanView });

    const Section = (props: EditorSectionProps) => <KanbanSection {...props} ctx={ctx} />;
    ctx.contribute.editorSection({ id: 'kanban', title: 'Kanban e recorrência', order: 20, component: Section });

    ctx.contribute.settingsSection({
      id: 'colunas',
      title: 'Kanban: colunas e regras',
      component: ({ ctx: c }) => <ColumnsEditor ctx={c} />,
    });

    ctx.contribute.cardBadge((task) => {
      const board = store.get();
      const badges = [];
      const status = statusOf(task, board);
      if (status !== board.initialColumnId && status !== board.doneColumnId) {
        const col = board.columns.find((c) => c.id === status);
        if (col) badges.push({ label: col.name, tone: 'info' as const, emoji: '▦' });
      }
      const rec = readData(task).recurrence;
      if (rec && !task.done) badges.push({ label: describeRecurrence(rec), emoji: '🔁' });
      return badges;
    });
  },
});
