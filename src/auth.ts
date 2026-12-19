import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import { clientIp } from "@/server/audit";
import { verifyLogin } from "@/server/login";

class LockedError extends CredentialsSignin {
  code = "locked";
}

export const { handlers, auth, signOut } = NextAuth({
  // Self-hosted: the app is reached by whatever LAN address the clinic uses.
  trustHost: true,
  session: { strategy: "jwt", maxAge: 12 * 60 * 60 },
  // A name of its own: cookies on one host are shared by every port.
  cookies: { sessionToken: { name: "vaxtrack.session-token" } },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: { phone: {}, password: {} },
      async authorize(credentials, request) {
        const { phone, password } = credentials;
        if (typeof phone !== "string" || typeof password !== "string") return null;
        const result = await verifyLogin(db, phone, password, clientIp(request));
        if (result.ok) return result.user;
        if (result.reason === "locked") throw new LockedError();
        return null;
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.tokenVersion = (user as { tokenVersion?: number }).tokenVersion;
      }
      return token;
    },
    // Only identity goes into the session. The role is read from the database
    // on every request (see server/current-user.ts).
    session({ session, token }) {
      return {
        expires: session.expires,
        user: { id: token.sub!, tokenVersion: token.tokenVersion as number },
      };
    },
  },
});
