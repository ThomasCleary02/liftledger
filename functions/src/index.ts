/**
 * HTTP ingest for Apple Shortcuts / MapMy→Health workouts.
 * Auth: shared secret (INGEST_SECRET). Writes cardio onto days/{userId}_{date}.
 */
import { initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import {
  mergeExercisesSkippingImportIds,
  normalizeHealthWorkout,
  type HealthWorkoutInput,
} from "../../packages/shared/integrations/healthIngest";

initializeApp();

const ingestSecret = defineSecret("INGEST_SECRET");

type IngestBody = {
  userId?: string;
  workouts?: HealthWorkoutInput[];
};

function readSecret(req: { get(name: string): string | undefined }): string | undefined {
  const header = req.get("x-ingest-secret") || req.get("authorization") || "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return header.trim() || undefined;
}

function cors(res: { set: (k: string, v: string) => void }) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Ingest-Secret");
}

export const ingestAppleHealthWorkouts = onRequest(
  {
    region: "us-central1",
    secrets: [ingestSecret],
    maxInstances: 4,
    // Shortcuts call this without Google auth; INGEST_SECRET is the gate.
    invoker: "public",
  },
  async (req, res) => {
    cors(res);
    if (req.method === "OPTIONS") {
      res.status(204).send("");
      return;
    }
    if (req.method !== "POST") {
      res.status(405).json({ error: "POST only" });
      return;
    }

    const expected = ingestSecret.value();
    const provided = readSecret(req);
    if (!expected || !provided || provided !== expected) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }

    const body = (req.body || {}) as IngestBody;
    const userId = (body.userId || "").trim();
    const workouts = Array.isArray(body.workouts) ? body.workouts : [];
    if (!userId) {
      res.status(400).json({ error: "userId required" });
      return;
    }
    if (workouts.length === 0) {
      res.status(400).json({ error: "workouts[] required" });
      return;
    }
    if (workouts.length > 50) {
      res.status(400).json({ error: "max 50 workouts per request" });
      return;
    }

    const db = getFirestore();
    let imported = 0;
    let skippedDuplicates = 0;
    const errors: string[] = [];
    const byDate = new Map<string, ReturnType<typeof normalizeHealthWorkout> & { ok: true }[]>();

    for (const raw of workouts) {
      const normalized = normalizeHealthWorkout({
        ...raw,
        source: raw.source || "apple_health",
      });
      if (!normalized.ok) {
        errors.push(normalized.error);
        continue;
      }
      const list = byDate.get(normalized.date) || [];
      list.push(normalized);
      byDate.set(normalized.date, list);
    }

    for (const [date, items] of byDate) {
      const dayId = `${userId}_${date}`;
      const ref = db.collection("days").doc(dayId);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const existing = snap.exists ? snap.data() : null;
        const currentExercises = Array.isArray(existing?.exercises) ? existing!.exercises : [];
        const incoming = items.map((item) => item.exercise);
        const merged = mergeExercisesSkippingImportIds(currentExercises, incoming);
        skippedDuplicates += merged.skippedDuplicates;
        imported += merged.added;
        if (merged.added === 0) return;

        const now = Timestamp.now();
        if (snap.exists) {
          tx.update(ref, {
            exercises: merged.exercises,
            isRestDay: false,
            updatedAt: now,
          });
        } else {
          tx.set(ref, {
            userId,
            date,
            isRestDay: false,
            exercises: merged.exercises,
            createdAt: now,
            updatedAt: now,
          });
        }
      });
    }

    res.status(200).json({
      imported,
      skippedDuplicates,
      errors: errors.length ? errors : undefined,
      ok: true,
    });
  }
);
