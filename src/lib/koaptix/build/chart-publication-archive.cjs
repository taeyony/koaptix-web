const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const read = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, name + ".json"), "utf8"));
const packetName = "independent_publication_postverification";

function chartBasis(app) {
  const data = path.join(app, "src/lib/koaptix/data");
  const history = read(data, "complex-history-reference-20261015"), updates = read(data, "complex-reference-updates");
  const { generationId, publicationVersion, snapshotDate } = history.source;
  assert(updates.generationId === generationId && updates.publicationVersion === publicationVersion &&
    updates.publicationDate === snapshotDate, "Chart packages have different publication bases");
  const amounts = {};
  for (const id of Object.keys({...history.series, ...updates.complexes})) {
    const amount = history.series[id]?.at(-1) ?? updates.complexes[id]?.segments.flat().find(p => p.date === snapshotDate)?.valueKrw;
    assert(Number.isSafeInteger(amount) && amount > 0, id + " missing chart publication basis");
    amounts[id] = amount;
  }
  return {generationId,publicationVersion,snapshotDate,amounts};
}

function fromVerifiedPublication(dir, basis) {
  const packetBytes = fs.readFileSync(path.join(dir, "build_packet.json"));
  const receiptBytes = fs.readFileSync(path.join(dir, packetName + ".json"));
  const packet = JSON.parse(packetBytes), receipt = JSON.parse(receiptBytes);
  const transition = read(dir, "observed_publication_transition_proof");
  const { pointer, event } = receipt;
  assert.equal(receipt.status, "PASS_EXACT_COMMITTED_PUBLICATION");
  assert(receipt.single_published_generation && receipt.all_official_rows_equal_accepted_stage && receipt.generation_manifests_verified);
  assert.equal(transition.generation_id, basis.generationId);
  assert.equal(transition.publish_execution_run_id,event.execution_run_id);
  assert.equal(transition.independent_verification.status,"PASS");
  assert.equal(transition.build_packet_sha256.toLowerCase(),digest(packetBytes.toString("utf8").trim()));
  assert.equal(packet.generation_id, basis.generationId);
  assert.equal(packet.generation_id, receipt.generation_id);
  assert.equal(packet.generation_id, pointer.active_generation_id);
  assert.equal(event.to_generation_id, pointer.active_generation_id);
  assert.equal(event.event_id, pointer.active_event_id);
  assert.equal(event.event_type, "PUBLISH");
  assert.equal(event.publication_version, pointer.publication_version);
  assert.equal(event.recorded_at, pointer.published_at);
  assert.equal(pointer.publication_version,basis.publicationVersion);
  const manifest = packet.service_universes.find(row => row.universe_code === "KOREA_ALL");
  const rows = packet.service_rows.filter(row => row.universe_code === "KOREA_ALL");
  assert.equal(manifest.snapshot_date,basis.snapshotDate);
  assert.equal(manifest.expected_row_count, rows.length);
  const issued = new Map(rows.map(row => [String(row.complex_id),row]));
  assert.equal(issued.size,rows.length);
  for (const [id,amount] of Object.entries(basis.amounts)) {
    assert.equal(issued.get(id)?.snapshot_date, basis.snapshotDate,id);
    assert.equal(issued.get(id)?.market_cap_krw,amount,id);
  }
  return {snapshotDate:basis.snapshotDate,generationId:basis.generationId,publicationVersion:basis.publicationVersion,
    publicationEventId:pointer.active_event_id,publishedAt:pointer.published_at,
    packetSha256:digest(packetBytes),receiptSha256:digest(receiptBytes),amounts:basis.amounts};
}

function findPublication(dir, generation, found) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    if (entry.isDirectory()) findPublication(path.join(dir,entry.name),generation,found);
    else if (entry.name === packetName+".json" && read(dir,packetName).generation_id === generation) found.push(dir);
  }
}

function prepare(app, packetDir, checkOnly=false) {
  const basis = chartBasis(app), data = path.join(app,"src/lib/koaptix/data");
  const dest = path.join(data,"retained-chart-publication.json");
  const current = fs.existsSync(dest) ? read(data,"retained-chart-publication") : null;
  if (!packetDir && current && current.snapshotDate===basis.snapshotDate && current.generationId===basis.generationId &&
      current.publicationVersion===basis.publicationVersion && /^[0-9a-f]{64}$/.test(current.receiptSha256) &&
      /^[0-9a-f]{64}$/.test(current.packetSha256) && Number.isFinite(Date.parse(current.publishedAt)) &&
      /^[0-9a-f-]{36}$/i.test(current.publicationEventId) && JSON.stringify(current.amounts)===JSON.stringify(basis.amounts)) return current;
  if (!packetDir) {
    const found = [];
    findPublication(path.join(app,"outputs"),basis.generationId,found);
    assert.equal(found.length,1,"Missing or ambiguous post-verified national publication for chart basis "+basis.generationId);
    packetDir=found[0];
  }
  const verified = fromVerifiedPublication(packetDir,basis);
  const bytes=JSON.stringify(verified)+"\n";
  if (checkOnly) assert.equal(fs.readFileSync(dest,"utf8"),bytes);
  else if (JSON.stringify(current)!==JSON.stringify(verified)) {
    const temporary=dest+"."+randomUUID()+".tmp";
    try { fs.writeFileSync(temporary,bytes); fs.renameSync(temporary,dest); }
    finally { if(fs.existsSync(temporary)) fs.unlinkSync(temporary); }
  }
  return verified;
}

module.exports={prepare};
