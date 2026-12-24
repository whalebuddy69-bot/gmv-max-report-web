/** Color signed comparison changes, irrespective of whether a metric is a cost or a result. */
export type DeltaTone="positive"|"negative"|"neutral";
export function deltaTone(value:number|null|undefined,precision=2):DeltaTone{
  if(typeof value!=="number"||!Number.isFinite(value)||Math.abs(value)<.5/10**precision)return "neutral";
  return value>0?"positive":"negative";
}
export function deltaTextTone(text:string):DeltaTone{
  return text.startsWith("▲")||text.startsWith("+")?"positive":text.startsWith("▼")||text.startsWith("−")||text.startsWith("-")?"negative":"neutral";
}
