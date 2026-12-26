(function(root){
  'use strict';
  const shrine=Object.freeze({id:'moonleaf',mapId:'forest-square',x:656,y:411,interactRadius:64,price:0,unlock:'all',activationMs:600});
  function destinations(stages, portals){
    return stages.map(stage=>{
      const entrance=portals.forMap(stage.id)[0];
      if(!entrance)throw Error('Missing arrival for '+stage.id);
      return {id:stage.id,name:stage.name,group:stage.group,
        spawnX:stage.id===shrine.mapId?656:entrance.arrivalX,
        spawnY:stage.id===shrine.mapId?469:entrance.arrivalY};
    });
  }
  const api={shrine,destinations};
  if(typeof module!=='undefined')module.exports=api;else root.MoonleafPortal=api;
})(globalThis);
