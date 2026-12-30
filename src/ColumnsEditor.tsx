import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { ExtensionContext } from 'auctoritas';
import { COLUMN_NAME_MAX, COLUMNS_MAX, newColumnId, storeFor, useBoard, type Board } from './board';

/** Edição das colunas e das regras do quadro (usado no quadro e nas configurações). */
export function ColumnsEditor({ ctx }: { ctx: ExtensionContext }) {
  const board = useBoard(ctx);
  const store = storeFor(ctx);
  const [newName, setNewName] = useState('');
  const [names, setNames] = useState<Record<string, string>>({});

  const save = (patch: Partial<Board>) => store.save({ ...board, ...patch });

  const move = (i: number, dir: -1 | 1) => {
    const cols = [...board.columns];
    const j = i + dir;
    if (j < 0 || j >= cols.length) return;
    [cols[i], cols[j]] = [cols[j], cols[i]];
    save({ columns: cols });
  };

  const rename = (id: string, name: string) => {
    const clean = name.trim();
    setNames((n) => {
      const { [id]: _, ...rest } = n;
      return rest;
    });
    if (!clean) return;
    save({ columns: board.columns.map((c) => (c.id === id ? { ...c, name: clean } : c)) });
  };

  const remove = (id: string) => {
    if (board.columns.length <= 1) return;
    // Tarefas dessa coluna passam a aparecer na coluna inicial (ou de concluídas).
    save({ columns: board.columns.filter((c) => c.id !== id) });
  };

  const add = () => {
    const name = newName.trim();
    if (!name || board.columns.length >= COLUMNS_MAX) return;
    save({ columns: [...board.columns, { id: newColumnId(name, board), name }] });
    setNewName('');
  };

  return (
    <div className="ext-kanban-cols-editor">
      <ul>
        {board.columns.map((c, i) => (
          <li key={c.id}>
            <input
              aria-label={`Nome da coluna ${c.name}`}
              value={names[c.id] ?? c.name}
              maxLength={COLUMN_NAME_MAX}
              onChange={(e) => setNames((n) => ({ ...n, [c.id]: e.target.value }))}
              onBlur={(e) => rename(c.id, e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
            <button type="button" className="icon-btn small" aria-label="Mover coluna para antes" disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp size={16} />
            </button>
            <button
              type="button"
              className="icon-btn small"
              aria-label="Mover coluna para depois"
              disabled={i === board.columns.length - 1}
              onClick={() => move(i, 1)}
            >
              <ArrowDown size={16} />
            </button>
            <button
              type="button"
              className="icon-btn small"
              aria-label={`Excluir coluna ${c.name}`}
              disabled={board.columns.length <= 1}
              onClick={() => remove(c.id)}
            >
              <Trash2 size={16} />
            </button>
          </li>
        ))}
      </ul>
      {board.columns.length < COLUMNS_MAX && (
        <div className="ext-kanban-add-col">
          <input
            value={newName}
            maxLength={COLUMN_NAME_MAX}
            placeholder="Nova coluna"
            aria-label="Nome da nova coluna"
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
          />
          <button type="button" className="btn" onClick={add} disabled={!newName.trim()}>
            <Plus size={16} /> Adicionar
          </button>
        </div>
      )}

      <label className="field">
        <span>Coluna inicial das tarefas novas</span>
        <select value={board.initialColumnId} onChange={(e) => save({ initialColumnId: e.target.value })}>
          {board.columns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Coluna das concluídas</span>
        <select
          value={board.doneColumnId ?? ''}
          onChange={(e) => save({ doneColumnId: e.target.value || null })}
        >
          <option value="">Nenhuma (concluir não move a tarefa)</option>
          {board.columns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <small className="muted">Mover para ela conclui a tarefa; concluir a tarefa a move para ela.</small>
      </label>

      <label className="field">
        <span>Recorrência: gerar a próxima também ao entrar em</span>
        <select
          value={board.triggerColumnId ?? ''}
          onChange={(e) => save({ triggerColumnId: e.target.value || null })}
        >
          <option value="">Só quando a tarefa for concluída</option>
          {board.columns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
