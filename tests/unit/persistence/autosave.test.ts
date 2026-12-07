import { createAutosaver } from '../../../src/persistence/autosave';
import { StorageError, ConflictError } from '../../../src/persistence/db';

afterEach(() => vi.useRealTimers());

it('autosave : 800 ms après la dernière modification', async () => {
  vi.useFakeTimers();
  const save = vi.fn().mockResolvedValue(undefined);
  const a = createAutosaver(save);
  a.schedule(); expect(a.state()).toBe('dirty');
  vi.advanceTimersByTime(500); a.schedule(); vi.advanceTimersByTime(799);
  expect(save).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(save).toHaveBeenCalledTimes(1);
  expect(a.state()).toBe('saved');
});

it('save failure surfaces error state', async () => {
  vi.useFakeTimers();
  const a = createAutosaver(() => Promise.reject(new StorageError('quota')));
  a.schedule(); await vi.advanceTimersByTimeAsync(800);
  expect(a.state()).toBe('error');
});

it('conflit → état conflict ; flush enregistre immédiatement', async () => {
  const a = createAutosaver(() => Promise.reject(new ConflictError()));
  a.schedule(); await a.flush();
  expect(a.state()).toBe('conflict');
  const save = vi.fn().mockResolvedValue(undefined);
  const b = createAutosaver(save);
  b.schedule(); await b.flush();
  expect(save).toHaveBeenCalledTimes(1);
});
