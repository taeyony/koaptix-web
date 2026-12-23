import { editionKey, renderStarted } from "../../lib/koaptix/isrEdition.server";
import MapPage from "./view";

export const dynamic = "force-static";
export const revalidate = false;
// ISR retains the complete page. Never reuse a previous publication's REST responses.
export const fetchCache = "force-no-store";
export { metadata } from "./view";
export default async function Page() {
  return <>
    <span hidden data-ko-edition={editionKey} data-ko-built={renderStarted()} />
    {await MapPage({})}
  </>;
}
