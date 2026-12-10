export function searchEligibleEdition<T extends { id: string; name: string; district: string; dong: string }>(query: string, rows: T[]) {
  const terms = query.trim().toLocaleLowerCase("ko").split(/\s+/).filter(Boolean);
  if (terms.length === 1 && /^\d+$/.test(terms[0])) {
    return rows.filter(row => row.id === terms[0]);
  }
  return rows.filter(row => {
    const text = [row.name, row.district, row.dong].join(" ").toLocaleLowerCase("ko");
    return terms.every(term => text.includes(term));
  });
}

