import { redirect } from "next/navigation";
import PageShell from "@/components/layout/PageShell";
import { ActionLink, Breadcrumbs, PageHeading } from "@/components/ui/primitives";
import { trainingAccess } from "../access";
import AccessList from "./AccessList";

export const metadata = { title: "Manage access | Security Society at LSU", robots: { index: false } };

export default async function AccessPage() {
  const auth = await trainingAccess("/training/access");
  if (auth.membership !== "manager") redirect("/training");
  const { data, error } = await auth.supabase.rpc("training_access_list");
  if (error) throw new Error("Could not load training access");
  return (
    <PageShell user={auth.user} profile={auth.profile} currentPath="/training/access">
      <Breadcrumbs items={[{ label: "Training", href: "/training" }, { label: "Manage access" }]} />
      <PageHeading eyebrow="Training / Managers" title="Manage access"
        description="Students can read lessons and report their own progress. Instructors can also see the team’s results. Only managers can change access.">
        <ActionLink href="/training/roster" variant="secondary" prefetch={false}>Team progress →</ActionLink>
      </PageHeading>
      <AccessList rows={data} />
    </PageShell>
  );
}
