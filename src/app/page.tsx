import { share } from "../lib/koaptix/share/cards";
import { readHomeMapEdition } from "../lib/koaptix/homeMapEdition.server";
import { HomeV2Terminal } from "../components/home/v2/HomeV2Terminal";
import {
  getUniverseLabel,
  resolveUniverseRequest,
} from "../lib/koaptix/universes";
export const dynamic = "force-dynamic";
export const revalidate = 0;

type SearchParamValue = string | string[] | undefined;
type SearchParamsShape = Record<string, SearchParamValue>;

function pickSingleParam(value: SearchParamValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function resolveSearchParams(
  input: Promise<SearchParamsShape> | undefined,
): Promise<SearchParamsShape | undefined> {
  return input ? await input : undefined;
}

function getUniverseResolutionLabel(
  resolution: ReturnType<typeof resolveUniverseRequest>,
) {
  return resolution.registryItem?.label ?? resolution.requestedUniverseCode;
}

export default async function Home({
  searchParams,
}: {
  searchParams?: Promise<SearchParamsShape>;
}) {
  const resolvedSearchParams = await resolveSearchParams(searchParams);

  const rawUniverseParam = pickSingleParam(resolvedSearchParams?.universe);
  const universeResolution = resolveUniverseRequest(rawUniverseParam, {
    capability: "home",
  });
  const universeCode = universeResolution.requestedUniverseCode;
  const universeUnavailable = universeResolution.universeUnavailable;
  const universeLabel = getUniverseResolutionLabel(universeResolution);

  const mapEdition = universeUnavailable ? null : await readHomeMapEdition(universeCode);

  return (
    <HomeV2Terminal
      edition={mapEdition}
      universeCode={universeCode}
      universeLabel={universeLabel}
      universeUnavailable={universeUnavailable}
    />
  );
}

export const metadata=share("home","/");
