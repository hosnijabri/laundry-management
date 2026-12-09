import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/db";

declare module "next-auth" {
  interface User {
    tenantId?: string;
    role?: string;
    method?: "password" | "pin";
  }
  interface Session {
    user: { id: string; tenantId: string; role: string; name: string; method: "password" | "pin" };
  }
}

class LockedError extends CredentialsSignin {
  code = "locked";
}

// shortcut: in-memory PIN lockout per server instance; move to the DB/Redis when running several instances.
const failures = new Map<string, { count: number; until: number }>();
const MAX_FAILS = 5;
const LOCK_MS = 5 * 60_000;

function isLocked(key: string) {
  const f = failures.get(key);
  return !!f && f.count >= MAX_FAILS && f.until > Date.now();
}
function recordFailure(key: string) {
  const f = failures.get(key);
  const count = f && f.until > Date.now() ? f.count + 1 : 1;
  failures.set(key, { count, until: Date.now() + LOCK_MS });
}

const passwordSchema = z.object({ email: z.email().max(200), password: z.string().min(1).max(200) });
// The owner may also sign in with a PIN (shop's choice); managers use a password only. PIN sessions idle-lock and 5 wrong PINs lock the user.
export const PIN_LOGIN_ROLES = ["OWNER", "RECEPTION", "WORKER", "DRIVER"] as const;
const pinSchema = z.object({ userId: z.uuid(), pin: z.string().regex(/^\d{4}$/) });

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 12 * 3600 },
  pages: { signIn: "/login" },
  trustHost: true,
  providers: [
    Credentials({
      id: "password",
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = passwordSchema.safeParse(raw);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        if (isLocked(email)) throw new LockedError();
        const users = await prisma.user.findMany({
          where: { email, active: true, passwordHash: { not: null }, role: { in: ["OWNER", "MANAGER"] } },
        });
        for (const u of users) {
          if (await bcrypt.compare(parsed.data.password, u.passwordHash!)) {
            failures.delete(email);
            return { id: u.id, name: u.name, tenantId: u.tenantId, role: u.role, method: "password" };
          }
        }
        recordFailure(email);
        return null;
      },
    }),
    Credentials({
      id: "pin",
      credentials: { userId: {}, pin: {} },
      async authorize(raw) {
        const parsed = pinSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { userId, pin } = parsed.data;
        if (isLocked(userId)) throw new LockedError();
        const u = await prisma.user.findFirst({
          where: { id: userId, active: true, pinHash: { not: null }, role: { in: [...PIN_LOGIN_ROLES] } },
        });
        if (u && (await bcrypt.compare(pin, u.pinHash!))) {
          failures.delete(userId);
          return { id: u.id, name: u.name, tenantId: u.tenantId, role: u.role, method: "pin" };
        }
        recordFailure(userId);
        return null;
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        token.tid = user.tenantId;
        token.role = user.role;
        token.name = user.name;
        token.method = user.method;
      }
      return token;
    },
    session({ session, token }) {
      session.user = {
        ...session.user,
        id: token.uid as string,
        tenantId: token.tid as string,
        role: token.role as string,
        name: token.name as string,
        method: token.method as "password" | "pin",
      };
      return session;
    },
  },
});
