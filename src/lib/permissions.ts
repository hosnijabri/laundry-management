// Spec §4 permission matrix. Enforced on the server in every action and route handler.
export type Role = "OWNER" | "MANAGER" | "RECEPTION" | "WORKER" | "DRIVER";

export type Action =
  | "order.create" // customers, orders, print, collect
  | "payment.take"
  | "price.override" // RECEPTION may do it only with a manager PIN (checked separately)
  | "garment.move" // move garments, report issues, add notes
  | "money.view"
  | "issue.resolve"
  | "dashboard.view"
  | "expenses.manage"
  | "cash.manage"
  | "settings.manage"
  | "history.revert"
  | "credit.grant"
  | "invoices.manage" // business clients' monthly invoices
  | "supplies.manage"
  | "delivery.manage" // request or cancel pickups and returns
  | "delivery.run" // see the delivery list and mark trips done // shop supplies stock (purchases also create expenses)
  | "team.view" // team leaderboard (points only); staff see it when the owner allows
  | "bonus.manage"; // game rules, activity feed, awarding bonuses

const MATRIX: Record<Action, Role[]> = {
  "order.create": ["OWNER", "MANAGER", "RECEPTION"],
  "payment.take": ["OWNER", "MANAGER", "RECEPTION"],
  "price.override": ["OWNER", "MANAGER"],
  "garment.move": ["OWNER", "MANAGER", "RECEPTION", "WORKER"],
  "money.view": ["OWNER", "MANAGER", "RECEPTION"],
  "issue.resolve": ["OWNER", "MANAGER"],
  "dashboard.view": ["OWNER", "MANAGER"],
  "expenses.manage": ["OWNER", "MANAGER"],
  "cash.manage": ["OWNER", "MANAGER", "RECEPTION"],
  "settings.manage": ["OWNER"],
  "history.revert": ["OWNER"],
  "credit.grant": ["OWNER"],
  "invoices.manage": ["OWNER", "MANAGER"],
  "supplies.manage": ["OWNER", "MANAGER"],
  "delivery.manage": ["OWNER", "MANAGER", "RECEPTION"],
  "delivery.run": ["OWNER", "MANAGER", "RECEPTION", "DRIVER"],
  "team.view": ["OWNER", "MANAGER", "RECEPTION", "WORKER", "DRIVER"],
  "bonus.manage": ["OWNER"],
};

export function can(role: Role | string, action: Action): boolean {
  return (MATRIX[action] as string[]).includes(role);
}

export function homeFor(role: Role | string): string {
  if (role === "WORKER") return "/workshop";
  if (role === "DRIVER") return "/deliveries";
  if (role === "RECEPTION") return "/reception";
  return "/dashboard";
}
