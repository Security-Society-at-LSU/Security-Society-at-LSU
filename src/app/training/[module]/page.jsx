import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import PageShell from "@/components/layout/PageShell";
import { ActionLink, Breadcrumbs, PageHeading, Panel } from "@/components/ui/primitives";
import { getProgress, trainingAccess } from "../access";
import { fileUrl, getCatalog, rangeUrl, readRange } from "../range";
import ProgressForm from "../ProgressForm";
import styles from "../training.module.css";

export const metadata = { title: "Lesson | Security Society at LSU", robots: { index: false } };

export default async function LessonPage({ params }) {
  const { module: id } = await params;
  const isSetup = id === "setup";
  if (!isSetup && !/^0[0-7]$/.test(id)) notFound();
  const auth = await trainingAccess(`/training/${id}`);
  const { modules, setup } = await getCatalog();
  const lesson = isSetup ? null : modules.find((item) => item.id === id);
  const next = isSetup ? modules[0] : modules.find((item) => item.id > id);
  let source = null;
  let progress = null;
  if (isSetup) {
    source = setup || null;
  } else if (lesson) {
    [source, progress] = await Promise.all([
      readRange(lesson.file).catch(() => null),
      getProgress(auth),
    ]);
  }
  const available = Boolean(source);
  const title = isSetup ? "Set up your workstation" : lesson?.title || "Lesson unavailable";
  const eyebrow = isSetup ? "Windows x64 / First boot" : lesson ? `Module ${id} / ${lesson.platform}` : `Module ${id}`;
  const components = {
    a({ href, children }) {
      const moduleLink = modules.find((item) => item.file === `training/${href}`);
      if (moduleLink) return <Link href={`/training/${moduleLink.id}`} prefetch={false}>{children}</Link>;
      if (href === "../README.md") return <Link href="/training/setup" prefetch={false}>{children}</Link>;
      const url = href?.startsWith("https://") ? href : `${fileUrl}/${href?.replace(/^\.\.\//, "")}`;
      return <a href={url} target="_blank" rel="noreferrer">{children}</a>;
    },
    table({ children }) {
      return <div className="lab-table-wrap"><table className="lab-table">{children}</table></div>;
    },
  };
  return (
    <PageShell user={auth.user} profile={auth.profile} currentPath={`/training/${id}`}>
      <Breadcrumbs items={[{ label: "Training", href: "/training" }, { label: isSetup ? "Setup" : `Module ${id}` }]} />
      <PageHeading eyebrow={eyebrow} title={title} />
      <div className={`lab-workspace ${styles.lesson}`}>
        <article className={styles.prose}>
          {available ? <>
            {isSetup ? <>
              <p>Open the private repository and use <strong>Code → Download ZIP</strong>. Extract it and open PowerShell in the folder containing <code>lab.py</code>. If GitHub shows a 404, ask your training lead for repository access.</p>
              <ActionLink href={rangeUrl} target="_blank" rel="noreferrer">Open private range ↗</ActionLink>
            </> : <>
              <p className="lab-muted">In the range folder, start the exercise. Edit the copy in <code>build/exercises/</code>, then run the local checks.</p>
              <pre><code>{`python lab.py start ${id}\npython lab.py hint ${id}\npython lab.py submit ${id}`}</code></pre>
            </>}
            <Markdown remarkPlugins={[remarkGfm]} components={components} skipHtml disallowedElements={["img"]}>
              {source.replace(/^# [^\n]*\n/, "")}
            </Markdown>
            <div className="lab-actions">
              <ActionLink href="/training" variant="secondary">All modules</ActionLink>
              {next && <ActionLink href={`/training/${next.id}`} prefetch={false}>Next: {next.title} →</ActionLink>}
            </div>
          </> : <Panel>
            <h2 className="lab-eyebrow">Unavailable</h2>
            <p className="lab-muted">
              {isSetup
                ? "The setup guide is unavailable right now. Try again later or contact your training lead."
                : "This lesson is unavailable right now. Try again later or continue with another module."}
            </p>
            <div className="lab-actions">
              <ActionLink href="/training">All modules</ActionLink>
              {next && <ActionLink href={`/training/${next.id}`} variant="secondary" prefetch={false}>Next: {next.title} →</ActionLink>}
            </div>
          </Panel>}
        </article>
        <aside className="grid gap-4">
          {available && !isSetup && <Panel><ProgressForm key={id} id={id} status={progress[id] || "new"} /></Panel>}
          {available && <nav className={styles.tools} aria-label="Module navigation">
            <Link href="/training" prefetch={false}>All modules <span aria-hidden="true">↑</span></Link>
            {!isSetup && setup && <Link href="/training/setup" prefetch={false}>Setup guide <span aria-hidden="true">→</span></Link>}
            {next && <Link href={`/training/${next.id}`} prefetch={false}>Next: {next.title} <span aria-hidden="true">→</span></Link>}
          </nav>}
        </aside>
      </div>
    </PageShell>
  );
}
