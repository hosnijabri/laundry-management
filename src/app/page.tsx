import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { homeFor } from "@/lib/permissions";

/** The shop's address is the customers' front door. Staff sign in at /login (their installed app opens there). */
export default async function Home() {
  const user = await getCurrentUser();
  redirect(user ? homeFor(user.role) : "/client");
}
