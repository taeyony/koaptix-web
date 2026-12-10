import edition from "./data/eligible-edition.json";

export function searchEligibleEdition(query: string) {
  const terms = query.trim().toLocaleLowerCase("ko").split(/\s+/).filter(Boolean);
  if (terms.length === 1 && /^\d+$/.test(terms[0])) {
    return edition.rows.filter(row => row.id === terms[0]);
  }
  return edition.rows.filter(row => {
    const text = [row.name, row.district, row.dong].join(" ").toLocaleLowerCase("ko");
    return terms.every(term => text.includes(term));
  });
}

export const eligibleEditionDate = edition.date;
