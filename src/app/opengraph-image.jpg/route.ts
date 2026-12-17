import { NextResponse } from "next/server";
import { edition } from "../../lib/koaptix/share/cards";
export function GET(request:Request) {
  return NextResponse.redirect(new URL("/share-card?view=home&v="+edition, request.url));
}
