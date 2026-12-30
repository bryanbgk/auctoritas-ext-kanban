/**
 * Regras de recorrência (funções puras, sem dependência do app).
 *
 * A próxima data limite é calculada a partir da DATA LIMITE da tarefa
 * anterior (não da data em que ela foi concluída). Ex.: conta que vence
 * todo dia 10, concluída no dia 15 → a próxima vence no dia 10 do mês seguinte.
 */

export type RecurrenceUnit = 'day' | 'week' | 'month' | 'year';

export interface Recurrence {
  /** De quanto em quanto (1 = todo, 2 = a cada 2...). */
  every: number;
  unit: RecurrenceUnit;
  /**
   * Se a próxima data calculada já tiver passado (tarefa concluída com muito
   * atraso), avança no mesmo ritmo até a primeira data a partir de hoje.
   */
  skipPast: boolean;
  /**
   * Dia do mês original (para recorrência mensal/anual). Evita "escorregar":
   * 31/jan → 28/fev → 31/mar, em vez de 28/mar.
   */
  anchorDay?: number;
  /** Id da tarefa já gerada a partir desta (garante que só gera uma vez). */
  spawnedTaskId?: string;
}

export const UNIT_LABELS: Record<RecurrenceUnit, { one: string; many: string; every: string }> = {
  day: { one: 'dia', many: 'dias', every: 'Todo dia' },
  week: { one: 'semana', many: 'semanas', every: 'Toda semana' },
  month: { one: 'mês', many: 'meses', every: 'Todo mês' },
  year: { one: 'ano', many: 'anos', every: 'Todo ano' },
};

export const EVERY_MAX = 999;

export function describeRecurrence(r: Pick<Recurrence, 'every' | 'unit'>): string {
  const l = UNIT_LABELS[r.unit];
  return r.every === 1 ? l.every : `A cada ${r.every} ${l.many}`;
}

export function normalizeRecurrence(raw: unknown): Recurrence | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<Recurrence>;
  const unit: RecurrenceUnit =
    r.unit && r.unit in UNIT_LABELS ? (r.unit as RecurrenceUnit) : 'day';
  const every = Math.min(EVERY_MAX, Math.max(1, Math.round(Number(r.every) || 1)));
  const out: Recurrence = { every, unit, skipPast: r.skipPast !== false };
  if (r.anchorDay && r.anchorDay >= 1 && r.anchorDay <= 31) out.anchorDay = r.anchorDay;
  if (typeof r.spawnedTaskId === 'string') out.spawnedTaskId = r.spawnedTaskId;
  return out;
}

function parse(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m, d];
}

function fmt(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function daysInMonth(y: number, m: number): number {
  return new Date(y, m, 0).getDate();
}

/** Soma o intervalo a uma data 'YYYY-MM-DD'. */
export function addInterval(
  date: string,
  every: number,
  unit: RecurrenceUnit,
  anchorDay?: number,
): string {
  const [y, m, d] = parse(date);
  if (unit === 'day' || unit === 'week') {
    const days = unit === 'day' ? every : every * 7;
    const next = new Date(y, m - 1, d + days);
    return fmt(next.getFullYear(), next.getMonth() + 1, next.getDate());
  }
  const months = unit === 'month' ? every : every * 12;
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const day = Math.min(anchorDay ?? d, daysInMonth(ny, nm));
  return fmt(ny, nm, day);
}

/**
 * Próxima data limite a partir da data limite anterior (`base`).
 * Com `skipPast`, pula ocorrências que já ficaram no passado em relação a `today`.
 */
export function nextDueDate(base: string, r: Recurrence, today: string): string {
  const anchor = r.anchorDay ?? parse(base)[2];
  let next = addInterval(base, r.every, r.unit, anchor);
  if (r.skipPast) {
    for (let i = 0; i < 5000 && next < today; i++) next = addInterval(next, r.every, r.unit, anchor);
  }
  return next;
}
