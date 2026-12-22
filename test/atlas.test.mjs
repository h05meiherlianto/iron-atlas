import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../lib/atlas.mjs';
import { demoData } from '../lib/demo.mjs';

const now = new Date('2026-12-21T12:00:00Z');

test('demo data produces a full atlas', () => {
  const { workouts, templates, measurements } = demoData(now);
  const atlas = analyze(workouts, templates, measurements, now);
  assert.ok(atlas.totals.workouts > 40);
  assert.ok(atlas.totals.volume > 0);
  assert.equal(atlas.groups.length, 4);
  assert.equal(atlas.weeklyVolume.length, 12);
  const chest = atlas.muscles.find((m) => m.name === 'chest');
  assert.ok(chest.sets > 0 && chest.intensity > 0);
  assert.ok(atlas.body.latestWeightKg > 0);
  assert.ok(atlas.topExercises[0].bestE1rm > 0);
});

test('warmup sets and empty history are handled', () => {
  const atlas = analyze([], [], [], now);
  assert.equal(atlas.totals.workouts, 0);
  assert.equal(atlas.volumeChangePct, null);
  const warmupOnly = analyze([{
    id: 'w1', title: 'Test', start_time: now.toISOString(),
    exercises: [{ title: 'Bench', exercise_template_id: 'b', sets: [{ type: 'warmup', weight_kg: 40, reps: 10 }] }],
  }], [{ id: 'b', title: 'Bench', primary_muscle_group: 'chest', secondary_muscle_groups: [] }], [], now);
  assert.equal(warmupOnly.totals.sets, 0);
  assert.equal(warmupOnly.totals.volume, 0);
});

test('secondary muscles get half credit', () => {
  const atlas = analyze([{
    id: 'w1', title: 'Test', start_time: now.toISOString(),
    exercises: [{ title: 'Bench', exercise_template_id: 'b', sets: [{ type: 'normal', weight_kg: 100, reps: 5 }] }],
  }], [{ id: 'b', title: 'Bench', primary_muscle_group: 'chest', secondary_muscle_groups: ['triceps'] }], [], now);
  assert.equal(atlas.muscles.find((m) => m.name === 'chest').sets, 1);
  assert.equal(atlas.muscles.find((m) => m.name === 'triceps').sets, 0.5);
});
