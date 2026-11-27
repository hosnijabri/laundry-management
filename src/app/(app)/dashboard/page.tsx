import { requirePage } from "@/lib/session";
import { can } from "@/lib/permissions";
import { firstName } from "@/lib/format";
import { Dashboard } from "./dashboard";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const user = await requirePage("dashboard.view");
  return <Dashboard canResolve={can(user.role, "issue.resolve")} name={firstName(user.name)} shop={user.tenant.name} />;
}
