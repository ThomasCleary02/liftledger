"use client";

/**
 * Owner-only ops panel for Apple Health ingest. Not a product surface —
 * gated by NEXT_PUBLIC_ADMIN_EMAILS. Secret stays off-device (.ingest-secret).
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Copy, Check } from "lucide-react";
import { useAuth } from "../../../../providers/Auth";
import { isAdminEmail } from "../../../../lib/admin";
import { toast } from "../../../../lib/toast";
import { copyText, HEALTH_INGEST_URL } from "../../../../lib/healthSync";

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    const ok = await copyText(value);
    if (!ok) {
      toast.error("Could not copy");
      return;
    }
    setCopied(true);
    toast.success("Copied");
    window.setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="rounded-md border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
          <p className="mt-2 break-all font-mono text-sm text-gray-900">{value}</p>
        </div>
        <button
          type="button"
          onClick={() => void onCopy()}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm font-semibold text-gray-800"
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
  const isAdmin = isAdminEmail(user?.email);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!isAdmin) router.replace("/settings");
  }, [user, router, authLoading, isAdmin]);

  if (authLoading || !user || !isAdmin) {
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
            <p className="kicker mb-1">Owner</p>
            <h1 className="text-2xl font-semibold text-gray-900">Health ingest</h1>
            <p className="mt-1 text-sm text-gray-500">
              Admin-only. Shortcut wiring notes live in <code className="text-xs">docs/apple-health-sync.md</code>.
              Secret: <code className="text-xs">.ingest-secret</code> on the deploy machine.
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-lg space-y-4 px-4 py-6">
          <CopyRow label="Firebase user id" value={user.uid} />
          <CopyRow label="Ingest URL" value={HEALTH_INGEST_URL} />
        </div>
      </main>
    </div>
  );
}
