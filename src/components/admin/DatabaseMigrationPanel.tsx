import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Database, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getFbAuth } from "@/lib/firebase";
import { DATABASE_DEFAULTS } from "@/lib/database-config";
import { copyFirebaseDatabasePage } from "@/lib/database.functions";
import { Panel } from "./ui";

export function DatabaseMigrationPanel() {
  const copyPage = useServerFn(copyFirebaseDatabasePage);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const copy = async () => {
    if (busy) return;
    setBusy(true);
    let copied = 0;
    try {
      for (const collection of ["user_roles", "luo_subscriptions", "media", "episodes"] as const) {
        let cursor = "";
        do {
          const token = await getFbAuth().currentUser?.getIdToken();
          if (!token) throw new Error("Please sign in as the site administrator.");
          setStatus(`${collection}: ${copied} records copied`);
          const result = await copyPage({ data: { collection, cursor, token } });
          copied += result.copied;
          cursor = result.cursor;
        } while (cursor);
      }
      setStatus(`${copied} records copied. Movie storage switched successfully; Firebase login is unchanged.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The copy stopped. Firebase originals are unchanged.");
    } finally { setBusy(false); }
  };
  return <Panel title="Movie database" action={<Button type="button" onClick={() => void copy()} disabled={busy}>
    {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Database className="size-4" />}
    {busy ? "Copying…" : "Copy Firebase records"}
  </Button>}>
    <p className="break-all text-sm">{DATABASE_DEFAULTS.url}</p>
    {status && <p role="status" className="mt-2 text-sm">{status}</p>}
  </Panel>;
}