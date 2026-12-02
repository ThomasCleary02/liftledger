"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Copy, Check } from "lucide-react";
import { useAuth } from "../../../../providers/Auth";
import { toast } from "../../../../lib/toast";
import { copyText, HEALTH_INGEST_URL } from "../../../../lib/healthSync";

function CopyRow({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    const ok = await copyText(value);
    if (!ok) {
      toast.error("Could not copy — select the text manually");
      return;
    }
    setCopied(true);
    toast.success("Copied");
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="rounded-md border border-gray-200 bg-white p-4 shadow-[0_1px_0_rgb(20_83_45/0.08)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
          <p
            className={`mt-2 break-all text-sm text-gray-900 ${mono ? "font-mono" : ""}`}
            data-testid={`health-sync-${label.toLowerCase().replace(/\s+/g, "-")}`}
          >
            {value}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void onCopy()}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-gray-800 hover:bg-gray-100"
          aria-label={`Copy ${label}`}
        >
          {copied ? <Check className="h-4 w-4 text-brand" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

export default function HealthSyncSettings() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (authLoading) return;
    if (!user) router.replace("/login");
  }, [user, router, authLoading]);

  if (authLoading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-gray-50">
      <header className="flex-shrink-0 border-b border-gray-200 bg-white">
        <div className="px-4 py-4 md:px-8">
          <div className="mx-auto max-w-lg">
            <button
              type="button"
              onClick={() => router.push("/settings")}
              className="mb-3 flex min-h-[44px] items-center gap-2 text-gray-600 hover:text-gray-900"
            >
              <ArrowLeft className="h-5 w-5" />
              <span className="text-sm font-semibold">Settings</span>
            </button>
            <p className="kicker mb-1">Settings</p>
            <h1 className="text-2xl font-semibold text-gray-900">Health sync</h1>
            <p className="mt-1 text-sm text-gray-500">
              Pull Apple Health workouts into LiftLedger with a Shortcut — no native app required.
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-lg space-y-6 px-4 py-6">
          <section className="space-y-3">
            <h2 className="kicker">Why</h2>
            <div className="rounded-md border border-gray-200 bg-white p-4 text-sm text-gray-700 shadow-[0_1px_0_rgb(20_83_45/0.08)]">
              <p>
                Apple Health is the hub for workouts from your Watch, iPhone, and third-party apps. A small
                Apple Shortcut reads recent Health workouts and POSTs them to LiftLedger so cardio lands on
                the right local days with accurate times — without typing them in by hand.
              </p>
              <p className="mt-3">
                Anything that writes workouts to Health can show up here (Apple Fitness, Watch outdoor walk/run,
                MapMyWalk, Strava, and similar). LiftLedger only needs the Health samples, not a partnership
                with each app.
              </p>
              <p className="mt-3">
                Bulk history from a CSV still uses <span className="font-semibold">Settings → Import</span>.
                Sync is for <span className="font-semibold">ongoing</span> workouts after that.
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="kicker">Your IDs</h2>
            <p className="text-sm text-gray-600">
              The Shortcut must send your Firebase user id so workouts attach to this account. Copy these into
              the Shortcut fields.
            </p>
            <CopyRow label="Firebase user id" value={user.uid} />
            <CopyRow label="Ingest URL" value={HEALTH_INGEST_URL} />
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <p className="font-semibold">Ingest secret</p>
              <p className="mt-1">
                Not shown here on purpose — anyone with the secret can write to your log. Use the value from
                the deploy machine file <code className="rounded bg-amber-100 px-1">.ingest-secret</code> (repo
                root, gitignored) as the Shortcut header{" "}
                <code className="rounded bg-amber-100 px-1">X-Ingest-Secret</code>.
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="kicker">Setup</h2>
            <ol className="list-decimal space-y-3 rounded-md border border-gray-200 bg-white p-4 pl-8 text-sm text-gray-700 shadow-[0_1px_0_rgb(20_83_45/0.08)]">
              <li>
                Make sure the apps you care about are allowed to write{" "}
                <span className="font-semibold">Workouts</span> to{" "}
                <span className="font-semibold">Apple Health</span> (Health → Sharing / each app’s Health
                settings).
              </li>
              <li>
                Open the <span className="font-semibold">Shortcuts</span> app → New Shortcut. Allow Health
                access for Workouts when asked.
              </li>
              <li>
                Add <span className="font-semibold">Find Health Samples</span> → Type: Workout. Include the
                activity types you log (Running, Walking, Hiking, …). Limit to the last{" "}
                <span className="font-semibold">2 days</span> so late Health writes still get picked up.
              </li>
              <li>
                For each sample, build a JSON object with:{" "}
                <code className="rounded bg-gray-100 px-1">externalId</code> (Health UUID),{" "}
                <code className="rounded bg-gray-100 px-1">date</code> (local{" "}
                <code className="rounded bg-gray-100 px-1">YYYY-MM-DD</code>),{" "}
                <code className="rounded bg-gray-100 px-1">activity</code>,{" "}
                <code className="rounded bg-gray-100 px-1">durationSeconds</code>,{" "}
                <code className="rounded bg-gray-100 px-1">distanceMiles</code>,{" "}
                <code className="rounded bg-gray-100 px-1">source</code>:{" "}
                <code className="rounded bg-gray-100 px-1">apple_health</code>.
              </li>
              <li>
                Wrap them as{" "}
                <code className="rounded bg-gray-100 px-1">{`{ "userId": "<your id>", "workouts": [ … ] }`}</code>{" "}
                using the user id above.
              </li>
              <li>
                Add <span className="font-semibold">Get Contents of URL</span>: method POST, URL = ingest URL
                above, headers <code className="rounded bg-gray-100 px-1">Content-Type: application/json</code>{" "}
                and <code className="rounded bg-gray-100 px-1">X-Ingest-Secret</code>, body = the JSON.
              </li>
              <li>
                Show a notification from the response (
                <code className="rounded bg-gray-100 px-1">imported</code> /{" "}
                <code className="rounded bg-gray-100 px-1">skippedDuplicates</code>).
              </li>
            </ol>
          </section>

          <section className="space-y-3">
            <h2 className="kicker">Schedule</h2>
            <div className="rounded-md border border-gray-200 bg-white p-4 text-sm text-gray-700 shadow-[0_1px_0_rgb(20_83_45/0.08)]">
              <p>
                Prefer a <span className="font-semibold">daily morning Personal Automation</span> that runs
                this Shortcut. Third-party apps often write to Health a bit after the workout ends, so
                workout-end triggers can miss them.
              </p>
              <p className="mt-3">
                Re-runs are safe: matching Health UUIDs are skipped. Runs and walks stay separate for PRs.
              </p>
            </div>
          </section>

          <section className="space-y-3 pb-8">
            <h2 className="kicker">Also</h2>
            <div className="rounded-md border border-gray-200 bg-white p-4 text-sm text-gray-700 shadow-[0_1px_0_rgb(20_83_45/0.08)]">
              <p>
                One-time history from a file: <span className="font-semibold">Settings → Import</span>{" "}
                (MapMyFitness, Strava, Garmin, Strong, Hevy, or a mapped spreadsheet). Use{" "}
                <span className="font-semibold">Replace existing cardio</span> if you want file times to
                overwrite older rounded entries.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
