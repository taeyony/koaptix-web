import "server-only";
import publication from "./data/facts-national-publication.json";
import provincialPublication from "./data/directory-published-prices.json";
import { getSupplementalFactsReferences } from "./complexFacts.server";

type Reference = {date: string; value: number; earlier?: Record<string, number>};
type PublicFacts = {rank: number; reference?: Reference};
const published: Record<string, PublicFacts> = publication.rows;
let byDate: Map<string, Map<string, number | null>> | undefined;

function references() {
  if (byDate) return byDate;
  const days = new Map<string, Map<string, number | null>>();
  function add(id: string, date: string, value: number) {
    if (!Number.isSafeInteger(value) || value <= 0) return;
    let values = days.get(date);
    if (!values) days.set(date, values = new Map());
    // Two sources disagreeing for the same complex and day cannot produce a sortable price.
    const prior = values.get(id);
    values.set(id, prior === undefined || prior === value ? value : null);
  }
  for (const [id, {reference}] of Object.entries(published)) {
    if (!reference) continue;
    add(id, reference.date, reference.value);
    for (const [date, value] of Object.entries(reference.earlier ?? {})) add(id, date, value);
  }
  for (const [id, [date, value]] of getSupplementalFactsReferences()) add(id, date, value);
  if (provincialPublication.generationId === publication.generationId && provincialPublication.eventId === publication.publicationEventId) {
    for (const [day, rows] of Object.entries(provincialPublication.byDate)) {
      for (const [id, value] of Object.entries(rows)) add(id, "published:" + day, value);
    }
  }
  byDate = days;
  return days;
}

export function referenceDates(): string[] {
  const dates = [...references().keys()];
  return [...dates.filter(day => !day.startsWith("published:")).sort().reverse(),
    ...dates.filter(day => day.startsWith("published:")).sort().reverse()];
}

export function directoryReferenceCap(id: string, asOf: string): number | null {
  return references().get(asOf)?.get(id) ?? null;
}
