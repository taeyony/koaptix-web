// Materialize search names at build time so requests never decompress transaction histories.
const fs = require('node:fs');
const path = require('node:path');
const { gunzipSync } = require('node:zlib');
const { createHash, randomUUID } = require('node:crypto');
const dataDir = path.join(__dirname, '../data');
const read = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
const normalize = text => text.normalize('NFC').trim().replace(/\s+/g, ' ');
const nameKey = text => normalize(text).replace(/ /g, '').toLowerCase();
function buildFactsDirectory(base, shards, sources, idsWithoutSales, historicalOwners = new Set()) {
  const indexed = new Map();
  const districts = new Map();
  for (const [code, [, rows]] of Object.entries(base)) {
    for (const [id, locality, ...names] of rows) indexed.set(id, {code, locality, names});
  }
  for (const [code, prefix] of Object.entries(sources.districts)) {
    // If the same full district is assigned more than one code, do not infer one.
    districts.set(prefix, districts.has(prefix) ? null : code);
  }
  function locate(address) {
    const parts = normalize(address).split(' ');
    if (/^(?:산)?\d+(?:-\d+)?(?:번지)?$/.test(parts.at(-1))) parts.pop();
    for (let end = parts.length - 1; end >= 1; end--) {
      const prefix = parts.slice(0, end).join(' ');
      if (!districts.has(prefix)) continue;
      const code = districts.get(prefix);
      const locality = parts.slice(end);
      if (code === '36110' && locality[0] === '세종시') locality.shift();
      if (!code || !locality.length || !locality.every(s => /^[가-힣\d·.]+[읍면동리가]$/.test(s))) return null;
      return {code, locality:locality.join(' ')};
    }
    return null;
  }
  const extra = {};
  for (const [shardIndex, shard] of shards.entries()) {
    const records = JSON.parse(gunzipSync(Buffer.from(shard, 'base64')).toString('utf8'));
    for (const [key, record] of Object.entries(records)) {
      const id = Number(key);
      if (!Number.isSafeInteger(id) || id < 1 || String(id) !== key || id % shards.length !== shardIndex) {
        throw new Error('Invalid complex ID or transaction shard: ' + key);
      }
      if (!record.sales?.length && !historicalOwners.has(id)) continue;
      idsWithoutSales?.delete(id);
      const alias = sources.matchingNames[key];
      const profile = record.profile;
      const address = profile?.[1] || alias?.[0];
      if (!address || (!profile && !indexed.has(id))) continue;
      const location = locate(address);
      if (!location) continue;
      const known = indexed.get(id);
      if (known && (known.code !== location.code || known.locality !== location.locality)) continue;
      const seen = new Set((known?.names || []).map(nameKey));
      const names = [];
      const add = name => {
        if (!name?.trim() || seen.has(nameKey(name))) return;
        seen.add(nameKey(name));
        names.push(name.trim());
      };
      if (profile) add(profile[0]);
      if (alias && normalize(alias[0]) === normalize(address)) alias.slice(1).forEach(add);
      if (!names.length) continue;
      const label = base[location.code]?.[0] || sources.districts[location.code].split(' ').slice(1).join(' ') || sources.districts[location.code];
      const [, rows] = (extra[location.code] ||= [label, []]);
      rows.push([id, location.locality, ...names]);
    }
  }
  for (const [, rows] of Object.values(extra)) rows.sort((a,b) => a[0] - b[0]);
  return extra;
}
function writeIfChanged(target, data) {
  const content = JSON.stringify(data) + '\n';
  if (fs.existsSync(target) && fs.readFileSync(target,'utf8') === content) return;
  const staged = target + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(staged, content, {flag:'wx'});
    fs.renameSync(staged, target);
  } finally {
    if (fs.existsSync(staged)) fs.unlinkSync(staged);
  }
}
function refreshFactsSearchDirectory(dir = dataDir) {
  const base = read(dir, 'verified-localities.json');
  const idsWithoutSales = new Set(Object.values(base).flatMap(([, rows]) => rows.map(([id]) => id)));
  const archived = read(dir, 'verified-complex-facts.json');
  const autumn = read(dir, 'verified-autumn-sales.json');
  for (const shard of archived) {
    const records = JSON.parse(gunzipSync(Buffer.from(shard, 'base64')).toString('utf8'));
    for (const [key, profile] of Object.entries(records)) {
      if (profile[3].length) idsWithoutSales.delete(Number(key));
    }
  }
  const historicalOwners = new Set();
  const history = read(dir, 'verified-facts-history.json');
  const knownHistory = new Set(history.ids);
  for (const [index, shard] of autumn.entries()) {
    const eligible = Object.entries(JSON.parse(gunzipSync(Buffer.from(shard, 'base64'))))
      .filter(([id, row]) => row.profile && !row.sales.length && row.historyAsOf === history.asOf && knownHistory.has(Number(id)));
    if (!eligible.length) continue;
    const digest = createHash('sha256').update(archived[index]).update('.').update(shard).digest('hex');
    if (digest !== history.baseHashes[index]) continue;
    const supplements = JSON.parse(gunzipSync(Buffer.from(history.shards[index], 'base64')));
    for (const [id] of eligible) if (supplements[id]?.sales?.length) historicalOwners.add(Number(id));
  }
  const data = buildFactsDirectory(base, autumn,
    read(dir,'verified-facts-search-sources.json'), idsWithoutSales, historicalOwners);
  writeIfChanged(path.join(dir, 'verified-facts-search.json'), data);
  writeIfChanged(path.join(dir, 'verified-without-sales.json'), [...idsWithoutSales].sort((a,b) => a-b));
}
if (require.main === module) refreshFactsSearchDirectory();
module.exports = {buildFactsDirectory, refreshFactsSearchDirectory};
