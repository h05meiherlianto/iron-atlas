// Clearly labeled synthetic demo data so judges can see the full report
// before connecting an account. Never presented as real user data.

const TEMPLATES = [
  ['bench', 'Bench Press (Barbell)', 'chest', ['triceps', 'shoulders']],
  ['incline', 'Incline Dumbbell Press', 'chest', ['shoulders', 'triceps']],
  ['row', 'Bent Over Row (Barbell)', 'upper_back', ['lats', 'biceps']],
  ['pulldown', 'Lat Pulldown (Cable)', 'lats', ['biceps', 'upper_back']],
  ['ohp', 'Overhead Press (Barbell)', 'shoulders', ['triceps', 'traps']],
  ['curl', 'Bicep Curl (Dumbbell)', 'biceps', ['forearms']],
  ['pushdown', 'Triceps Pushdown (Cable)', 'triceps', []],
  ['squat', 'Squat (Barbell)', 'quadriceps', ['glutes', 'hamstrings']],
  ['rdl', 'Romanian Deadlift (Barbell)', 'hamstrings', ['glutes', 'lower_back']],
  ['legpress', 'Leg Press (Machine)', 'quadriceps', ['glutes']],
  ['calf', 'Standing Calf Raise (Machine)', 'calves', []],
  ['plank', 'Plank', 'abdominals', []],
];

export const demoTemplates = TEMPLATES.map(([id, title, primary, secondary]) => ({
  id, title, primary_muscle_group: primary, secondary_muscle_groups: secondary,
}));

const PLAN = [
  ['Push', [['bench', 80, 6], ['incline', 30, 10], ['ohp', 45, 8], ['pushdown', 35, 12]]],
  ['Pull', [['row', 70, 8], ['pulldown', 65, 10], ['curl', 16, 12]]],
  ['Legs', [['squat', 110, 5], ['rdl', 100, 8], ['legpress', 180, 10], ['calf', 90, 14]]],
  ['Upper', [['bench', 82.5, 5], ['row', 72.5, 8], ['ohp', 47.5, 7], ['curl', 17.5, 10], ['plank', 0, 1]]],
];

export function demoData(now = new Date()) {
  const workouts = [];
  let n = 0;
  for (let week = 11; week >= 0; week -= 1) {
    for (let d = 0; d < 4; d += 1) {
      if (week === 5 && d > 1) continue; // one lighter week
      const date = new Date(now.getTime() - (week * 7 + (6 - d * 2)) * 86400000);
      const [title, exercises] = PLAN[d];
      const progress = 1 + (11 - week) * 0.012;
      workouts.push({
        id: `demo-${n += 1}`,
        title: `${title} Day`,
        start_time: date.toISOString(),
        end_time: new Date(date.getTime() + 65 * 60000).toISOString(),
        exercises: exercises.map(([id, weight, reps]) => {
          const template = demoTemplates.find((t) => t.id === id);
          return {
            title: template.title,
            exercise_template_id: id,
            sets: Array.from({ length: 3 }, () => ({
              type: 'normal',
              weight_kg: weight ? Math.round(weight * progress * 2) / 2 : null,
              reps: id === 'plank' ? null : reps,
              duration_seconds: id === 'plank' ? 60 : null,
            })),
          };
        }),
      });
    }
  }
  const measurements = Array.from({ length: 12 }, (_, i) => ({
    date: new Date(now.getTime() - (11 - i) * 7 * 86400000).toISOString().slice(0, 10),
    weight_kg: Math.round((82.4 - i * 0.22) * 10) / 10,
    fat_percent: Math.round((19.5 - i * 0.18) * 10) / 10,
  }));
  return { workouts, templates: demoTemplates, measurements };
}
