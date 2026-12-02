/** Public HTTPS ingest for Apple Shortcuts → days cardio. Secret stays off-device except in Shortcuts. */
export const HEALTH_INGEST_URL =
  "https://us-central1-lift-ledger-8f627.cloudfunctions.net/ingestAppleHealthWorkouts";

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    try {
      const el = document.createElement("textarea");
      el.value = value;
      el.setAttribute("readonly", "");
      el.style.position = "fixed";
      el.style.left = "-9999px";
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  }
}
