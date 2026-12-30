import { useSyncExternalStore } from 'react';
import type { ExtensionContext, NewTaskInput, Task } from 'auctoritas';
import { nextDueDate, normalizeRecurrence, type Recurrence } from './recurrence';

export const EXT_ID = 'kanban';

export interface Column {
  id: string;
  name: string;
}

export interface Board {
  columns: Column[];
  /** Coluna onde tarefas novas (e as recorrentes geradas) começam. */
  initialColumnId: string;
  /**
   * Coluna ligada ao "concluída": mover para ela conclui a tarefa, e
   * concluir a tarefa em qualquer lugar a move para ela. null = sem vínculo.
   */
  doneColumnId: string | null;
  /**
   * Coluna extra que também dispara a recorrência ao receber a tarefa
   * (além de concluir). null = só ao concluir.
   */
  triggerColumnId: string | null;
}

/** Dados da extensão em cada tarefa: task.ext.kanban */
export interface KanbanData {
  status?: string;
  recurrence?: Recurrence;
}

export const DEFAULT_BOARD: Board = {
  columns: [
    { id: 'a-fazer', name: 'A fazer' },
    { id: 'fazendo', name: 'Fazendo' },
    { id: 'concluido', name: 'Concluído' },
  ],
  initialColumnId: 'a-fazer',
  doneColumnId: 'concluido',
  triggerColumnId: null,
};

export const COLUMN_NAME_MAX = 40;
export const COLUMNS_MAX = 12;

export function normalizeBoard(raw: unknown): Board {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Partial<Board>;
  const seen = new Set<string>();
  const columns: Column[] = [];
  for (const c of Array.isArray(b.columns) ? b.columns : []) {
    if (!c || typeof c.id !== 'string' || seen.has(c.id)) continue;
    const name = String(c.name ?? '').trim().slice(0, COLUMN_NAME_MAX) || 'Sem nome';
    seen.add(c.id);
    columns.push({ id: c.id, name });
    if (columns.length >= COLUMNS_MAX) break;
  }
  if (!columns.length) return structuredClone(DEFAULT_BOARD);
  const has = (id: unknown): id is string => typeof id === 'string' && seen.has(id);
  return {
    columns,
    initialColumnId: has(b.initialColumnId) ? b.initialColumnId : columns[0].id,
    doneColumnId: has(b.doneColumnId) ? b.doneColumnId : null,
    triggerColumnId: has(b.triggerColumnId) ? b.triggerColumnId : null,
  };
}

export function readData(task: Task): KanbanData {
  const raw = task.ext?.[EXT_ID] as KanbanData | undefined;
  if (!raw || typeof raw !== 'object') return {};
  const out: KanbanData = {};
  if (typeof raw.status === 'string') out.status = raw.status;
  const rec = normalizeRecurrence(raw.recurrence);
  if (rec) out.recurrence = rec;
  return out;
}

/** Coluna em que a tarefa aparece (status salvo; senão, deduzido). */
export function statusOf(task: Task, board: Board): string {
  const s = readData(task).status;
  if (s && board.columns.some((c) => c.id === s)) return s;
  return task.done && board.doneColumnId ? board.doneColumnId : board.initialColumnId;
}

export function newColumnId(name: string, board: Board): string {
  const base =
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 24) || 'coluna';
  let id = base;
  for (let i = 2; board.columns.some((c) => c.id === id); i++) id = `${base}-${i}`;
  return id;
}

/**
 * Monta a próxima ocorrência de uma tarefa recorrente: uma cópia completa
 * (cor, tags, fixação, notificação, horário, itens desmarcados e dados de
 * todas as extensões), com a data limite avançada e na coluna inicial.
 */
export function buildNextOccurrence(task: Task, board: Board, today: string): NewTaskInput {
  const data = readData(task);
  const rec = data.recurrence!;
  const base = task.dueDate ?? today;
  const anchorDay = rec.anchorDay ?? Number(base.slice(8, 10));
  const dueDate = nextDueDate(base, { ...rec, anchorDay }, today);
  const nextRec: Recurrence = { every: rec.every, unit: rec.unit, skipPast: rec.skipPast, anchorDay };
  return {
    kind: task.kind,
    title: task.title,
    description: task.description,
    items: task.items.map((i) => ({ id: '', text: i.text, done: false })),
    dueDate,
    dueTime: task.dueTime,
    pinned: task.pinned,
    color: task.color,
    tags: [...task.tags],
    notification: structuredClone(task.notification),
    ext: {
      ...structuredClone(task.ext),
      [EXT_ID]: { status: board.initialColumnId, recurrence: nextRec } satisfies KanbanData,
    },
  };
}

// ------------------------------------------------- estado reativo do quadro

export class BoardStore {
  private board: Board = structuredClone(DEFAULT_BOARD);
  private listeners = new Set<() => void>();

  constructor(private ctx: ExtensionContext) {}

  async load() {
    this.board = normalizeBoard(await this.ctx.storage.get('board', DEFAULT_BOARD));
    this.emit();
  }

  get = () => this.board;

  async save(next: Board) {
    this.board = normalizeBoard(next);
    this.emit();
    await this.ctx.storage.set('board', this.board);
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  private emit() {
    for (const l of this.listeners) l();
  }
}

const stores = new WeakMap<ExtensionContext, BoardStore>();

export function storeFor(ctx: ExtensionContext): BoardStore {
  let s = stores.get(ctx);
  if (!s) {
    s = new BoardStore(ctx);
    stores.set(ctx, s);
  }
  return s;
}

export function useBoard(ctx: ExtensionContext): Board {
  const store = storeFor(ctx);
  return useSyncExternalStore(store.subscribe, store.get);
}
