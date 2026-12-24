/** Match account summary GMV: Product + LIVE only, not Ads Manager attribution. */
export function salesSourceBreakdown(
  product:number|null|undefined,live:number|null|undefined,
  reportedTotal:number|null|undefined,complete:{product?:boolean;live?:boolean}|undefined,
){
  const valid=(value:number|null|undefined)=>typeof value==="number"&&Number.isFinite(value)?value:null;
  const values={product:valid(product),live:valid(live)};
  const total=valid(reportedTotal);
  const reconciled=values.product!==null&&values.live!==null&&total!==null&&
    Math.abs(values.product+values.live-total)<=Math.max(.005,Math.abs(total)*1e-10);
  const known=complete?.product===true&&complete?.live===true&&reconciled;
  const adjusted=(values.product??0)<0||(values.live??0)<0;
  const showShares=known&&!adjusted&&total!==null&&total>0;
  return {values,total,known,adjusted,showShares,shares:{
    product:showShares?100*values.product!/total!:null,
    live:showShares?100*values.live!/total!:null,
  }};
}
