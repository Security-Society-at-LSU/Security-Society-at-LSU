"use client";

import { useActionState, useState } from "react";
import { Button, Feedback } from "@/components/ui/primitives";
import { reportProgress } from "./actions";
import { statuses } from "./status";

export default function ProgressForm({ id, status }) {
  const [result, submit, pending] = useActionState(reportProgress, null);
  const [selected, setSelected] = useState(status);
  return (
    <form action={submit} onReset={(event) => event.preventDefault()} className="grid gap-3" aria-busy={pending}>
      <input type="hidden" name="module" value={id} />
      <label htmlFor="progress" className="lab-eyebrow">Your progress</label>
      <select id="progress" name="status" className="lab-input" value={selected}
        onChange={(event) => setSelected(event.target.value)} disabled={pending}>
        {Object.entries(statuses).map(([value, { label }]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>
      <Button disabled={pending}>{pending ? "Saving…" : "Save progress"}</Button>
      {result?.error && <Feedback tone="error">{result.error}</Feedback>}
      {result?.saved === selected && <p role="status">Saved: {statuses[result.saved].label}</p>}
      <p className="lab-muted text-sm">Self-reported. Choose “Need help” to flag this module for your instructors.</p>
    </form>
  );
}
