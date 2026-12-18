import { z } from "zod";
import { http,request } from "./client";
import type { DateRange } from "./performance";

const metrics={spend:z.number().nullable(),gmv:z.number().nullable(),orders:z.number().nullable(),roi:z.number().nullable()};
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const row=z.object({...metrics,key:z.string(),day,creator:z.string().nullable(),identityKind:z.enum(["shop","creator"]).optional(),campaignCount:z.number().int(),provisional:z.boolean()});
const payload=z.object({today:day,fetchTime:z.string().datetime(),rows:z.array(row),days:z.array(z.object({day,provisional:z.boolean(),hasRows:z.boolean()}))});
const detail=z.object({partial:z.boolean(),checked:z.number().int(),total:z.number().int(),rooms:z.array(z.object({...metrics,roomId:z.string(),title:z.string().nullable(),startsAt:z.string().nullable(),duration:z.string().nullable(),status:z.string().nullable(),campaigns:z.number().int()}))});
export type LiveCreatorDay=z.infer<typeof row>;

export const getLiveDaily=(advertiserId:string,storeId:string,range:DateRange,signal:AbortSignal) =>
  request(payload,"LIVE Creator Daily",()=>http.get("/performance/live-daily",{signal,timeout:100_000,params:{advertiserId,storeId,...range}}));

export const getLiveRooms=(advertiserId:string,storeId:string,range:DateRange,day:string,creatorKey:string,signal:AbortSignal) =>
  request(detail,"LIVE Creator Rooms",()=>http.get("/performance/live-daily/rooms",{signal,timeout:100_000,params:{advertiserId,storeId,...range,day,creatorKey}}));
