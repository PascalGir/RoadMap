import { useProjectStore } from '../../../src/state/store';
import { cmd } from '../../../src/state/commands';
import { newProject, newActivity, newGroup } from '../../../src/domain/model';

const s = () => useProjectStore.getState();
beforeEach(() => s().load(newProject('P')));

it('dispatch puis undo/redo', () => {
  s().dispatch(cmd.addItem(newActivity({ name: 'A' })));
  expect(s().project!.items).toHaveLength(1);
  expect(s().canUndo).toBe(true);
  s().undo();
  expect(s().project!.items).toHaveLength(0);
  expect(s().canRedo).toBe(true);
  s().redo();
  expect(s().project!.items[0].name).toBe('A');
});

it("limite l'historique à 200", () => {
  for (let i = 0; i < 205; i++) s().dispatch(cmd.renameProject('N' + i));
  for (let i = 0; i < 205; i++) s().undo();
  expect(s().project!.name).toBe('N4');
});

it('un nouveau dispatch vide la pile Rétablir', () => {
  s().dispatch(cmd.renameProject('A'));
  s().undo();
  s().dispatch(cmd.renameProject('B'));
  expect(s().canRedo).toBe(false);
});

it('refuse une dépendance circulaire sans rien modifier', () => {
  const a = newActivity({ name: 'A' }), b = newActivity({ name: 'B' });
  s().dispatch(cmd.addItem(a)); s().dispatch(cmd.addItem(b));
  s().dispatch(cmd.addDependency({ id: 'd1', fromId: a.id, toId: b.id, type: 'FS', origin: 'user' }));
  const rev = s().revision;
  expect(() => s().dispatch(cmd.addDependency({ id: 'd2', fromId: b.id, toId: a.id, type: 'FS', origin: 'user' }))).toThrow('boucle');
  expect(s().revision).toBe(rev);
  expect(s().project!.dependencies).toHaveLength(1);
});

it("refuse une commande qui casserait l'intégrité", () => {
  const a = newActivity({ name: 'A' });
  s().dispatch(cmd.addItem(a));
  expect(() => s().dispatch(cmd.updateItem(a.id, { phaseId: 'nope' }))).toThrow('phase inexistante');
  expect(s().project!.items[0]).not.toHaveProperty('phaseId');
});

it('deleteItems retire sous-activités et dépendances', () => {
  const a = newActivity({ name: 'A' }); const c = newActivity({ name: 'C', parentId: a.id }); const b = newActivity({ name: 'B' });
  [a, c, b].forEach(x => s().dispatch(cmd.addItem(x)));
  s().dispatch(cmd.addDependency({ id: 'd', fromId: a.id, toId: b.id, type: 'FS', origin: 'user' }));
  s().dispatch(cmd.deleteItems([a.id]));
  expect(s().project!.items.map(i => i.name)).toEqual(['B']);
  expect(s().project!.dependencies).toEqual([]);
});

it('deleteGroup déplace les éléments vers le groupe cible', () => {
  const p1 = newGroup('phase', 'P1', 0), p2 = newGroup('phase', 'P2', 1);
  s().dispatch(cmd.addGroup(p1)); s().dispatch(cmd.addGroup(p2));
  const a = newActivity({ name: 'A', phaseId: p1.id });
  s().dispatch(cmd.addItem(a));
  s().dispatch(cmd.deleteGroup(p1.id, p2.id));
  expect(s().project!.items[0].phaseId).toBe(p2.id);
  expect(s().project!.groups.map(g => g.name)).toEqual(['P2']);
});

it('duplicateItem place la copie juste après', () => {
  const a = newActivity({ name: 'A', order: 0 }), b = newActivity({ name: 'B', order: 1 });
  s().dispatch(cmd.addItem(a)); s().dispatch(cmd.addItem(b));
  s().dispatch(cmd.duplicateItem(a.id, 'copy'));
  const names = [...s().project!.items].sort((x, y) => x.order - y.order).map(i => i.name);
  expect(names).toEqual(['A', 'A (copie)', 'B']);
});

it('reorderItem change le groupe et la position', () => {
  const p1 = newGroup('phase', 'P1', 0);
  s().dispatch(cmd.addGroup(p1));
  const a = newActivity({ name: 'A', order: 0 }), b = newActivity({ name: 'B', order: 0, phaseId: p1.id });
  s().dispatch(cmd.addItem(a)); s().dispatch(cmd.addItem(b));
  s().dispatch(cmd.reorderItem(a.id, 'phase', p1.id, 0));
  const inP1 = s().project!.items.filter(i => i.phaseId === p1.id).sort((x, y) => x.order - y.order).map(i => i.name);
  expect(inP1).toEqual(['A', 'B']);
});
