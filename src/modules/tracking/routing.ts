import {z} from "zod";

export const coord=z.tuple([z.number().min(-180).max(180),z.number().min(-90).max(90)]);
export type XY=z.infer<typeof coord>;
export type Road={line:XY[]; distanceM:number; durationS:number};
export interface RoutingPort { route(origin:XY,target:XY):Promise<Road> }

export function metres(a:XY,b:XY){
  const k=Math.PI/180;
  const h=Math.sin((a[1]-b[1])*k/2)**2+Math.cos(a[1]*k)*Math.cos(b[1]*k)*Math.sin((a[0]-b[0])*k/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.min(1,h)));
}

export function follow(road:Road,distance:number){
  let left=distance;
  for(let i=1;i<road.line.length;i++){
    const a=road.line[i-1]!,b=road.line[i]!,len=metres(a,b);
    if(len && left<len){
      const f=left/len;
      const point:XY=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
      return {point,finished:false};
    }
    left-=len;
  }
  return {point:road.line.at(-1)!,finished:true};
}

// Project onto the closest segment, never replace a missing route with a straight line.
export function remaining(road:Road,point:XY){
  let best=Infinity,progress=0,total=0;
  const k=Math.cos(point[1]*Math.PI/180);
  for(let i=1;i<road.line.length;i++){
    const a=road.line[i-1]!,b=road.line[i]!;
    const x=(b[0]-a[0])*k,y=b[1]-a[1],len=metres(a,b);
    const f=Math.min(1,Math.max(0,((point[0]-a[0])*k*x+(point[1]-a[1])*y)/(x*x+y*y||1)));
    const gap=metres(point,[a[0]+(b[0]-a[0])*f,a[1]+y*f]);
    if(gap<best){best=gap;progress=total+len*f}
    total+=len;
  }
  const fraction=total?1-progress/total:0;
  return {gap:best,distanceM:Math.round(road.distanceM*fraction),durationS:Math.ceil(road.durationS*fraction)};
}

const osrm=z.object({code:z.literal("Ok"),routes:z.array(z.object({
  distance:z.number().nonnegative().max(1e7),duration:z.number().nonnegative().max(1e7),
  geometry:z.object({type:z.literal("LineString"),coordinates:z.array(coord).min(2).max(50000)})
})).nonempty()});

export class LocalOSRM implements RoutingPort {
  private retryAt=0;
  constructor(private url=process.env.TRACKING_OSRM_URL??"http://127.0.0.1:5001",private timeout=2000){}
  async route(origin:XY,target:XY){
    const base=new URL(this.url);
    if(!["http:","https:"].includes(base.protocol)||!["127.0.0.1","[::1]"].includes(base.hostname)||Date.now()<this.retryAt)
      throw Error("Private routing unavailable");
    const path="/route/v1/driving/"+origin.join(",")+";"+target.join(",")+"?overview=full&geometries=geojson";
    try{
      const res=await fetch(base.origin+path,{redirect:"error",signal:AbortSignal.timeout(this.timeout)});
      if(!res.ok){
        const retry=res.headers.get("retry-after");
        if(retry)this.retryAt=Number.isFinite(+retry)?Date.now()+Number(retry)*1000:Date.parse(retry)||0;
        throw Error();
      }
      const r=osrm.parse(await res.json()).routes[0]!;
      const line=r.geometry.coordinates;
      if(metres(origin,line[0]!)>100||metres(target,line.at(-1)!)>100)throw Error();
      return {line,distanceM:r.distance,durationS:r.duration};
    }catch{
      this.retryAt=Math.max(this.retryAt,Date.now()+5000+Math.random()*1000);
      throw Error("No reliable road estimate");
    }
  }
}

export class RouteCache {
  private cache=new Map<string,{road:Road;until:number}>();
  constructor(private provider:RoutingPort){}
  clear(key:string){this.cache.delete(key)}
  async get(key:string,point:XY,target:XY){
    const cached=this.cache.get(key);
    if(cached && cached.until>Date.now() && remaining(cached.road,point).gap<=50)return cached.road;
    const road=await this.provider.route(point,target);
    if(this.cache.size>=256)this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key,{road,until:Date.now()+30000});
    return road;
  }
}
