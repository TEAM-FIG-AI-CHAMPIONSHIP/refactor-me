import json, glob, os, sys, collections
ROOT=sys.argv[1]
PRICE={"claude-haiku-4-5-20251001":(1,5,1.25,0.1),"claude-sonnet-5-6":(2,10,2.5,0.1)}
TARGETS=[("T1","refactor-me","metric-definition","test_aggregate"),
 ("T2","trafficlens","environment-config","run_model.py"),
 ("T3","trafficlens","layer-boundary","models.py"),
 ("T4","woorizip-fe","api-client-layer","VideoAnswerDetail.jsx"),
 ("T5","woorizip-fe","server-state-sync","VideoAnswerDetail.jsx"),
 ("T6","woorizip-fe","third-party-api","WeekAnswer.jsx"),
 ("T7","meetlink-fe","render-performance","TimeHeatMap.tsx")]
KEEP=[("refactor-me","data-validation"),("refactor-me","ingest-load"),("refactor-me","write-tests"),("refactor-me","deploy-pipeline"),
 ("trafficlens","model-architecture"),("trafficlens","feature-transform"),("trafficlens","metric-definition"),("trafficlens","train-compare"),
 ("meetlink-fe","api-client-layer"),("meetlink-fe","form-submit"),("meetlink-fe","quality-automation")]
runs=collections.defaultdict(list)  # (v,model,slug)->[cands]
fails=[]; cost=collections.Counter(); calls=collections.Counter()
files={}
for p in sorted(glob.glob(f"{ROOT}/v*/*/*__rep*.json")):
  d=json.load(open(p)); v=p.split("/")[-3]; slug=d["slug"]; m=d["model"]
  u=d.get("usage") or {}
  if u:
    pr=PRICE.get(m)
    if pr: cost[(v,m)]+= (u.get("inputTokens",0)*pr[0]+u.get("outputTokens",0)*pr[1]+u.get("cacheWriteTokens",0)*pr[2]+u.get("cacheReadTokens",0)*pr[3])/1e6
  calls[(v,m)]+=1
  if not d["ok"]: fails.append((v,m,slug,d["rep"],d.get("reason"))); continue
  runs[(v,m,slug)].append(d["candidates"])
for p in glob.glob(f"{ROOT}/v*/*/files.json"):
  v,slug=p.split("/")[-3],p.split("/")[-2]; files[(v,slug)]={f["path"]:f for f in json.load(open(p))["files"]}
vs=sorted({k[0] for k in runs}); ms=sorted({k[1] for k in runs})
def short(m): return "Haiku 4.5" if "haiku" in m else "Sonnet 5.6"
print("## 호출 · 비용"); 
for (v,m),n in sorted(calls.items()): print(f"{v} {short(m)}: {n}회, ${cost[(v,m)]:.3f}")
print("총", f"${sum(cost.values()):.2f}"); print("실패:", fails or "없음")
print("\n## notEnough 7건: 같은 근거로 나온 횟수 / 경험 자체가 나온 횟수 (회차 수)")
hdr=[f"{short(m)} {v}" for m in ms for v in vs]; print("| 건 | "+" | ".join(hdr)+" |")
tot=collections.Counter()
for t,slug,eid,path in TARGETS:
  row=[]
  for m in ms:
    for v in vs:
      rs=runs[(v,m,slug)]; same=0; any_=0; lv=[]
      for cs in rs:
        hit=[c for c in cs if c["experienceId"]==eid]
        if hit: any_+=1
        h2=[c for c in hit if any(path in e["path"] for e in c["evidence"])]
        if h2: same+=1; lv.append("S" if h2[0]["evidenceLevel"]=="strong_signal" else "c")
      tot[(m,v,"same")]+=same; tot[(m,v,"any")]+=any_; tot[(m,v,"n")]+=len(rs)
      row.append(f"{same}/{any_} of {len(rs)} [{''.join(lv)}]")
  print(f"| {t} {slug} {eid} | "+" | ".join(row)+" |")
print("| 합계 | "+" | ".join(f"{tot[(m,v,'same')]}/{tot[(m,v,'any')]}" for m in ms for v in vs)+" |")
print("\n## 맞던 후보가 남았나 (나온 회차 수)")
for slug,eid in KEEP:
  print(f"| {slug} {eid} | "+" | ".join(f"{sum(1 for cs in runs[(v,m,slug)] if any(c['experienceId']==eid for c in cs))}/{len(runs[(v,m,slug)])}" for m in ms for v in vs)+" |")
print("\n## 후보 수 평균 · 분명함 수 평균")
for slug in ["refactor-me","trafficlens","woorizip-fe","meetlink-fe"]:
  cells=[]
  for m in ms:
    for v in vs:
      rs=runs[(v,m,slug)]
      if not rs: cells.append("-"); continue
      n=sum(len(cs) for cs in rs)/len(rs); s=sum(sum(c["evidenceLevel"]=="strong_signal" for c in cs) for cs in rs)/len(rs)
      cells.append(f"{n:.1f} · {s:.1f}")
  print(f"| {slug} | "+" | ".join(cells)+" |")
print("\n## 분명함의 근거 파일 형태 (앞부분만만 인용 / 개요만 / 전체 포함)")
for m in ms:
  for v in vs:
    c=collections.Counter()
    for slug in ["refactor-me","trafficlens","woorizip-fe","meetlink-fe"]:
      fm=files.get((v,slug),{})
      for cs in runs[(v,m,slug)]:
        for cand in cs:
          if cand["evidenceLevel"]!="strong_signal": continue
          kinds=set()
          for e in cand["evidence"]:
            f=fm.get(e["path"],{}); kinds.add("outlined" if f.get("outlined") else "truncated" if f.get("truncated") else "full")
          c["full" if "full" in kinds else "truncated" if "truncated" in kinds else "outlined"]+=1
    print(f"{short(m)} {v}: 앞부분만 {c['truncated']} · 개요 {c['outlined']} · 전체 포함 {c['full']}")
