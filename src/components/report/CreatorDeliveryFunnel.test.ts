import {describe,it,expect} from "vitest";
import {sortDeliveryClips} from "./CreatorDeliveryFunnel";
const clips=[
  {creatorId:"2",name:"Bee",postId:"9000000000000000003",cost:10,grossRevenue:null,campaignCount:1},
  {creatorId:"1",name:"A",postId:"9000000000000000002",cost:12,grossRevenue:30,campaignCount:1},
  {creatorId:"3",name:"Cat",postId:"9000000000000000001",cost:2,grossRevenue:5,campaignCount:1}
];
describe("Creator delivery sort",()=>{
  it("sorts complete dataset and leaves unknown revenues last both directions",()=>{
    expect(sortDeliveryClips(clips,{}, {key:"revenue",descending:false}).map(x=>x.creatorId)).toEqual(["3","1","2"]);
    expect(sortDeliveryClips(clips,{}, {key:"revenue",descending:true}).map(x=>x.creatorId)).toEqual(["1","3","2"]);
  });
  it("sorts exact long clip IDs and funnel stage with unknown last",()=>{
    expect(sortDeliveryClips(clips,{}, {key:"clip",descending:false}).map(x=>x.creatorId)).toEqual(["3","1","2"]);
    const tags={1:"Conversion",3:"Awareness"} as const;
    expect(sortDeliveryClips(clips,tags,{key:"stage",descending:false}).map(x=>x.creatorId)).toEqual(["3","1","2"]);
    expect(sortDeliveryClips(clips,tags,{key:"stage",descending:true}).map(x=>x.creatorId)).toEqual(["1","3","2"]);
  });
});
