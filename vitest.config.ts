import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: [
        'src/lib/acwr.ts',
        'src/lib/decide.ts',
        'src/lib/decoupling.ts',
        'src/lib/duplicates.ts',
        'src/lib/energy.ts',
        'src/lib/gap.ts',
        'src/lib/insight.ts',
        'src/lib/load.ts',
        'src/lib/math.ts',
        'src/lib/predict.ts',
        'src/lib/rpe.ts',
        'src/lib/series.ts',
        'src/lib/splits.ts',
        'src/lib/store.ts',
        'src/lib/validate.ts',
        'src/lib/zones.ts',
        'src/lib/format.ts',
        'src/lib/date.ts',
        'src/lib/parse/csv.ts',
        'src/lib/parse/fit.ts',
        'src/lib/parse/geo.ts',
        'src/lib/parse/gpx.ts',
        'src/lib/parse/tcx.ts',
        'src/lib/parse/normalize.ts',
      ],
      thresholds: {
        statements: 85,
        branches: 70,
        functions: 75,
        lines: 85,
      },
    },
  },
})
