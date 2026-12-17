import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
const require=createRequire(import.meta.url);
const cache=new Map();
function load(file){
  if(cache.has(file))return cache.get(file);
  if(file.endsWith(".json")||file.endsWith(".cjs"))return require(file);
  if(fs.existsSync(file+"/index.ts"))return load(file+"/index");
  const filename=fs.existsSync(file+".ts")?file+".ts":file+".tsx";
  const module={exports:{}};
  cache.set(file,module.exports);
  const code=ts.transpileModule(fs.readFileSync(filename,"utf8"),{fileName:filename,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const dep=name=>name==="server-only"?{}:name.startsWith(".")?load(path.resolve(path.dirname(file),name)):require(name);
  new Function("module","exports","require",code)(module,module.exports,dep);
  return module.exports;
}
export const shared=load(fileURLToPath(new URL("../src/lib/koaptix/share/cards",import.meta.url)));
