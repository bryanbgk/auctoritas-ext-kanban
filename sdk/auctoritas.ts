/**
 * SDK DE EXTENSÕES DO AUCTORITAS — tipos públicos e defineExtension.
 *
 * ARQUIVO GERADO por scripts/build-sdk.mjs no repositório do app
 * (github.com/bryanbgk/auctoritas). Não edite à mão: copie de lá.
 * Guia: docs/EXTENSOES.md do app.
 */
import type { ComponentType } from 'react';

// ------------------------------------------------------------------ modelo
/** Data no formato 'YYYY-MM-DD' (data local, sem fuso horário). */
export type LocalDate = string;

/** Horário local no formato 'HH:mm' (24 h). */
export type LocalTime = string;

/** Data e hora em ISO 8601 UTC, ex.: '2026-12-29T19:31:00.000Z'. */
export type IsoTimestamp = string;

export const TASK_SCHEMA_VERSION = 2;

export const TASK_COLORS = [
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
  'brown',
  'gray',
] as const;
export type TaskColor = (typeof TASK_COLORS)[number];

/** 'note' = texto livre (descrição); 'checklist' = lista de itens marcáveis. */
export type TaskKind = 'note' | 'checklist';

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

/**
 * Notificação de prazo da tarefa.
 * - default: segue a configuração geral do usuário
 * - custom:  antecedência própria (minutos antes do prazo)
 * - off:     sem notificação para esta tarefa
 */
export type TaskNotification =
  | { mode: 'default' }
  | { mode: 'off' }
  | { mode: 'custom'; offsetMinutes: number };

export interface Task {
  id: string;
  /** Quem criou a tarefa. */
  ownerId: string;
  /**
   * Usuários com acesso à tarefa (sempre inclui o dono).
   * Já existe para o compartilhamento futuro: no Firestore a consulta vira
   * `where('memberIds', 'array-contains', uid)`.
   */
  memberIds: string[];
  kind: TaskKind;
  title: string;
  /** Texto da tarefa (usado quando kind = 'note'; mantido ao virar lista). */
  description: string;
  /** Itens da lista (usado quando kind = 'checklist'). */
  items: ChecklistItem[];
  /** Data limite para realizar a tarefa, ou null se não tiver. */
  dueDate: LocalDate | null;
  /** Horário limite (opcional; só existe se houver dueDate). */
  dueTime: LocalTime | null;
  done: boolean;
  pinned: boolean;
  color: TaskColor | null;
  /** Tags, sem '#', comparadas sem diferenciar maiúsculas. */
  tags: string[];
  notification: TaskNotification;
  /** Data de criação (não aparece na lista, só no detalhe). */
  createdAt: IsoTimestamp;
  /** Última alteração — usada para resolver conflitos na sincronização. */
  updatedAt: IsoTimestamp;
  /**
   * Exclusão lógica ("tombstone"). A tarefa some da interface, mas a exclusão
   * consegue ser propagada para outros aparelhos na sincronização.
   */
  deletedAt: IsoTimestamp | null;
  /** Dados de módulos/extensões, indexados pelo id do módulo. */
  ext: Record<string, unknown>;
  schemaVersion: number;
}

export type EditableTaskFields = Pick<
  Task,
  | 'kind'
  | 'title'
  | 'description'
  | 'items'
  | 'dueDate'
  | 'dueTime'
  | 'done'
  | 'pinned'
  | 'color'
  | 'tags'
  | 'notification'
>;

export type NewTaskInput = Pick<EditableTaskFields, 'title'> &
  Partial<Omit<EditableTaskFields, 'title' | 'done'>> & {
    /** Dados iniciais de extensões, por id de extensão. */
    ext?: Record<string, unknown>;
  };

export type TaskPatch = Partial<EditableTaskFields> & {
  /**
   * Dados de extensões, mesclados por id de extensão:
   * `{ prioridade: { nivel: 'alta' } }` substitui só a chave `prioridade`;
   * valor `null` remove a chave.
   */
  ext?: Record<string, unknown>;
};

export type SortMode =
  | 'smart'
  | 'created_desc'
  | 'created_asc'
  | 'updated_desc'
  | 'title';

export interface NotificationSettings {
  /** Liga/desliga todas as notificações de prazo. */
  enabled: boolean;
  /** Antecedência padrão, em minutos antes do prazo. */
  defaultOffsetMinutes: number;
  /** Para tarefas sem horário: que horas do dia limite conta como "prazo". */
  allDayTime: LocalTime;
}

export interface UserSettings {
  notifications: NotificationSettings;
  sort: SortMode;
  /** Visualização da tela principal: 'list' ou '<extensão>:<view>'. */
  view: string;
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  createdAt: IsoTimestamp;
}

export type Unsubscribe = () => void;

// ----------------------------------------------------------------- eventos
export interface AppEvents {
  'task.created': { task: Task };
  'task.updated': { task: Task; previous: Task };
  'task.deleted': { task: Task };
  'auth.changed': { user: User | null };
}

// --------------------------------------------------------------------- API
export const EXTENSION_API_VERSION = 1;

export interface ExtensionManifest {
  /** Único e estável. Minúsculas, números, '.' e '-'. Ex.: 'prioridade'. É a chave em task.ext. */
  id: string;
  /** Nome exibido nas configurações. */
  name: string;
  /** Versão da extensão (semver). */
  version: string;
  /** Uma frase sobre o que faz (aparece nas configurações). */
  description: string;
  author?: string;
  /** Versão da API para a qual foi escrita. Hoje: 1. */
  apiVersion: 1;
  /** Ligada por padrão para novos usuários? (padrão: true) */
  enabledByDefault?: boolean;
}

export interface Extension {
  manifest: ExtensionManifest;
  /**
   * Chamado quando a extensão liga (login do usuário ou ativação nas
   * configurações). Registre aqui eventos e contribuições; tudo que for
   * registrado pelo `ctx` é desfeito automaticamente ao desligar.
   */
  activate(ctx: ExtensionContext): void | Promise<void>;
  /** Opcional: limpeza extra ao desligar (timers próprios etc.). */
  deactivate?(): void | Promise<void>;
}

// ---------------------------------------------------------------- contexto

export interface ExtensionContext {
  readonly manifest: ExtensionManifest;
  /** Usuário logado. */
  readonly user: User;
  readonly events: ExtensionEvents;
  readonly tasks: ExtensionTasks;
  /** Chave/valor privado da extensão, por usuário. Valores precisam ser JSON. */
  readonly storage: ExtensionStorage;
  readonly contribute: ExtensionContributions;
  /** console.log com o prefixo da extensão. */
  log(...args: unknown[]): void;
}

export interface ExtensionEvents {
  /**
   * Eventos do app:
   * - 'task.created'  { task }
   * - 'task.updated'  { task, previous }
   * - 'task.deleted'  { task }
   * - 'auth.changed'  { user | null }
   */
  on<K extends keyof AppEvents>(event: K, handler: (payload: AppEvents[K]) => void): Unsubscribe;
}

export interface ExtensionTasks {
  /** Tarefas do usuário (sem excluídas), na ordem padrão. */
  list(): Promise<Task[]>;
  get(id: string): Promise<Task | null>;
  create(input: NewTaskInput): Promise<Task>;
  /** Altera campos do núcleo. Para dados próprios use setData. */
  update(id: string, patch: TaskPatch): Promise<Task>;
  /** Lê os dados desta extensão na tarefa (task.ext[manifest.id]). */
  getData<T>(task: Task): T | undefined;
  /** Grava os dados desta extensão na tarefa. `undefined` apaga. Máx. 20 KB (JSON). */
  setData<T>(taskId: string, data: T | undefined): Promise<Task>;
}

export interface ExtensionStorage {
  get<T>(key: string, fallback: T): Promise<T>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
}

// ----------------------------------------------------------- contribuições

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface CardBadge {
  /** Texto curto (até ~20 caracteres). */
  label: string;
  tone?: BadgeTone;
  /** Emoji opcional antes do texto. */
  emoji?: string;
}

export interface EditorSectionProps {
  /** Tarefa salva, ou null se for uma tarefa nova ainda não salva. */
  task: Task | null;
  /**
   * Rascunho atual do editor (com as alterações ainda não salvas: título,
   * data limite etc.). Somente leitura; para alterar use setData.
   */
  draft: Task;
  /** Dados atuais desta extensão no RASCUNHO do editor. */
  data: unknown;
  /**
   * Altera os dados no rascunho. Só são gravados quando o usuário toca em
   * "Salvar" (e descartados se fechar sem salvar). `undefined` apaga.
   */
  setData(data: unknown): void;
}

export interface EditorSection {
  /** Único dentro da extensão. */
  id: string;
  /** Título da seção (aparece em maiúsculas, como "PRAZO"). */
  title: string;
  /** Posição relativa entre seções de extensões (menor primeiro). Padrão 100. */
  order?: number;
  component: ComponentType<EditorSectionProps>;
}

export interface SettingsSectionProps {
  ctx: ExtensionContext;
}

export interface SettingsSection {
  id: string;
  title: string;
  order?: number;
  component: ComponentType<SettingsSectionProps>;
}

export interface TaskAction {
  id: string;
  /** Texto do botão. */
  label: string;
  emoji?: string;
  /** Mostrar o botão para esta tarefa? Padrão: sempre. */
  when?(task: Task): boolean;
  /** Executado com a tarefa SALVA (o rascunho do editor é descartado). */
  run(task: Task): void | Promise<void>;
}

export interface ViewProps {
  ctx: ExtensionContext;
  /**
   * Tarefas do usuário já filtradas pela pesquisa e pela tag ativa, na
   * ordenação escolhida, incluindo as concluídas.
   */
  tasks: Task[];
  /** Abre o editor da tarefa. */
  openTask(id: string): void;
  /** Abre o editor de uma tarefa nova (com dados iniciais opcionais, inclusive ext). */
  createTask(initial?: Partial<NewTaskInput>): void;
}

export interface ViewContribution {
  /** Único dentro da extensão. */
  id: string;
  /** Nome no seletor de visualização (ex.: "Kanban"). Curto. */
  title: string;
  emoji?: string;
  component: ComponentType<ViewProps>;
}

export interface ExtensionContributions {
  /** Selos no rodapé do card. Chamada a cada renderização: mantenha leve e síncrona. */
  cardBadge(fn: (task: Task) => CardBadge | CardBadge[] | null | undefined): Unsubscribe;
  /** Seção extra no editor de tarefa (depois de "Tags"). */
  editorSection(section: EditorSection): Unsubscribe;
  /** Seção própria dentro de Configurações → Extensões. */
  settingsSection(section: SettingsSection): Unsubscribe;
  /** Botão de ação no editor de tarefas já salvas (área "Ações"). */
  taskAction(action: TaskAction): Unsubscribe;
  /**
   * Tela alternativa à lista principal (ex.: quadro Kanban, calendário).
   * Aparece no seletor "Lista | …" no topo; a escolha fica salva.
   */
  view(view: ViewContribution): Unsubscribe;
}

/** Ajuda de tipagem para declarar uma extensão. */
export function defineExtension(ext: Extension): Extension {
  return ext;
}
