import { ChevronLeft, ChevronRight, Plus, Repeat, Settings2 } from 'lucide-react';
import { useMemo, useState, type DragEvent } from 'react';
import type { ExtensionContext, Task, ViewProps } from 'auctoritas';
import { EXT_ID, readData, statusOf, useBoard, type KanbanData } from './board';
import { ColumnsEditor } from './ColumnsEditor';
import { describeRecurrence } from './recurrence';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dueLabel(task: Task): { text: string; tone: string } | null {
  if (!task.dueDate) return null;
  const [, m, d] = task.dueDate.split('-').map(Number);
  const t = today();
  const text = `${d} ${MONTHS[m - 1]}${task.dueTime ? ` ${task.dueTime}` : ''}`;
  if (task.done) return { text, tone: '' };
  if (task.dueDate < t) return { text: `Atrasada · ${text}`, tone: 'overdue' };
  if (task.dueDate === t) return { text: `Hoje${task.dueTime ? ` ${task.dueTime}` : ''}`, tone: 'today' };
  return { text, tone: '' };
}

async function moveTo(ctx: ExtensionContext, task: Task, columnId: string) {
  const data = readData(task);
  if (data.status === columnId) return;
  await ctx.tasks.setData<KanbanData>(task.id, { ...data, status: columnId });
}

export function KanbanView({ ctx, tasks, openTask, createTask }: ViewProps) {
  const board = useBoard(ctx);
  const [editing, setEditing] = useState(false);
  const [dragOver, setDragOver] = useState<string | null>(null);

  const byColumn = useMemo(() => {
    const map = new Map<string, Task[]>(board.columns.map((c) => [c.id, []]));
    for (const t of tasks) map.get(statusOf(t, board))?.push(t);
    for (const list of map.values()) list.sort((a, b) => Number(b.pinned) - Number(a.pinned));
    return map;
  }, [tasks, board]);

  const onDrop = (e: DragEvent, columnId: string) => {
    e.preventDefault();
    setDragOver(null);
    const id = e.dataTransfer.getData('text/plain');
    const task = tasks.find((t) => t.id === id);
    if (task) void moveTo(ctx, task, columnId);
  };

  return (
    <div className="ext-kanban">
      <div className="ext-kanban-bar">
        <span className="muted tiny">
          {tasks.length} {tasks.length === 1 ? 'tarefa' : 'tarefas'}
        </span>
        <button type="button" className="btn ghost" aria-expanded={editing} onClick={() => setEditing((v) => !v)}>
          <Settings2 size={16} /> {editing ? 'Fechar' : 'Colunas'}
        </button>
      </div>

      {editing && (
        <div className="settings-card ext-kanban-editor">
          <ColumnsEditor ctx={ctx} />
        </div>
      )}

      <div className="ext-kanban-board">
        {board.columns.map((col, ci) => {
          const list = byColumn.get(col.id) ?? [];
          return (
            <section
              key={col.id}
              className={`ext-kanban-col${dragOver === col.id ? ' drag-over' : ''}`}
              aria-label={col.name}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(col.id);
              }}
              onDragLeave={() => setDragOver((v) => (v === col.id ? null : v))}
              onDrop={(e) => onDrop(e, col.id)}
            >
              <header>
                <h3>
                  {col.name} <span className="count">{list.length}</span>
                </h3>
                <button
                  type="button"
                  className="icon-btn small"
                  aria-label={`Nova tarefa em ${col.name}`}
                  onClick={() => createTask({ ext: { [EXT_ID]: { status: col.id } satisfies KanbanData } })}
                >
                  <Plus size={18} />
                </button>
              </header>

              <ul>
                {list.map((t) => {
                  const due = dueLabel(t);
                  const rec = readData(t).recurrence;
                  const doneItems = t.items.filter((i) => i.done).length;
                  return (
                    <li
                      key={t.id}
                      className={`ext-kanban-card${t.color ? ` c-${t.color}` : ''}${t.done ? ' done' : ''}`}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
                    >
                      <button type="button" className="ext-kanban-card-body" onClick={() => openTask(t.id)}>
                        <span className="ext-kanban-title">
                          {t.pinned && <span aria-label="Fixada">📌 </span>}
                          {t.title}
                        </span>
                        <span className="ext-kanban-meta">
                          {due && <span className={`chip due ${due.tone}`}>{due.text}</span>}
                          {t.kind === 'checklist' && t.items.length > 0 && (
                            <span className="chip">
                              {doneItems}/{t.items.length}
                            </span>
                          )}
                          {rec && (
                            <span className="chip" title={describeRecurrence(rec)}>
                              <Repeat size={12} aria-hidden="true" /> {describeRecurrence(rec)}
                            </span>
                          )}
                          {t.tags.slice(0, 3).map((tag) => (
                            <span key={tag} className="chip tag">
                              #{tag}
                            </span>
                          ))}
                        </span>
                      </button>
                      <div className="ext-kanban-move">
                        <button
                          type="button"
                          className="icon-btn small"
                          aria-label="Mover para a coluna anterior"
                          disabled={ci === 0}
                          onClick={() => moveTo(ctx, t, board.columns[ci - 1].id)}
                        >
                          <ChevronLeft size={18} />
                        </button>
                        <select
                          aria-label="Mover para a coluna"
                          value={col.id}
                          onChange={(e) => moveTo(ctx, t, e.target.value)}
                        >
                          {board.columns.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="icon-btn small"
                          aria-label="Mover para a próxima coluna"
                          disabled={ci === board.columns.length - 1}
                          onClick={() => moveTo(ctx, t, board.columns[ci + 1].id)}
                        >
                          <ChevronRight size={18} />
                        </button>
                      </div>
                    </li>
                  );
                })}
                {list.length === 0 && <li className="ext-kanban-empty muted tiny">Nenhuma tarefa</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
