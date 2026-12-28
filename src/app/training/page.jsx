import Link from "next/link";
import PageShell from "@/components/layout/PageShell";
import { ActionLink, Badge, Breadcrumbs, PageHeading, Panel } from "@/components/ui/primitives";
import { getProgress, trainingAccess } from "./access";
import { getCatalog } from "./range";
import { statuses } from "./status";
import styles from "./training.module.css";

export const metadata = { title: "Training | Security Society at LSU", robots: { index: false } };

export default async function TrainingPage() {
  const auth = await trainingAccess();
  const { user, profile, membership, instructor } = auth;
  if (!membership) {
    return (
      <PageShell user={user} profile={profile} currentPath="/training">
        <PageHeading eyebrow="SSL / Training" title="Member access required."
          description="Ask your training lead to add your verified account email to the SSL roster. If you already have access, check that you signed in with the right account." />
        <div className="lab-actions">
          <ActionLink href="mailto:securitysocietylsu@protonmail.com?subject=SSL%20training%20access">Request access ↗</ActionLink>
          <ActionLink href="/account" variant="secondary">My account</ActionLink>
        </div>
      </PageShell>
    );
  }
  const [{ modules }, progress] = await Promise.all([getCatalog(), getProgress(auth)]);
  const passed = modules.filter(({ id }) => progress[id] === "passed").length;
  const next = modules.find(({ id }) => progress[id] !== "passed");
  return (
    <PageShell user={user} profile={profile} currentPath="/training">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Training" }]} />
      <PageHeading eyebrow="SSL / Embedded security" title="eCTF practice range"
        description="Train for MITRE’s embedded CTF on two emulated boards. Start with the first bytes the CPU reads and work up to a secure bootloader. No hardware required." />
      <div className={styles.hub}>
        <div className={styles.sidebar}>
          <Panel>
            <div className="lab-card-top">
              <h2 className="lab-eyebrow">Your progress</h2>
              <strong className="font-mono">{passed} / {modules.length}</strong>
            </div>
            <progress aria-label="Modules passed" className="lab-progress my-4 h-2 w-full" value={passed} max={modules.length} />
            <p className="lab-muted mb-5 text-sm">{next ? "Run the checks locally, then report your result on the lesson page." : "All modules passed. Revisit any lesson to practice again."}</p>
            <ActionLink className="w-full" prefetch={false} href={next ? `/training/${next.id}` : "/training/01"}>
              {next ? `${Object.keys(progress).length ? "Continue with" : "Start"} module ${next.id}` : "Review modules"} <span aria-hidden="true">→</span>
            </ActionLink>
          </Panel>
          <Link className={styles.setup} href="/training/setup" prefetch={false}>
            <span className="lab-eyebrow">First time?</span>
            <span className="lab-card-top">Set up your workstation <span aria-hidden="true">→</span></span>
            <span className="lab-muted text-sm">Windows x64 · Python · Renode</span>
          </Link>
          {instructor && <nav className={styles.tools} aria-label="Instructor tools">
            <h2 className="lab-eyebrow">Instructor tools</h2>
            <Link href="/training/roster" prefetch={false}>Team progress <span aria-hidden="true">→</span></Link>
            {membership === "manager" && <Link href="/training/access" prefetch={false}>Manage access <span aria-hidden="true">→</span></Link>}
          </nav>}
        </div>
        <section aria-label="Training modules" className={styles.modules}>
          {modules.map(({ id, title, goal }) => {
            const status = statuses[progress[id] || "new"];
            return <Link key={id} href={`/training/${id}`} prefetch={false} className={styles.row}>
              <span className={styles.number}>{id}</span>
              <div><h2>{title}</h2><p className="lab-muted">{goal}</p></div>
              <Badge tone={status.tone}>{status.label}</Badge>
              <span className={styles.arrow} aria-hidden="true">→</span>
            </Link>;
          })}
        </section>
      </div>
    </PageShell>
  );
}
