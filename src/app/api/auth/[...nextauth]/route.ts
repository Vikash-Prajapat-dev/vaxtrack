// Public by design: this is where people sign in and out.
import { NextRequest } from "next/server";
import { handlers } from "@/auth";

/**
 * Next.js reports the address it listens on (0.0.0.0) as the request's host, and
 * Auth.js builds its redirects from that. Use the address the browser asked for.
 */
function atBrowserAddress(request: NextRequest): NextRequest {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return request;
  const protocol =
    request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
  const path = request.nextUrl.pathname + request.nextUrl.search;
  return new NextRequest(new URL(path, `${protocol}://${host}`), request);
}

export const GET = (request: NextRequest) => handlers.GET(atBrowserAddress(request));
export const POST = (request: NextRequest) => handlers.POST(atBrowserAddress(request));
