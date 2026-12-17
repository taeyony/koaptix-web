import { NextResponse } from "next/server";
import { edition } from "../../../../lib/koaptix/share/cards";
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  return NextResponse.redirect(new URL("/share-card?"+new URLSearchParams({view:"complex",id,v:edition}), request.url));
}
