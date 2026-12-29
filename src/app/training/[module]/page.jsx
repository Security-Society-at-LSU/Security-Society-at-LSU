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
  const lesson = modules.find((item) => item.id === id);
  const index = modules.findIndex((item) => item.id === id);
  const next = isSetup ? modules[0] : modules[index + 1];
  const [source, progress] = await Promise.all(isSetup ? [setup, null] : [readRange(lesson.file), getProgress(auth)]);
  if (!source) throw new Error("Lesson unavailable");
  const title = isSetup ? "Set up your workstation" : lesson.title;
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
      <PageHeading eyebrow={isSetup ? "Windows x64 / First boot" : `Module ${id} / ${lesson.platform}`} title={title} />
      <div className={`lab-workspace ${styles.lesson}`}>
        <article className={styles.prose}>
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
        </article>
        <aside className="grid gap-4">
          {!isSetup && <Panel><ProgressForm key={id} id={id} status={progress[id] || "new"} /></Panel>}
          <nav className={styles.tools} aria-label="Module navigation">
            <Link href="/training" prefetch={false}>All modules <span aria-hidden="true">↑</span></Link>
            {!isSetup && <Link href="/training/setup" prefetch={false}>Setup guide <span aria-hidden="true">→</span></Link>}
            {next && <Link href={`/training/${next.id}`} prefetch={false}>Next: {next.title} <span aria-hidden="true">→</span></Link>}
          </nav>
        </aside>
      </div>
    </PageShell>
  );
}
