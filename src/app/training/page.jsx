import Link from "next/link";
import PageShell from "@/components/layout/PageShell";
import { ActionLink, Badge, Breadcrumbs, Feedback, PageHeading, Panel } from "@/components/ui/primitives";
import { getProgress, trainingAccess } from "./access";
import { moduleIds } from "./catalog";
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
  const [{ modules, setup }, progress] = await Promise.all([getCatalog(), getProgress(auth)]);
  const unavailable = modules.length === 0;
  const missing = moduleIds.filter((id) => !modules.some((item) => item.id === id));
  const hasIntro = modules.some(({ id }) => id === "00");
  const passed = moduleIds.filter((id) => progress[id] === "passed").length;
  const allPassed = passed === moduleIds.length;
  const next = modules.find(({ id }) => progress[id] !== "passed");
  return (
    <PageShell user={user} profile={profile} currentPath="/training">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Training" }]} />
      <PageHeading eyebrow="SSL / Embedded security" title="eCTF practice range"
        description="Train for MITRE’s embedded CTF on two emulated boards. Start with C and the stack, then work up to a secure bootloader. No hardware required." />
      <div className={styles.hub}>
        <div className={styles.sidebar}>
          <Panel>
            <div className="lab-card-top">
              <h2 className="lab-eyebrow">Your progress</h2>
              <strong className="font-mono">{passed} / {moduleIds.length}</strong>
            </div>
            <progress aria-label="Modules passed" className="lab-progress my-4 h-2 w-full" value={passed} max={moduleIds.length} />
            <p className="lab-muted mb-5 text-sm">
              {next
                ? "Run the checks locally, then report your result on the lesson page."
                : allPassed
                  ? unavailable
                    ? "All modules passed. Lesson content is unavailable right now."
                    : "All modules passed. Revisit any lesson to practice again."
                  : unavailable
                    ? "Module lessons are unavailable right now. Try again later."
                    : "All available modules passed. Some modules are unavailable right now."}
            </p>
            {next ? (
              <ActionLink className="w-full" prefetch={false} href={`/training/${next.id}`}>
                {Object.keys(progress).length ? "Continue with" : "Start"} module {next.id} <span aria-hidden="true">→</span>
              </ActionLink>
            ) : modules.length > 0 && (
              <ActionLink className="w-full" prefetch={false} href={`/training/${modules[0].id}`}>
                Review modules <span aria-hidden="true">→</span>
              </ActionLink>
            )}
          </Panel>
          {setup && <Link className={styles.setup} href="/training/setup" prefetch={false}>
            <span className="lab-eyebrow">First time?</span>
            <span className="lab-card-top">Set up your workstation <span aria-hidden="true">→</span></span>
            <span className="lab-muted text-sm">Windows x64 · Python · Renode</span>
          </Link>}
          {instructor && <nav className={styles.tools} aria-label="Instructor tools">
            <h2 className="lab-eyebrow">Instructor tools</h2>
            <Link href="/training/roster" prefetch={false}>Team progress <span aria-hidden="true">→</span></Link>
            {membership === "manager" && <Link href="/training/access" prefetch={false}>Manage access <span aria-hidden="true">→</span></Link>}
          </nav>}
        </div>
        <div className={styles.main}>
          {hasIntro && progress["00"] !== "passed" && (
            <Panel as="section" aria-labelledby="new-to-c" className={styles.start}>
              <h2 id="new-to-c">New to C? Start here</h2>
              <p className="lab-muted">You don’t need to know C or what a stack pointer is. Do these three things before Module 01.</p>
              <ol>
                <li>Take the free <a href="https://kodewick.com/en/learn/c/" target="_blank" rel="noreferrer">Learn C course</a> in your browser. Do lessons 1–19, then <a href="https://kodewick.com/en/learn/c/structs/" target="_blank" rel="noreferrer">23</a>, <a href="https://kodewick.com/en/learn/c/struct-pointers/" target="_blank" rel="noreferrer">24</a> and <a href="https://kodewick.com/en/learn/c/bitwise/" target="_blank" rel="noreferrer">29</a>. About 5.5 hours, no account needed.</li>
                <li>Watch <a href="https://youtu.be/Ju4KivZIL1g" target="_blank" rel="noreferrer">Functions in C and the call stack</a>. 17 minutes, no board needed.</li>
                <li><Link href="/training/setup" prefetch={false}>Set up your workstation</Link>, then do <Link href="/training/00" prefetch={false}>Module 00</Link> and watch a stack pointer move on our emulated chip.</li>
              </ol>
              <p className="lab-muted">Prefer lectures? Watch Harvard’s CS50x weeks <a href="https://cs50.harvard.edu/x/weeks/1/" target="_blank" rel="noreferrer">1</a>, <a href="https://cs50.harvard.edu/x/weeks/2/" target="_blank" rel="noreferrer">2</a> and <a href="https://cs50.harvard.edu/x/weeks/4/" target="_blank" rel="noreferrer">4</a> instead of step 1. Already know C? Skip to step 3.</p>
            </Panel>
          )}
          {unavailable ? (
            <Panel as="section" aria-label="Training modules">
              <Feedback tone="error">Training modules are unavailable right now. Try again later or contact your training lead.</Feedback>
            </Panel>
          ) : <>
            {missing.length > 0 && (
              <Feedback tone="info">Some modules are unavailable right now. Available lessons are shown below.</Feedback>
            )}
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
          </>}
        </div>
      </div>
    </PageShell>
  );
}
