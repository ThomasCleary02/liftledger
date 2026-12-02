import type { Exercise, ImportedDay, LastImport } from "@liftledger/shared";
import { mergeExercisesSkippingImportIds } from "@liftledger/shared";
import { accountService } from "./firebase";
import { createDay, getDayByDate, updateDay } from "./firestore/days";

export type CommitMode = "merge" | "skipExisting";

export type CommitOptions = {
  mode?: CommitMode;
  /** Drop existing cardio on imported days and use the file’s cardio instead. */
  replaceCardio?: boolean;
};

export type CommitResult = {
  created: number;
  merged: number;
  skipped: number;
  skippedDuplicates: number;
  replacedCardio: number;
  importId: string;
  failed: number;
};

async function mapPool<T>(items: T[], concurrency: number, fn: (item: T) => Promise<void>): Promise<void> {
  let index = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++];
      await fn(current);
    }
  });
  await Promise.all(workers);
}

function tagExercises(exercises: Exercise[], importId: string): Exercise[] {
  // Keep stable MapMy/Health ids; only stamp batch id when missing.
  return exercises.map((exercise) => ({
    ...exercise,
    importId: exercise.importId || importId,
  }));
}

function resolveOptions(modeOrOptions: CommitMode | CommitOptions): Required<CommitOptions> {
  if (typeof modeOrOptions === "string") {
    return { mode: modeOrOptions, replaceCardio: false };
  }
  return {
    mode: modeOrOptions.mode || "merge",
    replaceCardio: Boolean(modeOrOptions.replaceCardio),
  };
}

export async function mergeExercisesOntoDay(date: string, exercises: Exercise[], notes?: string): Promise<void> {
  const existing = await getDayByDate(date);
  if (existing) {
    const { exercises: next } = mergeExercisesSkippingImportIds(existing.exercises, exercises);
    await updateDay(existing.id, {
      exercises: next,
      isRestDay: false,
      notes: [existing.notes, notes].filter(Boolean).join("\n") || undefined,
    });
    return;
  }
  await createDay({ date, isRestDay: false, exercises, notes });
}

export async function commitImportedDays(
  days: ImportedDay[],
  modeOrOptions: CommitMode | CommitOptions = "merge",
  onProgress?: (done: number, total: number) => void
): Promise<CommitResult> {
  const { mode, replaceCardio } = resolveOptions(modeOrOptions);
  const importId = `imp_${Date.now()}`;
  const result: CommitResult = {
    created: 0,
    merged: 0,
    skipped: 0,
    skippedDuplicates: 0,
    replacedCardio: 0,
    importId,
    failed: 0,
  };
  const dates: string[] = [];
  const createdDates: string[] = [];
  let done = 0;
  let firstError: unknown;
  await mapPool(days, 4, async (imported) => {
    try {
      const tagged = tagExercises(imported.exercises, importId);
      const existing = await getDayByDate(imported.date);
      if (existing) {
        if (mode === "skipExisting" && existing.exercises.length > 0) {
          result.skipped += 1;
        } else {
          const emptyShell = existing.exercises.length === 0;
          let exercises = existing.exercises;
          if (!imported.isRestDay) {
            const merged = mergeExercisesSkippingImportIds(existing.exercises, tagged, { replaceCardio });
            exercises = merged.exercises;
            result.skippedDuplicates += merged.skippedDuplicates;
            result.replacedCardio += merged.replacedCardio;
            if (merged.added === 0 && merged.replacedCardio === 0 && tagged.length > 0) {
              result.skipped += 1;
              done += 1;
              onProgress?.(done, days.length);
              return;
            }
          }
          const isRestDay = exercises.length === 0 ? existing.isRestDay || imported.isRestDay : false;
          const notes = [existing.notes, imported.notes].filter(Boolean).join("\n") || undefined;
          await updateDay(existing.id, { exercises, isRestDay, notes, importId });
          result.merged += 1;
          dates.push(imported.date);
          if (emptyShell) createdDates.push(imported.date);
        }
      } else {
        await createDay({
          date: imported.date,
          isRestDay: imported.isRestDay,
          exercises: tagged,
          notes: imported.notes,
          importId,
        });
        result.created += 1;
        dates.push(imported.date);
        createdDates.push(imported.date);
      }
    } catch (error) {
      result.failed += 1;
      if (!firstError) firstError = error;
    }
    done += 1;
    onProgress?.(done, days.length);
  });
  if (dates.length > 0) {
    const lastImport: LastImport = {
      id: importId,
      at: new Date().toISOString(),
      dates,
      createdDates,
    };
    await accountService.setLastImport(lastImport);
  }
  if (firstError) throw firstError;
  return result;
}
