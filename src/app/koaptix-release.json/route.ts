// Next emits this response when building. Every open tab reads the same static asset.
export const dynamic = "force-static";

export function GET() {
  return Response.json(
    { release: process.env.NEXT_PUBLIC_KOAPTIX_RELEASE ?? null },
    { headers: { "Cache-Control": "public, max-age=0, must-revalidate" } },
  );
}
