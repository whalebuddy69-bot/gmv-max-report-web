/** Source-specific ROI excludes unrelated spend and incomplete source totals. */
export function sourceRoi(values:Record<string,number|null|undefined>,complete=true):number|null{
  const {gmv,spend}=values;
  return complete&&typeof gmv==="number"&&Number.isFinite(gmv)&&typeof spend==="number"&&Number.isFinite(spend)&&spend>0?gmv/spend:null;
}
