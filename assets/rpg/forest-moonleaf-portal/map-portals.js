(function(root){
  'use strict';
  const width=960,height=640,radius=21;
  // Endpoints list the activation center, then an inward arrival spot on the road.
  const links=[
    [["forest-square",480,585,477,527],["fishing-village",457,515,457,457]],
    [["forest-square",102,250,160,262],["forest-market",459,567,465,512]],
    [["forest-square",855,270,789,284],["garden-kitchen",463,576,454,512]],
    [["forest-square",471,230,480,291],["oak-workshop",477,582,486,509]],
    [["oak-workshop",87,308,151,335],["wind-chime",430,608,449,544]],
    [["garden-kitchen",864,300,797,323],["mushroom-valley",422,591,425,524]],
    [["fishing-village",887,422,820,433],["reed-gorge",108,538,170,490]],
    [["fishing-village",172,457,239,454],["firefly-forest",471,593,471,524]],
    [["firefly-forest",800,125,727,154],["moon-cave",465,593,465,532]],
  ];
  function endpoint(a,b){
    const [mapId,x,y,arrivalX,arrivalY]=a,[targetMapId,,,spawnX,spawnY]=b;
    return {id:mapId+'--'+targetMapId,mapId,x,y,radius,targetMapId,spawnX,spawnY,arrivalX,arrivalY};
  }
  const portals=links.flatMap(([a,b])=>[endpoint(a,b),endpoint(b,a)]);
  const forMap=id=>portals.filter(p=>p.mapId===id);
  const hit=(id,x,y)=>forMap(id).find(p=>Math.hypot(p.x-x,p.y-y)<=p.radius);
  const api={width,height,portals,forMap,hit};
  if(typeof module!=='undefined')module.exports=api;else root.ForestMapPortals=api;
})(globalThis);
