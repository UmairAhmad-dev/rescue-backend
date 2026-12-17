import {afterEach,expect,it,vi} from "vitest";
import {freshness} from "../src/modules/tracking/access.js";
import {sample} from "../src/modules/tracking/service.js";
import {roads} from "../src/modules/tracking/roads.js";
import {follow,remaining,RouteCache,LocalOSRM} from "../src/modules/tracking/routing.js";

afterEach(()=>{vi.unstubAllGlobals()});
it("FR-TRK-01 validates phone coordinates and exact sequence precision",()=>{
  const fix={assignmentId:crypto.randomUUID(),capturedAt:new Date().toISOString(),sequence:"9007199254740993",
    point:{type:"Point",coordinates:[73,30]}};
  expect(sample.parse(fix).sequence).toBe(fix.sequence);
  for(const invalid of [{sequence:"1e2"},{sequence:"9223372036854775808"},{accuracyM:-1},{speedMps:Infinity},
    {point:{type:"Point",coordinates:[73,91]}},{capturedAt:"now"},{source:"SIMULATOR"}])
    expect(sample.safeParse({...fix,...invalid}).success).toBe(false);
});
it("FR-TRK-07 uses capture-age boundaries",()=>{
  expect([null,0,90,90.001,180,180.001].map(freshness)).toEqual(["UNKNOWN","LIVE","LIVE","STALE","STALE","OFFLINE"]);
});
it("FR-TRK-03/05 follows every OSRM fixture with decreasing remaining travel",()=>{
  for(const road of roads){
    const start=remaining(road,road.line[0]!);
    const progress=remaining(road,follow(road,100).point);
    expect(progress.durationS).toBeLessThan(start.durationS);
    expect(progress.distanceM).toBeLessThan(start.distanceM);
    expect(progress.gap).toBeLessThan(1);
    expect(follow(road,100000).point).toEqual(road.line.at(-1));
  }
});
it("shares one route across nearby updates and isolates cache keys",async()=>{
  const road=roads[0]!,route=vi.fn(async()=>road),cache=new RouteCache({route});
  for(const key of ["a","a","b"])await cache.get(key,road.line[0]!,road.line.at(-1)!);
  expect(route).toHaveBeenCalledTimes(2);
});
it("blocks public GPS egress and backs off on provider failure",async()=>{
  const fetch=vi.fn(async()=>new Response(null,{status:429,headers:{"retry-after":"20"}}));
  vi.stubGlobal("fetch",fetch);
  const local=new LocalOSRM("http://127.0.0.1:5001");
  for(const provider of [new LocalOSRM("https://router.project-osrm.org"),local,local])
    await expect(provider.route([73,30],[73.1,30])).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
});
