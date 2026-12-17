import { respond } from "../../lib/koaptix/share/art";
export const runtime="nodejs";
export function GET(request:Request) {
  const q=new URL(request.url).searchParams;
  return respond(q.get("view")||"default",q.get("id")||"",q.get("mode")==="official",q.get("v")||"");
}
