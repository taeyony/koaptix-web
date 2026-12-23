import { NextRequest, NextResponse } from "next/server";

// Only canonical views share an ISR entry. Preserve query order, repeated values,
// ranking redirects, comparison metadata and unsupported-area messages.
export function proxy(req: NextRequest) {
  const url = req.nextUrl.clone();
  if (![...url.searchParams.keys()].some(key => key !== "_rsc")) return NextResponse.next();
  url.pathname = "/request-view" + (url.pathname === "/" ? "/home" : url.pathname);
  return NextResponse.rewrite(url);
}
export const config = { matcher: ["/", "/ranking", "/map"] };
