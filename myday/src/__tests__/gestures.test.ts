import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Sur Android, une distance positive ou nulle vers la gauche déclenche le glissement au premier
// mouvement du doigt et annule tous les appuis de la ligne (bug de la version 2.0.0).
test('le glissement d’une tâche laisse passer les appuis simples', () => {
  const source = readFileSync(join(__dirname, '../features/tasks/TaskRow.tsx'), 'utf8');
  const offset = Number(/dragOffsetFromRight=\{(-?\d+)\}/.exec(source)?.[1]);
  expect(offset).toBeLessThanOrEqual(-10);
});

// Sur Android, changer `zIndex` pendant un geste replace la vue et annule le toucher : le premier
// glissement d'un événement échouait toujours.
test('l’événement glissé passe devant les autres sans changer de zIndex sur Android', () => {
  for (const file of ['EventDrag.tsx', 'WeekTimeline.tsx']) {
    const source = readFileSync(join(__dirname, '../features/agenda', file), 'utf8');
    expect(source).toContain('&& IN_FRONT');
    expect(source).not.toMatch(/&& styles\.above/);
  }
});
