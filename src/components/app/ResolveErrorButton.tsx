"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** "Mark fixed" (or "Reopen") on one error in the operator's monitoring page. */
export function ResolveErrorButton({
  id,
  resolved,
}: {
  id: string;
  resolved: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function toggle() {
    setBusy(true);
    setFailed(false);
    const res = await fetch("/api/monitoring/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, resolved: !resolved }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) router.refresh();
    else setFailed(true);
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        className="app-button-secondary text-sm"
      >
        {busy ? "Saving…" : resolved ? "Reopen" : "Mark fixed"}
      </button>
      {failed && (
        <span className="text-xs text-red-700">Could not save. Try again.</span>
      )}
    </span>
  );
}
