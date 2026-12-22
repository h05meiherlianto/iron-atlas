// Iron Atlas analysis: pure functions over Hevy API shapes.
// Workout: { id, title, start_time, end_time, exercises: [{ title, exercise_template_id, sets: [{ type, weight_kg, reps, duration_seconds, distance_meters }] }] }
// Template: { id, title, primary_muscle_group, secondary_muscle_groups[] }
// Measurement: { date, weight_kg, fat_percent, ... }

export const MUSCLES = [
  'chest', 'lats', 'upper_back', 'traps', 'lower_back', 'shoulders',
  'biceps', 'triceps', 'forearms', 'abdominals', 'quadriceps',
  'hamstrings', 'glutes', 'calves', 'abductors', 'adductors', 'neck',
];

export const GROUPS = {
  Push: ['chest', 'shoulders', 'triceps'],
  Pull: ['lats', 'upper_back', 'traps', 'biceps', 'forearms'],
  Legs: ['quadriceps', 'hamstrings', 'glutes', 'calves', 'abductors', 'adductors'],
  Core: ['abdominals', 'lower_back'],
};

const DAY = 86400000;

function setVolume(set) {
  const w = Number(set.weight_kg) || 0;
  const r = Number(set.reps) || 0;
  return w * r;
}

function isWorkingSet(set) {
  return set.type !== 'warmup' && ((Number(set.reps) || 0) > 0 || (Number(set.duration_seconds) || 0) > 0);
}

export function analyze(workouts, templates, measurements, now = new Date()) {
  const templateById = new Map(templates.map((t) => [String(t.id), t]));
  const sorted = [...workouts]
    .filter((w) => w.start_time && !Number.isNaN(Date.parse(w.start_time)))
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time));

  const muscle = Object.fromEntries(MUSCLES.map((m) => [m, { sets: 0, volume: 0, sessions: 0, lastTrained: null }]));
  const exerciseStats = new Map();
  const dayKeys = new Set();
  let totalVolume = 0;
  let totalSets = 0;
  let totalReps = 0;

  const periodStart = now.getTime() - 28 * DAY;
  const priorStart = now.getTime() - 56 * DAY;
  const period = { workouts: 0, volume: 0, sets: 0 };
  const prior = { workouts: 0, volume: 0, sets: 0 };
  const weeklyVolume = Array.from({ length: 12 }, (_, i) => {
    const start = now.getTime() - (12 - i) * 7 * DAY;
    return { weekStart: new Date(start).toISOString().slice(0, 10), volume: 0, workouts: 0 };
  });

  for (const workout of sorted) {
    const t = Date.parse(workout.start_time);
    dayKeys.add(new Date(t).toISOString().slice(0, 10));
    const bucket = t >= periodStart ? period : t >= priorStart ? prior : null;
    if (bucket) bucket.workouts += 1;
    const weekIdx = Math.floor((t - (now.getTime() - 12 * 7 * DAY)) / (7 * DAY));
    if (weekIdx >= 0 && weekIdx < 12) weeklyVolume[weekIdx].workouts += 1;

    const musclesThisSession = new Set();
    for (const exercise of workout.exercises || []) {
      const template = templateById.get(String(exercise.exercise_template_id));
      const primary = template?.primary_muscle_group;
      const secondary = template?.secondary_muscle_groups || [];
      const title = exercise.title || template?.title || 'Exercise';
      let ex = exerciseStats.get(title);
      if (!ex) {
        ex = { title, sessions: 0, sets: 0, volume: 0, bestE1rm: 0, bestSet: null, lastTrained: null };
        exerciseStats.set(title, ex);
      }
      ex.sessions += 1;
      ex.lastTrained = workout.start_time;

      for (const set of exercise.sets || []) {
        if (!isWorkingSet(set)) continue;
        const volume = setVolume(set);
        totalVolume += volume;
        totalSets += 1;
        totalReps += Number(set.reps) || 0;
        ex.sets += 1;
        ex.volume += volume;
        if (bucket) { bucket.volume += volume; bucket.sets += 1; }
        if (weekIdx >= 0 && weekIdx < 12) weeklyVolume[weekIdx].volume += volume;

        const w = Number(set.weight_kg) || 0;
        const r = Number(set.reps) || 0;
        if (w > 0 && r > 0) {
          const e1rm = r === 1 ? w : w * (1 + r / 30);
          if (e1rm > ex.bestE1rm) {
            ex.bestE1rm = e1rm;
            ex.bestSet = { weightKg: w, reps: r, date: workout.start_time };
          }
        }

        if (primary && muscle[primary]) {
          muscle[primary].sets += 1;
          muscle[primary].volume += volume;
          musclesThisSession.add(primary);
        }
        for (const s of secondary) {
          if (muscle[s]) {
            muscle[s].sets += 0.5;
            muscle[s].volume += volume * 0.5;
            musclesThisSession.add(s);
          }
        }
      }
    }
    for (const m of musclesThisSession) {
      muscle[m].sessions += 1;
      muscle[m].lastTrained = workout.start_time;
    }
  }

  const maxSets = Math.max(1, ...Object.values(muscle).map((m) => m.sets));
  const muscles = MUSCLES.map((name) => ({
    name,
    sets: Math.round(muscle[name].sets * 10) / 10,
    volume: Math.round(muscle[name].volume),
    sessions: muscle[name].sessions,
    lastTrained: muscle[name].lastTrained,
    intensity: Math.round((muscle[name].sets / maxSets) * 100) / 100,
    setsPerWeek: Math.round((muscle[name].sets / Math.max(1, spanWeeks(sorted, now))) * 10) / 10,
  })).sort((a, b) => b.sets - a.sets);

  const groups = Object.entries(GROUPS).map(([name, members]) => {
    const sets = members.reduce((sum, m) => sum + (muscle[m]?.sets || 0), 0);
    const volume = members.reduce((sum, m) => sum + (muscle[m]?.volume || 0), 0);
    return { name, sets: Math.round(sets * 10) / 10, volume: Math.round(volume) };
  });
  const groupTotal = Math.max(1, groups.reduce((s, g) => s + g.sets, 0));
  for (const g of groups) g.share = Math.round((g.sets / groupTotal) * 100);

  const neglected = muscles.filter((m) => m.sets > 0).slice(-3).reverse();
  const untrained = muscles.filter((m) => m.sets === 0).map((m) => m.name);

  const streak = currentStreak(dayKeys, now);
  const consistency = consistencyScore(sorted, now);

  const measures = [...measurements]
    .filter((m) => m.date)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const weights = measures.filter((m) => Number(m.weight_kg) > 0);
  const body = {
    entries: measures.length,
    latestWeightKg: weights.length ? Number(weights[weights.length - 1].weight_kg) : null,
    weightChangeKg: weights.length > 1
      ? Math.round((Number(weights[weights.length - 1].weight_kg) - Number(weights[0].weight_kg)) * 10) / 10
      : null,
    series: weights.slice(-24).map((m) => ({ date: m.date, weightKg: Number(m.weight_kg) })),
  };

  const topExercises = [...exerciseStats.values()]
    .sort((a, b) => b.volume - a.volume)
    .slice(0, 6)
    .map((e) => ({ ...e, volume: Math.round(e.volume), bestE1rm: Math.round(e.bestE1rm * 10) / 10 }));

  return {
    generatedAt: now.toISOString(),
    totals: {
      workouts: sorted.length,
      volume: Math.round(totalVolume),
      sets: totalSets,
      reps: totalReps,
      firstWorkout: sorted[0]?.start_time || null,
      lastWorkout: sorted[sorted.length - 1]?.start_time || null,
    },
    period28: { ...period, volume: Math.round(period.volume) },
    prior28: { ...prior, volume: Math.round(prior.volume) },
    volumeChangePct: prior.volume > 0
      ? Math.round(((period.volume - prior.volume) / prior.volume) * 100)
      : null,
    muscles,
    groups,
    neglected,
    untrained,
    weeklyVolume: weeklyVolume.map((w) => ({ ...w, volume: Math.round(w.volume) })),
    streakDays: streak,
    consistency,
    body,
    topExercises,
    trainingDays: [...dayKeys].sort().slice(-84),
  };
}

function spanWeeks(sorted, now) {
  if (!sorted.length) return 1;
  const first = Date.parse(sorted[0].start_time);
  return Math.min(52, Math.max(1, (now.getTime() - first) / (7 * DAY)));
}

function currentStreak(dayKeys, now) {
  let streak = 0;
  const cursor = new Date(now);
  // Today not trained yet does not break the streak.
  if (!dayKeys.has(cursor.toISOString().slice(0, 10))) cursor.setTime(cursor.getTime() - DAY);
  while (dayKeys.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setTime(cursor.getTime() - DAY);
  }
  return streak;
}

function consistencyScore(sorted, now) {
  // Share of the last 8 weeks with at least two workouts.
  let activeWeeks = 0;
  for (let i = 0; i < 8; i += 1) {
    const end = now.getTime() - i * 7 * DAY;
    const start = end - 7 * DAY;
    const count = sorted.filter((w) => {
      const t = Date.parse(w.start_time);
      return t > start && t <= end;
    }).length;
    if (count >= 2) activeWeeks += 1;
  }
  return { activeWeeks, ofWeeks: 8, pct: Math.round((activeWeeks / 8) * 100) };
}
