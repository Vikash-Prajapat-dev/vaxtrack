// Every API route (except health and Auth.js) is built with apiRoute, which
// checks the role on the server before the handler runs.
import { Prisma, type Role } from "@prisma/client";
import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { clientIp } from "./audit";
import { currentUser, type CurrentUser } from "./current-user";
import { ApiError, type ErrorStatus } from "./errors";

export interface ApiContext {
  request: Request;
  user: CurrentUser;
  ip: string | null;
  params: Record<string, string>;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function errorResponse(status: ErrorStatus, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

/**
 * Blocks requests a browser sends from another site, including another app on
 * the same computer (which SameSite cookies do not stop).
 */
function isCrossOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false; // not sent by a browser page
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return !URL.canParse(origin) || new URL(origin).host !== host;
}

export async function readJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new ApiError(400, "BAD_REQUEST", "Send JSON");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "BAD_REQUEST", "The request body is not valid JSON");
  }
  return schema.parse(body);
}

export function apiRoute(
  roles: readonly Role[],
  handler: (context: ApiContext) => Promise<Response>,
) {
  return async (
    request: Request,
    route: { params: Promise<Record<string, string>> },
  ): Promise<Response> => {
    try {
      const user = await currentUser();
      if (!user) return errorResponse(401, "UNAUTHENTICATED", "Sign in to continue");
      if (!roles.includes(user.role)) {
        return errorResponse(403, "FORBIDDEN", "Your role does not allow this");
      }
      if (!SAFE_METHODS.has(request.method) && isCrossOrigin(request)) {
        return errorResponse(403, "FORBIDDEN", "Cross-site request refused");
      }
      return await handler({ request, user, ip: clientIp(request), params: await route.params });
    } catch (error) {
      if (error instanceof ApiError) return errorResponse(error.status, error.code, error.message);
      if (error instanceof ZodError) {
        const message = error.issues
          .map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message))
          .join("\n");
        return errorResponse(400, "VALIDATION", message);
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") return errorResponse(409, "CONFLICT", "That already exists");
        if (error.code === "P2025") return errorResponse(404, "NOT_FOUND", "Not found");
        if (error.code === "P2034") {
          return errorResponse(409, "CONFLICT", "Someone else saved at the same time. Try again.");
        }
      }
      throw error; // Next.js logs it and answers 500 without details
    }
  };
}
