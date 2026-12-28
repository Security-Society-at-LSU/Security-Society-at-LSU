import Link from "next/link";
import { redirect } from "next/navigation";
import PageShell from "@/components/layout/PageShell";
import { ActionLink, Badge, Breadcrumbs, PageHeading } from "@/components/ui/primitives";
import { trainingAccess } from "../access";
import { getCatalog } from "../range";
import { statuses } from "../status";
import styles from "../training.module.css";

export const metadata = { title: "Team progress | Security Society at LSU", robots: { index: false } };

export default async function RosterPage() {
  const auth = await trainingAccess("/training/roster");
  if (!auth.instructor) redirect("/training");
  const [{ modules }, { data, error }] = await Promise.all([getCatalog(), auth.supabase.rpc("training_roster")]);
  if (error) throw new Error("Could not load the roster");
  const helpCount = (row) => Object.values(row.progress).filter((status) => status === "help").length;
  const rows = data.toSorted((a, b) => helpCount(b) - helpCount(a));
  return (
    <PageShell user={auth.user} profile={auth.profile} currentPath="/training/roster" wide>
      <Breadcrumbs items={[{ label: "Training", href: "/training" }, { label: "Team progress" }]} />
      <PageHeading eyebrow="Training / Instructors" title="Team progress"
        description="Self-reported results, not verified scores. Members who need help appear first. Select a module number to open the lesson.">
        {auth.membership === "manager" && <ActionLink href="/training/access" variant="secondary" prefetch={false}>Manage access →</ActionLink>}
      </PageHeading>
      <div className="lab-summary">
        <span>Members: <strong>{rows.length}</strong></span>
        <span>Need help: <strong>{rows.filter(helpCount).length}</strong></span>
        <span>Finished: <strong>{rows.filter((row) => modules.every(({ id }) => row.progress[id] === "passed")).length}</strong></span>
      </div>
      <div className={`lab-table-wrap ${styles.roster}`} tabIndex={0} role="region" aria-label="Module results">
        <table className="lab-table">
          <thead><tr><th scope="col">Member</th><th scope="col">Passed</th>
            {modules.map(({ id, title }) => <th key={id} scope="col"><Link href={`/training/${id}`} title={title} prefetch={false}>#{id} ↗</Link></th>)}
          </tr></thead>
          <tbody>{rows.map(({ user_id, username, progress }) => (
            <tr key={user_id}>
              <th scope="row">{username || `Member ${user_id.slice(0, 8)}`}</th>
              <td>{Object.values(progress).filter((s) => s === "passed").length} / {modules.length}</td>
              {modules.map(({ id }) => {
                const status = statuses[progress[id] || "new"];
                return <td key={id}>{progress[id] && progress[id] !== "new" ? <Badge tone={status.tone}>{status.label}</Badge> : <span className="lab-muted">Not started</span>}</td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </PageShell>
  );
}
