/**
 * Ambiente de teste para extensões externas (Vitest), sem precisar do app.
 * Imita o comportamento do Auctoritas: tarefas em memória, validação básica,
 * mescla de `ext`, eventos e armazenamento. Não edite: copie do app.
 *
 *   const env = createTestEnv();
 *   const ctx = await env.activate(minhaExtensao);
 *   const t = await env.createTask({ title: 'A' });
 *   await env.settle();
 */
import type {
  AppEvents,
  CardBadge,
  EditorSection,
  Extension,
  ExtensionContext,
  NewTaskInput,
  SettingsSection,
  Task,
  TaskAction,
  TaskPatch,
  Unsubscribe,
  User,
  ViewContribution,
} from './auctoritas';

export interface Contributions {
  badges: { extensionId: string; fn: (task: Task) => CardBadge | CardBadge[] | null | undefined }[];
  editorSections: { extensionId: string; item: EditorSection }[];
  settingsSections: { extensionId: string; item: SettingsSection }[];
  taskActions: { extensionId: string; item: TaskAction }[];
  views: { extensionId: string; item: ViewContribution }[];
}

const EXT_MAX = 20_000;

function mergeExt(current: Record<string, unknown>, patch: Record<string, unknown> = {}) {
  const next = { ...current };
  for (const [id, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (value === null) {
      delete next[id];
      continue;
    }
    const json = JSON.stringify(value);
    if (json.length > EXT_MAX) throw new Error(`Dados da extensão ${id} passam de ${EXT_MAX} bytes.`);
    next[id] = JSON.parse(json);
  }
  return next;
}

export function createTestEnv(user: User = { id: 'u1', email: 'teste@ex.com', displayName: 'Teste', createdAt: '' }) {
  const tasks = new Map<string, Task>();
  const storage = new Map<string, string>();
  const handlers = new Map<string, Set<(p: never) => void>>();
  const contributions: Contributions = { badges: [], editorSections: [], settingsSections: [], taskActions: [], views: [] };
  const clone = <T,>(v: T): T => structuredClone(v);
  const now = () => new Date().toISOString();

  function emit<K extends keyof AppEvents>(event: K, payload: AppEvents[K]) {
    for (const h of [...(handlers.get(event) ?? [])]) (h as (p: AppEvents[K]) => void)(clone(payload));
  }

  function normalizeItems(items: Task['items'] = []) {
    return items
      .map((i) => ({ id: i.id || crypto.randomUUID(), text: (i.text ?? '').trim(), done: !!i.done }))
      .filter((i) => i.text);
  }

  async function createTask(input: NewTaskInput, ownerId = user.id): Promise<Task> {
    if (!input.title?.trim()) throw new Error('Informe um título.');
    const t: Task = {
      id: crypto.randomUUID(),
      ownerId,
      memberIds: [ownerId],
      kind: input.kind ?? 'note',
      title: input.title.trim(),
      description: input.description ?? '',
      items: normalizeItems(input.items),
      dueDate: input.dueDate ?? null,
      dueTime: input.dueDate ? (input.dueTime ?? null) : null,
      done: false,
      pinned: input.pinned ?? false,
      color: input.color ?? null,
      tags: [...(input.tags ?? [])],
      notification: input.notification ?? { mode: 'default' },
      createdAt: now(),
      updatedAt: now(),
      deletedAt: null,
      ext: mergeExt({}, input.ext),
      schemaVersion: 2,
    };
    tasks.set(t.id, t);
    emit('task.created', { task: t });
    return clone(t);
  }

  async function updateTask(id: string, patch: TaskPatch): Promise<Task> {
    const prev = tasks.get(id);
    if (!prev || prev.deletedAt) throw new Error('Tarefa não encontrada.');
    const { ext, ...fields } = patch;
    if (fields.title !== undefined && !fields.title.trim()) throw new Error('Informe um título.');
    const next: Task = {
      ...prev,
      ...fields,
      items: fields.items ? normalizeItems(fields.items) : prev.items,
      ext: ext ? mergeExt(prev.ext, ext) : prev.ext,
      updatedAt: now(),
    };
    if (!next.dueDate) next.dueTime = null;
    tasks.set(id, next);
    emit('task.updated', { task: next, previous: prev });
    return clone(next);
  }

  async function deleteTask(id: string) {
    const t = tasks.get(id);
    if (!t) return;
    const d = { ...t, deletedAt: now(), updatedAt: now() };
    tasks.set(id, d);
    emit('task.deleted', { task: d });
  }

  const visible = () => [...tasks.values()].filter((t) => !t.deletedAt && t.memberIds.includes(user.id)).map(clone);

  function contextFor(ext: Extension): ExtensionContext {
    const id = ext.manifest.id;
    const contrib = <K extends keyof Contributions>(kind: K, entry: Contributions[K][number]): Unsubscribe => {
      (contributions[kind] as unknown[]).push(entry);
      return () => {
        const list = contributions[kind] as unknown[];
        list.splice(list.indexOf(entry), 1);
      };
    };
    const mine = (taskId: string) => {
      const t = tasks.get(taskId);
      if (!t || t.deletedAt || !t.memberIds.includes(user.id)) throw new Error('Tarefa não encontrada.');
    };
    return {
      manifest: ext.manifest,
      user,
      log: () => {},
      events: {
        on(event, handler) {
          let set = handlers.get(event);
          if (!set) handlers.set(event, (set = new Set()));
          set.add(handler as (p: never) => void);
          return () => set!.delete(handler as (p: never) => void);
        },
      },
      tasks: {
        list: async () => visible(),
        get: async (taskId) => {
          const t = tasks.get(taskId);
          return t && !t.deletedAt && t.memberIds.includes(user.id) ? clone(t) : null;
        },
        create: (input) => createTask(input),
        update: async (taskId, patch) => {
          mine(taskId);
          return updateTask(taskId, patch);
        },
        getData: <T,>(task: Task) => task.ext?.[id] as T | undefined,
        setData: async (taskId, data) => {
          mine(taskId);
          return updateTask(taskId, { ext: { [id]: data === undefined ? null : data } });
        },
      },
      storage: {
        get: async (key, fallback) => {
          const raw = storage.get(`${id}.${key}`);
          return raw == null ? fallback : JSON.parse(raw);
        },
        set: async (key, value) => void storage.set(`${id}.${key}`, JSON.stringify(value)),
        remove: async (key) => void storage.delete(`${id}.${key}`),
      },
      contribute: {
        cardBadge: (fn) => contrib('badges', { extensionId: id, fn }),
        editorSection: (item) => contrib('editorSections', { extensionId: id, item }),
        settingsSection: (item) => contrib('settingsSections', { extensionId: id, item }),
        taskAction: (item) => contrib('taskActions', { extensionId: id, item }),
        view: (item) => contrib('views', { extensionId: id, item }),
      },
    };
  }

  return {
    user,
    contributions,
    /** Ativa a extensão e devolve o ctx que ela recebeu. */
    async activate(ext: Extension): Promise<ExtensionContext> {
      const ctx = contextFor(ext);
      await ext.activate(ctx);
      return ctx;
    },
    /** Cria tarefa como o usuário (ou outro dono, para testar isolamento). */
    createTask,
    /** Altera tarefa como o usuário faria pela interface (dispara eventos). */
    updateTask,
    deleteTask,
    getTask: async (id: string) => (tasks.get(id) ? clone(tasks.get(id)!) : null),
    listTasks: async () => visible(),
    /** Selos de todas as extensões para uma tarefa. */
    badgesFor: (task: Task) =>
      contributions.badges.flatMap(({ fn }) => {
        const r = fn(task);
        return r == null ? [] : Array.isArray(r) ? r : [r];
      }),
    /** Espera filas e promessas pendentes das extensões terminarem. */
    async settle(rounds = 8) {
      for (let i = 0; i < rounds; i++) await new Promise((r) => setTimeout(r, 5));
    },
  };
}
