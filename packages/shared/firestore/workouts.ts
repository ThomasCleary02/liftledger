/**
 * @deprecated LEGACY: Workouts collection is deprecated in favor of the days collection.
 * 
 * This service is now READ-ONLY. New writes should use the days collection via createDayService.
 * 
 * Migration status:
 * - Analytics now use days collection exclusively
 * - PR calculations use days collection
 * - All new workout logging should use days
 * 
 * This service is kept for:
 * - Reading historical workout data
 * - Backward compatibility with old workout routes
 * 
 * DO NOT create new workouts. Use days instead.
 */
import type { Firestore } from "firebase/firestore";
import type { Auth } from "firebase/auth";
import {
  Timestamp,
  collection,
  addDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
  orderBy,
  where,
  query,
  limit as limitFn,
  onSnapshot,
  Unsubscribe,
  QueryDocumentSnapshot,
  SnapshotOptions,
} from "firebase/firestore";
import type { ExerciseModality } from "./exercises";
import { type CardioActivityType, isCardioActivityType, inferCardioActivityType } from "../cardio";
export type { CardioActivityType } from "../cardio";

// --------- Types ---------
export interface StrengthSetEntry {
  reps: number;
  weight: number;
  warmup?: boolean;
}

export interface ListWorkoutsOptions {
  limit?: number;
  order?: "asc" | "desc";
}

export interface CardioEntry {
  duration: number; // stored in seconds
  distance?: number; // stored in miles
  steps?: number; // stair climber / Step Master step count
  pace?: number; // seconds per mile, when distance is present
  activityType?: CardioActivityType;
}

export interface CalisthenicsSetEntry {
  reps: number;
  duration?: number; // for holds like planks (seconds)
  addedWeight?: number; // extra load in lb
}

export interface Exercise {
  exerciseId?: string; // canonical id for analytics (e.g., "bench_press")
  name: string;        // display name (frozen at log time)
  modality: ExerciseModality; // CRITICAL: store this with each logged exercise
  importId?: string;
  supersetGroup?: number;
  
  // Only ONE of these should be populated based on modality:
  strengthSets?: StrengthSetEntry[];
  cardioData?: CardioEntry;
  calisthenicsSets?: CalisthenicsSetEntry[];
}

export interface Workout {
  id: string;
  date: Timestamp;
  exercises: Exercise[];
  ownerId: string;

  // Optional denormalized summaries for faster lists/analytics
  totalVolume?: number;        // sum(reps*weight) for strength exercises only
  totalReps?: number;          // sum(reps) for strength/calisthenics
  totalCardioDuration?: number; // sum of cardio durations
  exerciseIds?: string[];      // unique ids used in this workout
}

export interface NewWorkoutInput {
  date?: Date | Timestamp;
  exercises: Exercise[];
}

const COLLECTION = "workouts";

// Firestore doc shape (converter handles normalization/back-compat)
type WorkoutDoc = {
  date: Timestamp;
  exercises: any[];
  ownerId: string;
  totalVolume?: number;
  totalReps?: number;
  totalCardioDuration?: number;
  exerciseIds?: string[];
};

// --------- Normalization (backward compatible) ---------
/** Firestore rejects `undefined` anywhere in documents (including nested exercise fields). */
export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as T;
  }
  const out: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (nested === undefined) continue;
    out[key] = stripUndefinedDeep(nested);
  }
  return out as T;
}

function withExerciseMeta(base: Exercise, ex: any, idIn?: string): Exercise {
  const out: Exercise = { ...base };
  if (idIn) out.exerciseId = idIn;
  if (typeof ex?.importId === "string" && ex.importId) out.importId = ex.importId;
  if (typeof ex?.supersetGroup === "string" && ex.supersetGroup) out.supersetGroup = ex.supersetGroup;
  return out;
}

export function normalizeExercise(ex: any): Exercise {
  const nameIn = typeof ex?.name === "string" ? ex.name : "Exercise";
  const idIn = typeof ex?.exerciseId === "string" ? ex.exerciseId : undefined;
  let modalityIn: ExerciseModality | undefined =
    ex?.modality === "cardio" || ex?.modality === "calisthenics" || ex?.modality === "strength"
      ? ex.modality
      : undefined;
  // Legacy rows sometimes omit modality but still carry cardio/calisthenics payloads.
  if (!modalityIn) {
    if (ex?.cardioData) modalityIn = "cardio";
    else if (Array.isArray(ex?.calisthenicsSets) && ex.calisthenicsSets.length > 0) modalityIn = "calisthenics";
    else modalityIn = "strength";
  }

  // NEW: Handle modality-specific data
  if (modalityIn === "cardio") {
    // Cardio entry - new format
    const rawDuration = ex?.cardioData != null ? Number(ex.cardioData.duration) : NaN;
    if (ex?.cardioData && Number.isFinite(rawDuration) && rawDuration >= 0) {
      const rawDistance = ex.cardioData.distance != null ? Number(ex.cardioData.distance) : undefined;
      const rawSteps = ex.cardioData.steps != null ? Number(ex.cardioData.steps) : undefined;
      const rawPace = ex.cardioData.pace != null ? Number(ex.cardioData.pace) : undefined;
      const cardioData: Exercise["cardioData"] = {
        duration: rawDuration,
        activityType: isCardioActivityType(ex.cardioData.activityType)
          ? ex.cardioData.activityType
          : inferCardioActivityType(nameIn, idIn),
      };
      if (rawDistance != null && Number.isFinite(rawDistance) && rawDistance > 0) {
        cardioData!.distance = rawDistance;
      }
      if (rawSteps != null && Number.isFinite(rawSteps) && rawSteps > 0) {
        cardioData!.steps = Math.round(rawSteps);
      }
      if (rawPace != null && Number.isFinite(rawPace) && rawPace > 0) {
        cardioData!.pace = rawPace;
      }
      return withExerciseMeta({ name: nameIn, modality: "cardio", cardioData }, ex, idIn);
    }
    // Fallback cardio
    return withExerciseMeta({ name: nameIn, modality: "cardio", cardioData: { duration: 0 } }, ex, idIn);
  }

  if (modalityIn === "calisthenics") {
    // Calisthenics entry - new format
    if (Array.isArray(ex?.calisthenicsSets)) {
      return withExerciseMeta(
        {
          name: nameIn,
          modality: "calisthenics",
          calisthenicsSets: ex.calisthenicsSets
            .filter((s: any) => s && typeof s.reps === "number")
            .map((s: any) => {
              const setObj: { reps: number; duration?: number; addedWeight?: number } = { reps: s.reps };
              if (typeof s.duration === "number" && s.duration > 0) {
                setObj.duration = s.duration;
              }
              if (typeof s.addedWeight === "number" && s.addedWeight > 0) {
                setObj.addedWeight = s.addedWeight;
              }
              return setObj;
            }),
        },
        ex,
        idIn
      );
    }
    // Legacy: Convert sets to calisthenics (ignore weight)
    if (Array.isArray(ex?.sets)) {
      return withExerciseMeta(
        {
          name: nameIn,
          modality: "calisthenics",
          calisthenicsSets: ex.sets
            .filter((s: any) => s && typeof s.reps === "number")
            .map((s: any) => ({
              reps: s.reps,
              ...(s.duration ? { duration: s.duration } : {}),
              ...(s.addedWeight ? { addedWeight: s.addedWeight } : {}),
            })),
        },
        ex,
        idIn
      );
    }
    return withExerciseMeta({ name: nameIn, modality: "calisthenics", calisthenicsSets: [] }, ex, idIn);
  }

  // Strength (default) - check new format FIRST, then legacy formats
  // New format: strengthSets array
  if (Array.isArray(ex?.strengthSets)) {
    const sets = ex.strengthSets
      .filter((s: any) => s && typeof s.reps === "number" && typeof s.weight === "number")
      .map((s: any) => ({
        reps: s.reps,
        weight: s.weight,
        ...(s.warmup ? { warmup: true } : {}),
      }));
    return withExerciseMeta({ name: nameIn, modality: "strength", strengthSets: sets }, ex, idIn);
  }

  // Legacy: single set format (sets: number, reps: number, weight: number)
  if (typeof ex?.sets === "number" && typeof ex?.reps === "number" && typeof ex?.weight === "number") {
    return withExerciseMeta(
      {
        name: nameIn,
        modality: "strength",
        strengthSets: [{ reps: ex.reps, weight: ex.weight }],
      },
      ex,
      idIn
    );
  }

  // Legacy: array of sets
  if (Array.isArray(ex?.sets)) {
    const sets = ex.sets
      .filter((s: any) => s && typeof s.reps === "number" && typeof s.weight === "number")
      .map((s: any) => ({ reps: s.reps, weight: s.weight }));
    return withExerciseMeta({ name: nameIn, modality: "strength", strengthSets: sets }, ex, idIn);
  }

  // Fallback strength
  return withExerciseMeta({ name: nameIn, modality: "strength", strengthSets: [] }, ex, idIn);
}

/**
 * @deprecated LEGACY: Use createDayService instead.
 * 
 * This service is READ-ONLY. Do not create or update workouts.
 * All new data should be written to the days collection.
 */
export function createWorkoutService(db: Firestore, auth: Auth) {
  if (process.env.NODE_ENV !== "production") {
    console.warn(
      "[DEPRECATED] createWorkoutService is deprecated. Use createDayService instead. " +
      "Workouts collection is read-only. All new writes should use days collection."
    );
  }
  // --------- Converter ---------
  const converter = {
    toFirestore(data: WorkoutDoc) {
      return data;
    },
    fromFirestore(snap: QueryDocumentSnapshot, options: SnapshotOptions): WorkoutDoc {
      const data: any = snap.data(options);
      const normalizedExercises: Exercise[] = Array.isArray(data?.exercises)
        ? data.exercises.map((ex: any) => normalizeExercise(ex))
        : [];

      const totalVolume = computeVolumeFromExercises(normalizedExercises);
      const totalReps = computeRepsFromExercises(normalizedExercises);
      const totalCardioDuration = computeCardioDurationFromExercises(normalizedExercises);
      const exerciseIds = Array.from(
        new Set(normalizedExercises.map(e => e.exerciseId).filter(Boolean) as string[])
      );

      return {
        date: data?.date instanceof Timestamp ? data.date : Timestamp.now(),
        exercises: normalizedExercises,
        ownerId: typeof data?.ownerId === "string" ? data.ownerId : "",
        totalVolume,
        totalReps,
        totalCardioDuration,
        exerciseIds,
      };
    },
  };

  // --------- Collection refs ---------
  const workoutsCol = collection(db, COLLECTION).withConverter<WorkoutDoc>(converter);
  const workoutDoc = (id: string) => doc(db, COLLECTION, id).withConverter<WorkoutDoc>(converter);

  // --------- Helpers ---------
  function toTimestamp(input?: Date | Timestamp): Timestamp {
    if (!input) return Timestamp.now();
    return input instanceof Timestamp ? input : Timestamp.fromDate(input);
  }

  function computeVolumeFromExercises(exercises: Exercise[]): number {
    // Only calculate volume for strength exercises
    return exercises.reduce((sum, ex) => {
      if (ex.modality === "strength" && Array.isArray(ex.strengthSets)) {
        const exVol = ex.strengthSets.reduce((s, st) => s + (st.reps || 0) * (st.weight || 0), 0);
        return sum + exVol;
      }
      return sum;
    }, 0);
  }

  function computeRepsFromExercises(exercises: Exercise[]): number {
    // Count reps for strength and calisthenics
    return exercises.reduce((sum, ex) => {
      if (ex.modality === "strength" && Array.isArray(ex.strengthSets)) {
        const exReps = ex.strengthSets.reduce((s, st) => s + (st.reps || 0), 0);
        return sum + exReps;
      }
      if (ex.modality === "calisthenics" && Array.isArray(ex.calisthenicsSets)) {
        const exReps = ex.calisthenicsSets.reduce((s, st) => s + (st.reps || 0), 0);
        return sum + exReps;
      }
      return sum;
    }, 0);
  }

  function computeCardioDurationFromExercises(exercises: Exercise[]): number {
    return exercises.reduce((sum, ex) => {
      if (ex.modality === "cardio" && ex.cardioData) {
        return sum + (ex.cardioData.duration || 0);
      }
      return sum;
    }, 0);
  }

  function summarizeExercises(exercises: Exercise[]) {
    const totalVolume = computeVolumeFromExercises(exercises);
    const totalReps = computeRepsFromExercises(exercises);
    const totalCardioDuration = computeCardioDurationFromExercises(exercises);
    const exerciseIds = Array.from(new Set(exercises.map(e => e.exerciseId).filter(Boolean) as string[]));
    return { totalVolume, totalReps, totalCardioDuration, exerciseIds };
  }

  // --------- CRUD + Subscribe ---------
  return {
    /**
     * @deprecated LEGACY: Do not create new workouts. Use createDayService().createDay() instead.
     * This function is kept for backward compatibility only.
     */
    async createWorkout(input: NewWorkoutInput): Promise<Workout> {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          "[DEPRECATED] createWorkout is deprecated. Use createDayService().createDay() instead. " +
          "Workouts collection is read-only for new data."
        );
      }
      const uid = auth.currentUser?.uid;
      if (!uid) throw new Error("Not signed in");

      const exercises = (input.exercises || []).map(normalizeExercise);
      const { totalVolume, totalReps, totalCardioDuration, exerciseIds } = summarizeExercises(exercises);

      const payload: WorkoutDoc = {
        date: toTimestamp(input.date),
        exercises,
        ownerId: uid,
        totalVolume,
        totalReps,
        totalCardioDuration,
        exerciseIds,
      } as WorkoutDoc;

      const ref = await addDoc(workoutsCol, payload);
      const s = await getDoc(workoutDoc(ref.id));
      const d = s.data() ?? payload;
      return {
        id: ref.id,
        date: d.date,
        exercises: d.exercises as Exercise[],
        ownerId: d.ownerId,
        totalVolume: d.totalVolume,
        totalReps: d.totalReps,
        totalCardioDuration: d.totalCardioDuration,
        exerciseIds: d.exerciseIds
      };
    },

    /**
     * @deprecated LEGACY: Do not update workouts. Use createDayService().updateDay() instead.
     * This function is kept for backward compatibility only.
     */
    async updateWorkout(id: string, updates: Partial<Omit<Workout, "id">>): Promise<void> {
      if (process.env.NODE_ENV !== "production") {
        console.warn(
          "[DEPRECATED] updateWorkout is deprecated. Use createDayService().updateDay() instead. " +
          "Workouts collection is read-only for new data."
        );
      }
      const payload: Partial<WorkoutDoc> = {};
      if (updates.date) payload.date = toTimestamp(updates.date as any);
      if (updates.exercises) {
        const normalized = (updates.exercises as Exercise[]).map(normalizeExercise);
        const { totalVolume, totalReps, totalCardioDuration, exerciseIds } = summarizeExercises(normalized);
        payload.exercises = normalized as any[];
        payload.totalVolume = totalVolume;
        payload.totalReps = totalReps;
        payload.totalCardioDuration = totalCardioDuration;
        payload.exerciseIds = exerciseIds;
      }
      await updateDoc(workoutDoc(id), payload as WorkoutDoc);
    },

    async getWorkout(id: string): Promise<Workout | null> {
      const s = await getDoc(workoutDoc(id));
      if (!s.exists()) return null;
      const d = s.data()!;
      return {
        id: s.id,
        date: d.date,
        exercises: d.exercises as Exercise[],
        ownerId: d.ownerId,
        totalVolume: d.totalVolume,
        totalReps: d.totalReps,
        totalCardioDuration: d.totalCardioDuration,
        exerciseIds: d.exerciseIds
      };
    },

    async deleteWorkout(id: string): Promise<void> {
      await deleteDoc(workoutDoc(id));
    },

    async listWorkouts({ limit, order = "desc" }: ListWorkoutsOptions = {}): Promise<Workout[]> {
      const uid = auth.currentUser?.uid;
      if (!uid) return [];
      const constraints: any[] = [where("ownerId", "==", uid), orderBy("date", order)];
      if (limit && limit > 0) constraints.push(limitFn(limit));
      const q = query(workoutsCol, ...constraints);
      const res = await getDocs(q);
      return res.docs.map((d) => ({
        id: d.id,
        date: d.data().date,
        exercises: d.data().exercises as Exercise[],
        ownerId: d.data().ownerId,
        totalVolume: d.data().totalVolume,
        totalReps: d.data().totalReps,
        totalCardioDuration: d.data().totalCardioDuration,
        exerciseIds: d.data().exerciseIds,
      }));
    },

    subscribeToWorkouts(
      onChange: (workouts: Workout[]) => void,
      onError?: (err: Error) => void,
      options: Omit<ListWorkoutsOptions, "order"> & { order?: "asc" | "desc" } = {}
    ): Unsubscribe {
      const { limit, order = "desc" } = options;
      const uid = auth.currentUser?.uid;
      if (!uid) {
        onChange([]);
        return () => {};
      }
      const constraints: any[] = [where("ownerId", "==", uid), orderBy("date", order)];
      if (limit && limit > 0) constraints.push(limitFn(limit));
      const q = query(workoutsCol, ...constraints);
      return onSnapshot(
        q,
        (snapshot) => {
          onChange(
            snapshot.docs.map((d) => ({
              id: d.id,
              date: d.data().date,
              exercises: d.data().exercises as Exercise[],
              ownerId: d.data().ownerId,
              totalVolume: d.data().totalVolume,
              totalReps: d.data().totalReps,
              totalCardioDuration: d.data().totalCardioDuration,
              exerciseIds: d.data().exerciseIds,
            }))
          );
        },
        (e) => (onError ? onError(e as Error) : console.error("subscribeToWorkouts error:", e))
      );
    },

    computeWorkoutVolume(workout: Workout): number {
      return computeVolumeFromExercises(workout.exercises || []);
    },
  };
}