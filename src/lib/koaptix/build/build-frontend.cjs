// Run before Next/Vercel enumerates public assets. The config also invokes
// this preflight when a hosting provider runs Next directly.
const {createHash,randomUUID} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

function checksum(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function ensureChartGate(app, freshBuild=false) {
  require('./weekly-edition.cjs')(app);
  const release = process.env.KOAPTIX_BUILD_UUID ??= randomUUID();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(release))
    throw Error('Invalid frontend build UUID');
  const artifact = path.join(app,'public','koaptix-chart-model-v1',release+'.json.gz');
  const priorSeal = process.env.KOAPTIX_CHART_BUILD_SEAL;
  if (!freshBuild && priorSeal?.startsWith(release+':') && fs.existsSync(artifact) &&
      priorSeal===release+':'+checksum(artifact)) return release;
  execFileSync(process.execPath,[path.join(app,'src/lib/koaptix/build/area-history-gate.mjs')],{cwd:app,stdio:'inherit'});
  execFileSync(process.execPath,[path.join(app,'src/lib/koaptix/build/area-history-review-gate.mjs')],{cwd:app,stdio:'inherit'});
  execFileSync(process.execPath,[path.join(app,'src/lib/koaptix/build/area-history-period-gate.mjs')],{cwd:app,stdio:'inherit'});
  execFileSync(process.execPath,[path.join(app,'src/lib/koaptix/build/chart-release-gate.cjs'),app,release],
    {cwd:app,stdio:'inherit'});
  // Next can reload the config in a new worker process. Its inherited seal is
  // usable only for these exact bytes in this exact build.
  process.env.KOAPTIX_CHART_BUILD_SEAL = release+':'+checksum(artifact);
  return release;
}

if (require.main===module) {
  const app=process.cwd();
  try {
    ensureChartGate(app,true);
    const next=require.resolve('next/dist/bin/next',{paths:[app]});
    execFileSync(process.execPath,[next,'build',...process.argv.slice(2)],{cwd:app,stdio:'inherit'});
  } catch (err) {
    console.error(err.message);
    process.exitCode=Number.isInteger(err.status) && err.status>0 ? err.status : 1;
  }
}

module.exports={ensureChartGate};
