"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "../../../../providers/Auth";
import { getAccountSummary } from "../../../../lib/firestore/account";
import { ArrowLeft, Check, ChevronRight, Copy } from "lucide-react";
import { logger } from "../../../../lib/logger";
import { toast } from "../../../../lib/toast";
import { copyText } from "../../../../lib/healthSync";

/**
 * Sign-in identity only. Photo and username live on Profile so friends see
 * one place to edit how you appear.
 */
export default function AccountSettings() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uidCopied, setUidCopied] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    void (async () => {
      try {
        const summary = await getAccountSummary();
        setUsername(summary.username);
      } catch (error) {
        logger.error("Error loading account", error);
      } finally {
        setLoading(false);
      }
    })();
  }, [user, router, authLoading]);

  if (authLoading) {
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
            <h1 className="text-2xl font-semibold text-gray-900">Sign-in</h1>
            <p className="mt-1 text-sm text-gray-500">Email for this login. Public name and photo are on Profile.</p>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-lg space-y-4 px-4 py-6">
          <section className="rounded-md border border-gray-200 bg-white p-5 shadow-[0_1px_0_rgb(20_83_45/0.08)]">
            <p className="kicker">Email</p>
            <p className="mt-3 font-mono text-base text-gray-900">{user?.email || "Not set"}</p>
            <p className="mt-1 text-xs text-gray-500">Tied to this login. Sign out or delete from Settings.</p>
          </section>

          {user?.uid ? (
            <section className="rounded-md border border-gray-200 bg-white p-5 shadow-[0_1px_0_rgb(20_83_45/0.08)]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="kicker">Firebase user id</p>
                  <p className="mt-3 break-all font-mono text-sm text-gray-900">{user.uid}</p>
                  <p className="mt-1 text-xs text-gray-500">
                    Needed for Apple Health sync. Full walkthrough: Settings → Health sync.
                  </p>
                </div>
                <button
                  type="button"
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-gray-800 hover:bg-gray-100"
                  onClick={async () => {
                    const ok = await copyText(user.uid);
                    if (!ok) {
                      toast.error("Could not copy");
                      return;
                    }
                    setUidCopied(true);
                    toast.success("Copied user id");
                    window.setTimeout(() => setUidCopied(false), 1500);
                  }}
                  aria-label="Copy Firebase user id"
                >
                  {uidCopied ? <Check className="h-4 w-4 text-brand" /> : <Copy className="h-4 w-4" />}
                  {uidCopied ? "Copied" : "Copy"}
                </button>
              </div>
            </section>
          ) : null}

          <Link
            href="/settings/health-sync"
            className="flex min-h-[52px] items-center justify-between gap-3 rounded-md border border-gray-200 bg-white px-4 py-3 shadow-[0_1px_0_rgb(20_83_45/0.08)] transition-colors hover:bg-gray-50"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900">Health sync tutorial</p>
              <p className="truncate text-xs text-gray-500">MapMyWalk → Apple Health → Shortcut → LiftLedger</p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
          </Link>

          <Link
            href="/profile"
            className="flex min-h-[52px] items-center justify-between gap-3 rounded-md border border-gray-200 bg-white px-4 py-3 shadow-[0_1px_0_rgb(20_83_45/0.08)] transition-colors hover:bg-gray-50"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900">Photo & username</p>
              <p className="truncate text-xs text-gray-500">
                {loading ? "…" : username ? `@${username.replace(/^@/, "")} on Profile` : "Edit on Profile"}
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
          </Link>
        </div>
      </main>
    </div>
  );
}
