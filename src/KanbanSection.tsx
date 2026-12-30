import type { EditorSectionProps, ExtensionContext } from 'auctoritas';
import { readData, statusOf, useBoard, type KanbanData } from './board';
import {
  EVERY_MAX,
  nextDueDate,
  normalizeRecurrence,
  UNIT_LABELS,
  type Recurrence,
  type RecurrenceUnit,
} from './recurrence';

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function br(date: string): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

/** Seção "Kanban e recorrência" no editor da tarefa. */
export function KanbanSection({ ctx, task, draft, data, setData }: EditorSectionProps & { ctx: ExtensionContext }) {
  const board = useBoard(ctx);
  const current: KanbanData = { ...readData({ ...draft, ext: { kanban: data } }) };
  const status = current.status && board.columns.some((c) => c.id === current.status)
    ? current.status
    : statusOf({ ...draft, ext: { kanban: data } }, board);
  const rec = current.recurrence;

  const update = (patch: Partial<KanbanData>) => {
    const next: KanbanData = { ...current, status, ...patch };
    if (!next.recurrence) delete next.recurrence;
    setData(next);
  };
  const setRec = (patch: Partial<Recurrence>) =>
    update({ recurrence: normalizeRecurrence({ ...(rec ?? { every: 1, unit: 'week', skipPast: true }), ...patch }) });

  const preview =
    rec && nextDueDate(draft.dueDate ?? todayStr(), { ...rec, anchorDay: rec.anchorDay }, todayStr());

  return (
    <div className="ext-kanban-section">
      <label className="field">
        <span>Coluna</span>
        <select value={status} onChange={(e) => update({ status: e.target.value })}>
          {board.columns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      <label className="switch-row">
        <span>
          <strong>Repetir esta tarefa</strong>
          <small className="muted">A próxima é criada quando esta for concluída
            {board.triggerColumnId
              ? ` ou entrar em “${board.columns.find((c) => c.id === board.triggerColumnId)?.name}”`
              : ''}
            .
          </small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={!!rec}
          onChange={(e) => (e.target.checked ? setRec({}) : update({ recurrence: undefined }))}
        />
      </label>

      {rec && (
        <>
          <div className="ext-kanban-rec-row">
            <span>A cada</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={EVERY_MAX}
              aria-label="Intervalo"
              value={rec.every}
              onChange={(e) => setRec({ every: Number(e.target.value) })}
            />
            <select
              aria-label="Unidade"
              value={rec.unit}
              onChange={(e) => setRec({ unit: e.target.value as RecurrenceUnit, anchorDay: undefined })}
            >
              {(Object.keys(UNIT_LABELS) as RecurrenceUnit[]).map((u) => (
                <option key={u} value={u}>
                  {rec.every === 1 ? UNIT_LABELS[u].one : UNIT_LABELS[u].many}
                </option>
              ))}
            </select>
          </div>
          <label className="ext-kanban-check">
            <input type="checkbox" checked={rec.skipPast} onChange={(e) => setRec({ skipPast: e.target.checked })} />
            Se a próxima data já tiver passado, pular para a próxima futura
          </label>
          <p className="hint-line muted">
            {rec.spawnedTaskId
              ? 'A próxima ocorrência desta tarefa já foi criada.'
              : draft.dueDate
                ? `Próxima data limite: ${br(preview!)} (contada a partir da data limite, não do dia em que concluir).`
                : `Sem data limite: a próxima será contada a partir do dia em que concluir (hoje seria ${br(preview!)}).`}
          </p>
          {!task && <p className="hint-line muted">A tarefa repetida leva tudo desta: cor, tags, itens, notificação e outras extensões.</p>}
        </>
      )}
    </div>
  );
}
