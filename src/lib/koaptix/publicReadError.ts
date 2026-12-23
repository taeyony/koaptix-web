// A failed public read is not evidence of an empty publication.
export class PublicReadUnavailable extends Error {}
export function unavailable(status: number | undefined) {
  return status === 0 || status === 502 || status === 503 || status === 504;
}
