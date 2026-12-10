"""Build the local chart update after a successful publication. No database or network access."""
import argparse
import base64
import gzip
import hashlib
import json
import os
from datetime import date
from pathlib import Path
import tempfile

def load(p):
    with (gzip.open if p.suffix==".gz" else open)(p,"rt",encoding="utf-8-sig") as f:
        return json.load(f)

def sha(p):
    with p.open("rb") as stream:
        return hashlib.file_digest(stream,"sha256").hexdigest()

def append(folder,proofs,rows,roots,expected,home,previous,domains):
    report=load(roots)
    if report["status"]!="PASS" or len(report["raw"]["rows"])!=1:raise ValueError("post-publication verification required")
    obs=report["raw"]["rows"][0]; digests=load(expected)
    if len(digests)!=7 or obs["observed_roots"]!=digests:raise ValueError("seven publication roots differ")
    current=load(home);g=obs["active_generation_id"];cutoff=current["snapshot_date"]
    if not current["passed"] or current["generation_id"]!=g or current["publication_event_id"]!=obs["active_event_id"] or current["publication_version"]!=obs["publication_version"]:raise ValueError("publication identity")
    export=load(rows); national=export["v_koaptix_latest_board_read_model_published"]
    prices={}; ranks=[]; limited=[]
    for r in national:
        if r["universe_code"]!="KOREA_ALL":continue
        if r["generation_id"]!=g or r["snapshot_date"]!=cutoff or r["publication_event_id"]!=obs["active_event_id"] or r["publication_version"]!=obs["publication_version"]:raise ValueError("mixed board")
        i=str(r["complex_id"]);price=int(r["market_cap_krw"])
        if i in prices or price<=0:raise ValueError("national board price or ID")
        prices[i]=price;ranks.append(int(r["rank_all"]))
        if r.get("valuation_source")=="LIMITED_H4":limited.append(i)
    observed={i:p["price"] for i,p in load(proofs).items() if p["classification"]=="Q"}
    if observed!=prices or sorted(ranks)!=list(range(1,len(prices)+1)) or len(prices)!=int(current["publishedCount"]) or sum(prices.values())!=int(current["publishedTotalKrw"]):raise ValueError("published prices and intake differ")
    pack=load(folder/"area-history-v2.json");raw=gzip.decompress(base64.b64decode(pack["gzip"]))
    if hashlib.sha256(raw).hexdigest()!=pack["sha256"]:raise ValueError("base series hash")
    base=json.loads(raw);store=folder/"area-history-weekly.json"
    ledger=load(domains)
    scope={i:hashlib.sha256(json.dumps(ledger[i]["ledgers"],sort_keys=True,separators=(",",":")).encode()).hexdigest() for i in prices}
    source=hashlib.sha256("|".join(sha(p) for p in (proofs,rows,roots,expected,home,domains)).encode()).hexdigest()
    new={"date":cutoff,"generation":g,"parent":previous,"source":source,"prices":prices,"stock":scope,"limited":sorted(limited)}
    lock=store.with_suffix(".lock");fd=os.open(lock,os.O_CREAT|os.O_EXCL|os.O_WRONLY)
    try:
        os.close(fd);old=load(store)
        if old and old[-1]==new:return "already recorded"
        last=old[-1] if old else {"date":base["dates"][-1],"generation":base["generation"]}
        if obs["previous_generation_id"]!=previous or last["generation"]!=previous or date.fromisoformat(cutoff)<=date.fromisoformat(last["date"]) or any(x["generation"]==g for x in old) or g==base["generation"]:raise ValueError("direct parent, date or repeated generation")
        with tempfile.NamedTemporaryFile("w",encoding="utf8",dir=folder,delete=False) as temp:
            json.dump(old+[new],temp,ensure_ascii=False,separators=(",",":"));temp.write("\n");temp.flush();os.fsync(temp.fileno())
        os.replace(temp.name,store);return sha(store)
    finally:lock.unlink()

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for k in ("folder","proofs","rows","roots","expected","home","domains"):p.add_argument("--"+k,required=True,type=Path)
    p.add_argument("--previous",required=True)
    print(append(**vars(p.parse_args())))

