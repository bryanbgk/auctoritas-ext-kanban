import { describe, expect, it } from 'vitest';
import meta from '../extension.json';
import { createTestEnv } from '../sdk/testing';
import { DEFAULT_BOARD, normalizeBoard, readData, statusOf, storeFor } from '../src/board';
import kanban from '../src/index';
import { addInterval, describeRecurrence, nextDueDate } from '../src/recurrence';

async function setup() {
  const env = createTestEnv();
  const ctx = await env.activate(kanban);
  return { env, ctx, board: () => storeFor(ctx).get() };
}

describe('manifesto', () => {
  it('extension.json é a fonte do manifesto', () => {
    expect(kanban.manifest).toMatchObject({ id: meta.id, version: meta.version, apiVersion: 1 });
    expect(meta.id).toBe('kanban');
  });
});

describe('recorrência: datas', () => {
  it('soma dias, semanas, meses e anos', () => {
    expect(addInterval('2027-01-30', 3, 'day')).toBe('2027-02-02');
    expect(addInterval('2027-01-30', 2, 'week')).toBe('2027-02-13');
    expect(addInterval('2027-01-31', 1, 'month')).toBe('2027-02-28');
    expect(addInterval('2027-02-28', 1, 'month', 31)).toBe('2027-03-31');
    expect(addInterval('2028-02-29', 1, 'year')).toBe('2029-02-28');
    expect(addInterval('2027-11-15', 3, 'month')).toBe('2028-02-15');
  });

  it('conta a partir da data limite, não da conclusão; pula datas passadas se configurado', () => {
    const mensal = { every: 1, unit: 'month' as const, skipPast: false };
    expect(nextDueDate('2027-01-10', mensal, '2027-01-15')).toBe('2027-02-10');
    expect(nextDueDate('2027-01-10', mensal, '2027-04-20')).toBe('2027-02-10');
    expect(nextDueDate('2027-01-10', { ...mensal, skipPast: true }, '2027-04-20')).toBe('2027-05-10');
  });

  it('descreve', () => {
    expect(describeRecurrence({ every: 1, unit: 'week' })).toBe('Toda semana');
    expect(describeRecurrence({ every: 3, unit: 'month' })).toBe('A cada 3 meses');
  });
});

describe('quadro', () => {
  it('normaliza configuração inválida', () => {
    expect(normalizeBoard(null)).toEqual(DEFAULT_BOARD);
    const b = normalizeBoard({ columns: [{ id: 'x', name: '  X ' }, { id: 'x', name: 'dup' }], initialColumnId: 'nao-existe', doneColumnId: 'x' });
    expect(b).toEqual({ columns: [{ id: 'x', name: 'X' }], initialColumnId: 'x', doneColumnId: 'x', triggerColumnId: null });
  });

  it('tarefa nova entra na coluna inicial configurada', async () => {
    const { env, ctx, board } = await setup();
    await storeFor(ctx).save({ ...board(), initialColumnId: 'fazendo' });
    const t = await env.createTask({ title: 'A' });
    await env.settle();
    expect(readData((await env.getTask(t.id))!).status).toBe('fazendo');
  });

  it('mover para a coluna de concluídas conclui, e concluir move para ela', async () => {
    const { env, ctx, board } = await setup();
    const a = await env.createTask({ title: 'A' });
    await env.settle();
    await ctx.tasks.setData(a.id, { status: 'concluido' });
    await env.settle();
    expect((await env.getTask(a.id))!.done).toBe(true);

    await ctx.tasks.setData(a.id, { status: 'fazendo' });
    await env.settle();
    expect((await env.getTask(a.id))!.done).toBe(false);

    await env.updateTask(a.id, { done: true });
    await env.settle();
    expect(statusOf((await env.getTask(a.id))!, board())).toBe('concluido');

    await env.updateTask(a.id, { done: false });
    await env.settle();
    expect(statusOf((await env.getTask(a.id))!, board())).toBe('a-fazer');
  });
});

describe('tarefas recorrentes', () => {
  it('ao concluir, cria UMA cópia completa com a próxima data limite', async () => {
    const { env, ctx } = await setup();
    const t = await env.createTask({
      title: 'Pagar aluguel',
      kind: 'checklist',
      items: [{ id: '', text: 'Pix', done: false }, { id: '', text: 'Comprovante', done: false }],
      dueDate: '2099-01-10',
      dueTime: '18:00',
      color: 'blue',
      tags: ['casa'],
      pinned: true,
      notification: { mode: 'custom', offsetMinutes: 1440 },
      ext: { prioridade: { nivel: 'alta' }, kanban: { recurrence: { every: 1, unit: 'month', skipPast: true } } },
    });
    await env.settle();
    await ctx.tasks.setData(t.id, { ...readData((await env.getTask(t.id))!), status: 'fazendo' });
    await env.settle();
    await env.updateTask(t.id, { items: (await env.getTask(t.id))!.items.map((i) => ({ ...i, done: true })) });
    await env.updateTask(t.id, { done: true });
    await env.settle();

    const all = await env.listTasks();
    expect(all).toHaveLength(2);
    const next = all.find((x) => x.id !== t.id)!;
    expect(next).toMatchObject({
      title: 'Pagar aluguel', kind: 'checklist', dueDate: '2099-02-10', dueTime: '18:00', color: 'blue',
      tags: ['casa'], pinned: true, done: false, notification: { mode: 'custom', offsetMinutes: 1440 },
    });
    expect(next.items.map((i) => [i.text, i.done])).toEqual([['Pix', false], ['Comprovante', false]]);
    expect(next.ext.prioridade).toEqual({ nivel: 'alta' });
    expect(readData(next)).toMatchObject({ status: 'a-fazer', recurrence: { every: 1, unit: 'month', anchorDay: 10 } });
    expect(readData(next).recurrence?.spawnedTaskId).toBeUndefined();

    await env.updateTask(t.id, { done: false });
    await env.settle();
    await env.updateTask(t.id, { done: true });
    await env.settle();
    expect(await env.listTasks()).toHaveLength(2);
    expect(readData((await env.getTask(t.id))!).recurrence?.spawnedTaskId).toBe(next.id);
  });

  it('a cópia também é recorrente (gera a seguinte ao ser concluída)', async () => {
    const { env } = await setup();
    const t = await env.createTask({
      title: 'Regar plantas', dueDate: '2099-03-01',
      ext: { kanban: { recurrence: { every: 3, unit: 'day', skipPast: true } } },
    });
    await env.settle();
    await env.updateTask(t.id, { done: true });
    await env.settle();
    const second = (await env.listTasks()).find((x) => !x.done)!;
    expect(second.dueDate).toBe('2099-03-04');
    await env.updateTask(second.id, { done: true });
    await env.settle();
    const third = (await env.listTasks()).find((x) => !x.done)!;
    expect(third.dueDate).toBe('2099-03-07');
  });

  it('coluna-gatilho configurada também gera a próxima', async () => {
    const { env, ctx, board } = await setup();
    await storeFor(ctx).save({ ...board(), triggerColumnId: 'fazendo' });
    const t = await env.createTask({
      title: 'Relatório semanal', dueDate: '2099-05-03',
      ext: { kanban: { recurrence: { every: 1, unit: 'week', skipPast: true } } },
    });
    await env.settle();
    await ctx.tasks.setData(t.id, { ...readData((await env.getTask(t.id))!), status: 'fazendo' });
    await env.settle();
    const all = await env.listTasks();
    expect(all).toHaveLength(2);
    expect(all.find((x) => x.id !== t.id)!.dueDate).toBe('2099-05-10');
    expect((await env.getTask(t.id))!.done).toBe(false);
  });

  it('mover para "Concluído" no quadro gera a próxima (uma vez só)', async () => {
    const { env, ctx } = await setup();
    const t = await env.createTask({
      title: 'Backup', dueDate: '2099-01-01',
      ext: { kanban: { recurrence: { every: 1, unit: 'year', skipPast: true } } },
    });
    await env.settle();
    await ctx.tasks.setData(t.id, { ...readData((await env.getTask(t.id))!), status: 'concluido' });
    await env.settle();
    const all = await env.listTasks();
    expect(all).toHaveLength(2);
    expect(all.find((x) => x.id !== t.id)!.dueDate).toBe('2100-01-01');
  });

  it('sem recorrência, concluir não cria nada', async () => {
    const { env } = await setup();
    const t = await env.createTask({ title: 'Única', dueDate: '2099-01-01' });
    await env.settle();
    await env.updateTask(t.id, { done: true });
    await env.settle();
    expect(await env.listTasks()).toHaveLength(1);
  });

  it('registra a tela, a seção do editor, o painel e os selos', async () => {
    const { env } = await setup();
    expect(env.contributions.views.map((v) => v.item.title)).toEqual(['Kanban']);
    expect(env.contributions.editorSections.map((s) => s.extensionId)).toEqual(['kanban']);
    expect(env.contributions.settingsSections.map((s) => s.extensionId)).toEqual(['kanban']);
    const t = await env.createTask({ title: 'R', dueDate: '2099-01-01', ext: { kanban: { status: 'fazendo', recurrence: { every: 2, unit: 'week', skipPast: true } } } });
    expect(env.badgesFor(t).map((b) => b.label)).toEqual(['Fazendo', 'A cada 2 semanas']);
  });
});
