import * as THREE from "three";
import { createLevel1PuddleMaterial } from "./level1-wet.js?v=20261120-physics-sky-water1";
THREE.Cache.enabled=true;

const LOCAL_PBR_ASSET_BASE = new URL("../assets/pbr/", import.meta.url).href;
const LOCAL_INDUSTRIAL_ASSET_BASE = new URL("../assets/pbr/industrial/", import.meta.url).href;
const LOCAL_LEVEL_PBR_BASE = new URL("../assets/pbr/level-specific/", import.meta.url).href;
const LOCAL_FF_ASSET_BASE = new URL("../assets/found-footage/", import.meta.url).href

export const FOUND_FOOTAGE_ASSET_SOURCES = Object.freeze({
  wall: LOCAL_FF_ASSET_BASE+"level0/wall_block.png",
  wall2: LOCAL_FF_ASSET_BASE+"level0/wall_block_2_texture.png",
  wallBottom: LOCAL_FF_ASSET_BASE+"level0/wallpaper_bottom_block_texture.png",
  fluorescent: LOCAL_FF_ASSET_BASE+"fluorescent_light.png",
  pole: LOCAL_FF_ASSET_BASE+"level0/pole.png",
  plastic: LOCAL_FF_ASSET_BASE+"level0/plastic.png",
  powerPole: LOCAL_FF_ASSET_BASE+"level0/power_pole_texture.png",
  powerPoleTop: LOCAL_FF_ASSET_BASE+"level0/power_pole_top_texture.png",
  wallTrim: LOCAL_FF_ASSET_BASE+"wall_trim_texture.png"
});

export const LEVEL1_ASSET_SOURCES = Object.freeze({
  concreteColor: LOCAL_FF_ASSET_BASE + "pbr/concrete/concrete_color.png",
  concreteNormal: LOCAL_FF_ASSET_BASE + "pbr/concrete/concrete_normal.png",
  brickColor: LOCAL_FF_ASSET_BASE + "pbr/bricks/bricks_color.png",
  crateColor: LOCAL_FF_ASSET_BASE + "pbr/crate/crate_color.png",
  fluorescent: LOCAL_FF_ASSET_BASE + "fluorescent_light.png",
  wallTrim: LOCAL_FF_ASSET_BASE + "wall_trim_texture.png",
  stairs: LOCAL_FF_ASSET_BASE + "newstairs_texture.png"
});

export const BACKROOMS_PBR_SOURCES = Object.freeze({
  wallpaper: {
    color: LOCAL_PBR_ASSET_BASE + "wallpaper_color.png",
    rough: LOCAL_PBR_ASSET_BASE + "wallpaper_rough.png",
    normal: LOCAL_PBR_ASSET_BASE + "wallpaper_normal.png"
  },
  carpet: {
    color: LOCAL_PBR_ASSET_BASE + "carpet_color.png",
    rough: LOCAL_PBR_ASSET_BASE + "carpet_rough.png",
    normal: LOCAL_PBR_ASSET_BASE + "carpet_normal.png"
  },
  paintedWall: {
    color: LOCAL_PBR_ASSET_BASE + "painted_wall_color.png",
    rough: LOCAL_PBR_ASSET_BASE + "painted_wall_rough.png",
    normal: LOCAL_PBR_ASSET_BASE + "painted_wall_normal.png"
  },
  ceiling: {
    color: LOCAL_PBR_ASSET_BASE + "ceiling_tiles_color.png",
    rough: LOCAL_PBR_ASSET_BASE + "ceiling_tiles_rough.png",
    normal: LOCAL_PBR_ASSET_BASE + "ceiling_tiles_normal.png"
  }
});

const remoteTextureCache = new Map();
const tiledGeometryCache = new WeakMap();

/** Convert a mapped primitive's UVs from one stretched image to world-sized repeats. */
export function tileGeometryUV(geometry,material){
  const selected=Array.isArray(material)
    ?material.find(entry=>entry?.userData?.backroomsUvTileSize)
    :material;
  const tileSize=selected?.userData?.backroomsUvTileSize;
  if(!geometry?.isBufferGeometry||!tileSize)return geometry;
  let variants=tiledGeometryCache.get(geometry);
  if(!variants){variants=new Map();tiledGeometryCache.set(geometry,variants);}
  if(variants.has(tileSize))return variants.get(tileSize);

  const tiled=geometry.clone();
  const positions=tiled.attributes.position,normals=tiled.attributes.normal,uvs=tiled.attributes.uv;
  if(!positions||!normals||!uvs)return geometry;
  const cylinder=/^(CylinderGeometry|ConeGeometry)$/.test(tiled.type);
  const sphere=tiled.type==="SphereGeometry";
  const params=tiled.parameters||{};
  const radius=cylinder
    ?Math.max(params.radiusTop??params.radius??0,params.radiusBottom??params.radius??0)
    :params.radius||1;
  const height=params.height||radius*2;
  const circumference=Math.PI*2*radius;

  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
    const nx=Math.abs(normals.getX(i)),ny=Math.abs(normals.getY(i)),nz=Math.abs(normals.getZ(i));
    let u,v;
    if(cylinder&&ny<.85){
      // Preserve the cylinder's seam-aware angular coordinate while scaling
      // both circumference and height in metres.
      u=uvs.getX(i)*circumference/tileSize;
      v=(y+height/2)/tileSize;
    }else if(sphere){
      u=uvs.getX(i)*circumference/tileSize;
      v=uvs.getY(i)*height/tileSize;
    }else if(ny>nx&&ny>nz){
      u=x/tileSize;v=z/tileSize;
    }else if(nx>nz){
      u=z/tileSize;v=y/tileSize;
    }else{
      u=x/tileSize;v=y/tileSize;
    }
    uvs.setXY(i,u,v);
  }
  uvs.needsUpdate=true;
  tiled.userData.backroomsWorldTiled=true;
  tiled.userData.backroomsUvTileSize=tileSize;
  variants.set(tileSize,tiled);
  return tiled;
}

function noise2d(x,y,s){
  let n=(Math.imul((x+s)|0,374761393)+Math.imul((y+s)|0,668265263))|0;
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967296;
}

function makeCanvas(size,fn){
  const c=document.createElement("canvas");c.width=c.height=size;
  const ctx=c.getContext("2d"), img=ctx.createImageData(size,size), d=img.data;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++)fn(x,y,d,(y*size+x)*4);
  ctx.putImageData(img,0,0);return c;
}

function tex(canvas,color=true){
  const t=new THREE.CanvasTexture(canvas);
  t.wrapS=THREE.RepeatWrapping;t.wrapT=THREE.RepeatWrapping;t.anisotropy=2;
  if(color)t.colorSpace=THREE.SRGBColorSpace;
  t.userData.backroomsOwned=true;
  return t;
}

/**
 * Original, procedural floral wallpaper for Kane Pixels' Common Backrooms look.
 * This deliberately avoids bundling the proprietary Quixel wallpaper used as
 * a visual reference. A small repeating damask/floral motif fits old office
 * wallpaper better than the chevron texture used by the generic PBR pack.
 */
function createKanePixelsWallpaperTexture(){
  const size=512,cell=128;
  const canvas=makeCanvas(size,(x,y,d,i)=>{
    const grain=(noise2d(x,y,0x4b503)-.5)*11;
    const fiber=(noise2d(x>>2,y>>2,0x4b504)-.5)*3;
    d[i]=Math.max(0,Math.min(255,177+grain+fiber));
    d[i+1]=Math.max(0,Math.min(255,171+grain+fiber));
    d[i+2]=Math.max(0,Math.min(255,124+grain*.78+fiber));
    d[i+3]=255;
  });
  const ctx=canvas.getContext("2d");
  if(!ctx)return tex(canvas,true);
  ctx.lineCap="round";
  ctx.lineJoin="round";
  for(let gy=0;gy<size;gy+=cell){
    for(let gx=0;gx<size;gx+=cell){
      const cx=gx+cell/2,cy=gy+cell/2;
      const seed=noise2d(gx,gy,0x4b505);
      const dark=seed>.5?"rgba(91,89,52,.28)":"rgba(104,99,57,.24)";
      const light="rgba(226,216,161,.34)";
      ctx.save();
      ctx.translate(cx,cy);
      ctx.strokeStyle=dark;
      ctx.fillStyle=light;
      ctx.lineWidth=1.8;
      // Eight narrow petals form a faded, almost-overprinted flower.
      for(let petal=0;petal<8;petal++){
        ctx.save();
        ctx.rotate(petal*Math.PI/4);
        ctx.beginPath();
        ctx.ellipse(0,-19,7.5,14,0,0,Math.PI*2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0,0,5.5,0,Math.PI*2);
      ctx.fillStyle=dark;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-27,-27);ctx.quadraticCurveTo(-17,-12,0,-8);
      ctx.quadraticCurveTo(17,-12,27,-27);
      ctx.moveTo(-27,27);ctx.quadraticCurveTo(-17,12,0,8);
      ctx.quadraticCurveTo(17,12,27,27);
      ctx.strokeStyle=light;
      ctx.stroke();
      // Subtle leaves between the flowers keep the repeat dense without
      // turning the wall into a bold graphic pattern.
      for(const side of [-1,1]){
        ctx.save();
        ctx.rotate(side*Math.PI/4);
        ctx.beginPath();
        ctx.ellipse(0,-42,5.5,12,0,0,Math.PI*2);
        ctx.fillStyle=dark;
        ctx.fill();
        ctx.strokeStyle=light;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }
  const texture=tex(canvas,true);
  texture.anisotropy=4;
  texture.needsUpdate=true;
  return texture;
}

function configureTexture(t,{color=false,repeat=1}={}){
  t.wrapS=THREE.RepeatWrapping;
  t.wrapT=THREE.RepeatWrapping;
  t.repeat.set(repeat,repeat);
  t.anisotropy=2;
  if(color)t.colorSpace=THREE.SRGBColorSpace;
  else t.colorSpace=THREE.NoColorSpace;
  t.needsUpdate=true;
  return t;
}

function loadRemoteTexture(url,color=false){
  if(remoteTextureCache.has(url))return remoteTextureCache.get(url);
  const promise=new Promise((resolve,reject)=>{
    const loader=new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(
      url,
      texture=>resolve(configureTexture(texture,{color,repeat:1})),
      undefined,
      error=>reject(error||new Error("Texture failed to load"))
    );
  });
  remoteTextureCache.set(url,promise);
  return promise;
}

function yellowizeCarpetTexture(texture){
  const image=texture.image;
  if(!image||typeof document==="undefined")return texture;
  const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d",{willReadFrequently:true});
  if(!ctx)return texture;
  canvas.width=image.naturalWidth||image.width;canvas.height=image.naturalHeight||image.height;
  if(!canvas.width||!canvas.height)return texture;
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const data=ctx.getImageData(0,0,canvas.width,canvas.height),px=data.data;
  for(let i=0;i<px.length;i+=4){
    const r=px[i]/255,g=px[i+1]/255,b=px[i+2]/255;
    const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
    let h=0,s=max?d/max:0,v=max;
    if(d){
      if(max===r)h=((g-b)/d)%6;
      else if(max===g)h=(b-r)/d+2;
      else h=(r-g)/d+4;
      h/=6;if(h<0)h+=1;
    }
    // Preserve the carpet's brightness/variation, but shift its orange
    // albedo into the yellow range used by Level 0.
    h=.135;s=Math.min(1,Math.max(.18,s*1.12));
    const hh=h*6,c=Math.min(1,v)*s,x=c*(1-Math.abs(hh%2-1)),m=v-c;
    let rr=0,gg=0,bb=0;
    if(hh<1)[rr,gg,bb]=[c,x,0];else if(hh<2)[rr,gg,bb]=[x,c,0];
    else if(hh<3)[rr,gg,bb]=[0,c,x];else if(hh<4)[rr,gg,bb]=[0,x,c];
    else if(hh<5)[rr,gg,bb]=[x,0,c];else [rr,gg,bb]=[c,0,x];
    px[i]=Math.round((rr+m)*255);px[i+1]=Math.round((gg+m)*255);px[i+2]=Math.round((bb+m)*255);
  }
  ctx.putImageData(data,0,0);
  const shifted=new THREE.CanvasTexture(canvas);
  shifted.colorSpace=THREE.SRGBColorSpace;
  shifted.wrapS=texture.wrapS;shifted.wrapT=texture.wrapT;shifted.repeat.copy(texture.repeat);
  shifted.userData.backroomsOwned=true;
  shifted.userData.sourceUrl=texture.userData.sourceUrl;
  texture.dispose();
  return shifted;
}

async function applyRemoteTexture(material,kind,url,color,repeat,normalStrength){
  try{
    // Cache the downloaded source, but keep per-material UV repeat/offset state
    // independent. A shared Texture lets floor tiling silently retile pillars.
    const texture=(await loadRemoteTexture(url,color)).clone();
    texture.userData.backroomsOwned=true;
    texture.userData.sourceUrl=url;
    texture.needsUpdate=true;
    const previous=kind==="map"?material.map:kind==="roughnessMap"?material.roughnessMap:kind==="metalnessMap"?material.metalnessMap:material.normalMap;
    // Keep the currently configured world-space tiling while an async map is
    // replaced. Resetting this to 1 briefly stretches the entire floor/ceiling
    // across the streamed surface until the whole PBR batch finishes loading.
    texture.wrapS=THREE.RepeatWrapping;
    texture.wrapT=THREE.RepeatWrapping;
    if(previous){texture.repeat.copy(previous.repeat);texture.offset.copy(previous.offset)}
    else texture.repeat.set(1,1);
    if(previous?.userData?.backroomsOwned)previous.dispose();
    if(kind==="map"){
      material.map=texture;
      if(material.userData?.level0Carpet)material.map=yellowizeCarpetTexture(texture);
    }
    else if(kind==="roughnessMap")material.roughnessMap=texture;
    else if(kind==="metalnessMap")material.metalnessMap=texture;
    else material.normalMap=texture;
    if(kind==="normalMap")material.normalScale.set(normalStrength,normalStrength);
    material.needsUpdate=true;
  }catch(error){
    console.warn("[Backrooms] Surface texture unavailable, keeping procedural fallback:",url,error);
  }
}

export async function applyFoundFootageLevel0Assets(library,level,onProgress=()=>{}){
  if(level.id!=="0")return false;
  const loader=new THREE.TextureLoader();loader.setCrossOrigin("anonymous");
  const load=async(url,color=true)=>await new Promise((resolve,reject)=>loader.load(url,t=>{configureTexture(t,{color,repeat:1});resolve(t)},undefined,e=>reject(e)));
  const entries=[
    [library.light,FOUND_FOOTAGE_ASSET_SOURCES.fluorescent,true,"Level 0 fluorescent texture"],
    [library.pole,FOUND_FOOTAGE_ASSET_SOURCES.pole,true,"Level 0 pole texture"],
    [library.pillar,FOUND_FOOTAGE_ASSET_SOURCES.plastic,true,"Level 0 pillar texture"]
  ];
  let done=0;
  for(const [material,url,color,label] of entries){
    try{const texture=await load(url,color);material.map=texture;material.needsUpdate=true}catch(error){console.warn("[Backrooms] Found Footage asset unavailable:",url,error)}
    done++;onProgress(done/entries.length,"LOADING LOCAL ASSETS",label)
  }

  // Kane's Common Backrooms use a fine floral/damask paper, not the chevron
  // wallpaper in the generic Backrooms texture pack. Apply one coherent,
  // original texture to normal, red-zone and rare office walls alike.
  for(const material of [library.wall,library.redWall,library.manilaWall]){
    if(material.map?.userData?.backroomsOwned)material.map.dispose();
    material.map=createKanePixelsWallpaperTexture();
    material.needsUpdate=true;
  }
  library.wall.color.setHex(0xffffff);
  library.wall.roughness=.96;
  if(library.trim.map?.userData?.backroomsOwned)library.trim.map.dispose();
  library.trim.map=null;
  library.trim.color.setHex(0x8b7650);
  library.trim.needsUpdate=true;
  return true;
}

export async function applyOpenGameArtPBR(library,level,onProgress=()=>{}){
  if(level.id==="1")return false;
  const source=level.id==="0"
    ? {wall:BACKROOMS_PBR_SOURCES.wallpaper,floor:BACKROOMS_PBR_SOURCES.carpet}
    : {wall:BACKROOMS_PBR_SOURCES.paintedWall,floor:BACKROOMS_PBR_SOURCES.carpet};
  const wallRepeat=level.id==="0"?2.4:3.0,floorRepeat=level.id==="0"?4.8:4.2,ceilingRepeat=1.0;
  const dataMaps=[
    ...(level.id==="0"?[]:[
      ["wall","roughnessMap",source.wall.rough,false,wallRepeat,.28,"Roughness // wallpaper"],
      ["wall","normalMap",source.wall.normal,false,wallRepeat,.28,"Normal // wallpaper"]
    ]),
    ["floor","roughnessMap",source.floor.rough,false,floorRepeat,.16,"Roughness // carpet"],
    ["floor","normalMap",source.floor.normal,false,floorRepeat,.16,"Normal // carpet"],
    ["ceiling","roughnessMap",BACKROOMS_PBR_SOURCES.ceiling.rough,false,ceilingRepeat,.25,"Roughness // ceiling"],
    ["ceiling","normalMap",BACKROOMS_PBR_SOURCES.ceiling.normal,false,ceilingRepeat,.25,"Normal // ceiling"]
  ];
  const level0Data=level.id==="0"?[
    ["redFloor","roughnessMap",source.floor.rough,false,floorRepeat,.16,"Roughness // red carpet"],
    ["redFloor","normalMap",source.floor.normal,false,floorRepeat,.16,"Normal // red carpet"]
  ]:[];
  if(level.id==="0")library.floor.userData.level0Carpet=true;
  const colorMaps=[
    ...(level.id==="0"?[]:[["wall","map",source.wall.color,true,wallRepeat,.28,"Color // wallpaper"]]),
    ["floor","map",source.floor.color,true,floorRepeat,.16,"Color // carpet"],
    ["ceiling","map",BACKROOMS_PBR_SOURCES.ceiling.color,true,ceilingRepeat,.25,"Color // ceiling"]
  ];
  // Level 0's three wallpaper materials use the same coherent floral texture
  // installed above; never overwrite it with the chevron PBR color map.
  const level0Colors=[];
  const maps=[...dataMaps,...level0Data,...colorMaps,...level0Colors];
  const dataCount=dataMaps.length+level0Data.length,total=maps.length;
  let done=0;
  const loadOne=async(entry)=>{
    const [materialName,kind,url,color,repeat,normalStrength,label]=entry;
    onProgress(done/total,done<dataCount?"CALIBRATING SURFACES":"LOADING COLORS",label);
    await applyRemoteTexture(library[materialName],kind,url,color,repeat,normalStrength);
    done++;onProgress(done/total,done<=dataCount?"CALIBRATING SURFACES":"LOADING COLORS",label);
  };
  await Promise.all(maps.slice(0,dataCount).map(loadOne));
  await Promise.all(maps.slice(dataCount).map(loadOne));
  onProgress(1,"SURFACES READY","Bundled PBR surfaces loaded");
  return true;
}

function normalFromHeight(size,seed){
  const h=[];
  for(let y=0;y<size;y++){h[y]=[];for(let x=0;x<size;x++)h[y][x]=noise2d(x,y,seed)*255}
  return makeCanvas(size,(x,y,d,i)=>{
    const l=h[y][(x+size-1)%size],r=h[y][(x+1)%size],u=h[(y+size-1)%size][x],dn=h[(y+1)%size][x];
    d[i]=Math.max(0,Math.min(255,128+(l-r)*.48));
    d[i+1]=Math.max(0,Math.min(255,128+(u-dn)*.48));
    d[i+2]=255;d[i+3]=255;
  });
}

export function createPBRMaterial({base,seed=1,rough=.9,metal=0,scale=4,normalStrength=.45}){
  const r0=(base>>16)&255,g0=(base>>8)&255,b0=base&255,size=64;
  const baseCanvas=makeCanvas(size,(x,y,d,i)=>{
    const n=noise2d(x>>2,y>>2,seed)*.72+noise2d(x,y,seed+11)*.28;
    const factor=.84+n*.26;
    d[i]=Math.max(0,Math.min(255,r0*factor));
    d[i+1]=Math.max(0,Math.min(255,g0*factor));
    d[i+2]=Math.max(0,Math.min(255,b0*factor));
    d[i+3]=255;
  });
  const roughCanvas=makeCanvas(size,(x,y,d,i)=>{
    const n=noise2d(x,y,seed+73);
    const v=Math.max(25,Math.min(255,rough*255+n*34));
    d[i]=d[i+1]=d[i+2]=v;d[i+3]=255;
  });
  const m=new THREE.MeshStandardMaterial({
    color:0xffffff,roughness:rough,metalness:metal,
    map:tex(baseCanvas,true),roughnessMap:tex(roughCanvas,false),normalMap:tex(normalFromHeight(size,seed+41),false),
    normalScale:new THREE.Vector2(normalStrength,normalStrength)
  });
  // Geometry UVs carry real-world tiling; do not multiply every mapped
  // surface by a second material-level repeat.
  m.map.repeat.set(1,1);m.roughnessMap.repeat.set(1,1);m.normalMap.repeat.set(1,1);
  return m;
}

export async function applyIndustrialPBR(library,level,onProgress=()=>{}){
  if(level.id!=="2"&&level.id!=="3")return false;
  const wallPrefix=level.id==="2"?"level2_concrete":"level3_concrete";
  const metalPrefix=level.id==="2"?"industrial_aged":"industrial_rust";
  const rustPrefix=level.id==="2"?"industrial_rust":"industrial_aged";
  const floorPrefix=level.id==="2"?"level2_concrete":"level3_concrete";
  const entries=[
    [library.wall,"map",wallPrefix+"_color.jpg",true,1,.28,"Utility concrete albedo"],
    [library.wall,"roughnessMap",wallPrefix+"_roughness.jpg",false,1,.28,"Utility concrete roughness"],
    [library.wall,"normalMap",wallPrefix+"_normal.jpg",false,1,.34,"Utility concrete normal"],
    [library.floor,"map",floorPrefix+"_color.jpg",true,4.2,.16,"Industrial floor albedo"],
    [library.floor,"roughnessMap",floorPrefix+"_roughness.jpg",false,4.2,.16,"Industrial floor roughness"],
    [library.floor,"normalMap",floorPrefix+"_normal.jpg",false,4.2,.2,"Industrial floor normal"],
    [library.metal,"map",metalPrefix+"_color.jpg",true,1.25,.2,"Industrial steel albedo"],
    [library.metal,"roughnessMap",metalPrefix+"_roughness.jpg",false,1.25,.2,"Industrial steel roughness"],
    [library.metal,"normalMap",metalPrefix+"_normal.jpg",false,1.25,.28,"Industrial steel normal"],
    [library.metal,"metalnessMap",metalPrefix+"_metalness.jpg",false,1.25,.2,"Industrial steel metalness"],
    [library.rustMetal,"map",rustPrefix+"_color.jpg",true,1.1,.2,"Secondary steel albedo"],
    [library.rustMetal,"roughnessMap",rustPrefix+"_roughness.jpg",false,1.1,.2,"Secondary steel roughness"],
    [library.rustMetal,"normalMap",rustPrefix+"_normal.jpg",false,1.1,.28,"Secondary steel normal"],
    [library.rustMetal,"metalnessMap",rustPrefix+"_metalness.jpg",false,1.1,.2,"Secondary steel metalness"]
  ];
  library.wall.color.setHex(0xffffff);
  library.wall.roughness=.94;
  library.floor.color.setHex(0xffffff);
  library.floor.roughness=.96;
  library.metal.color.setHex(0xffffff);
  library.metal.roughness=.78;
  library.metal.metalness=.72;
  library.rustMetal.color.setHex(0xffffff);
  library.rustMetal.roughness=.86;
  library.rustMetal.metalness=.48;
  for(const material of [library.wall,library.brickWall]){
    for(const texture of [material.map,material.roughnessMap,material.normalMap]){
      if(!texture)continue;
      texture.wrapS=THREE.RepeatWrapping;
      texture.wrapT=THREE.RepeatWrapping;
      texture.repeat.set(1,1);
    }
  }
  entries.push(
    [library.brickWall,"map",LOCAL_LEVEL_PBR_BASE+"brick/color.jpg",true,1,.2,"Utility brick albedo"],
    [library.brickWall,"roughnessMap",LOCAL_LEVEL_PBR_BASE+"brick/roughness.jpg",false,1,.2,"Utility brick roughness"],
    [library.brickWall,"normalMap",LOCAL_LEVEL_PBR_BASE+"brick/normalgl.jpg",false,1,.28,"Utility brick normal"]
  );
  let done=0;
  await Promise.all(entries.map(async([material,kind,file,color,repeat,normalStrength,label])=>{
    const url=file.startsWith("http")?file:LOCAL_INDUSTRIAL_ASSET_BASE+file;
    await applyRemoteTexture(material,kind,url,color,repeat,normalStrength);
    done++;onProgress(done/entries.length,"LOADING INDUSTRIAL PBR",label);
  }));
  onProgress(1,"INDUSTRIAL SURFACES READY","Bundled ambientCG CC0 materials loaded");
  return true;
}

export async function applyLevelSpecificPBR(library,level,onProgress=()=>{}){
  const sets={
    "4":[
      [library.floor,"office-carpet",3.1,.97,"Grey office carpet"],
      [library.officePlastic,BACKROOMS_PBR_SOURCES.paintedWall,2.4,.96,"Office painted drywall"],
      [library.officeCeilingTile,BACKROOMS_PBR_SOURCES.ceiling,2.1,.97,"Suspended ceiling tiles"]
    ],
    "5":[
      [library.floor,"hotel-carpet",3.2,.95,"Hotel patterned carpet"],
      [library.mahogany,"hotel-wood",1.8,.72,"Hotel mahogany"],
      [library.officeWood,"hotel-wood",1.8,.78,"Hotel timber"]
    ],
    "7":[[
      library.concrete,
      {
        color:LOCAL_INDUSTRIAL_ASSET_BASE+"level3_concrete_color.jpg",
        normal:LOCAL_INDUSTRIAL_ASSET_BASE+"level3_concrete_normal.jpg",
        rough:LOCAL_INDUSTRIAL_ASSET_BASE+"level3_concrete_roughness.jpg"
      },
      2.6,.92,"Flooded concrete"
    ]],
    "8":[
      [library.concrete,"cave-rock",3.4,.96,"Cave limestone"],
      [library.floor,"cave-rock",3.2,.98,"Cave stone floor"]
    ],
    "9":[
      [library.asphalt,"wet-asphalt",3.2,.88,"Residential asphalt"],
      [library.wetAsphalt,"wet-asphalt",3.2,.24,"Wet road surface"],
      [library.lawn,"grass",2.4,.98,"Suburban grass"]
    ],
    "10":[
      [library.floor,"soil",3.4,.98,"Farm soil"],
      [library.farmDirt,"soil",3.4,.98,"Farm dirt"],
      [library.lawn,"grass",2.4,.99,"Field grass"]
    ],
    "37":[
      [library.floor,"pool-tiles",1.25,.28,"Poolroom ceramic floor"],
      [library.wall,"pool-tiles",1.25,.28,"Poolroom ceramic wall"],
      [library.maintenanceWall,"pool-tiles",1.25,.28,"Poolroom tile panels"],
      [library.ceiling,"pool-tiles",1.4,.85,"Poolroom tile ceiling"]
    ]
  };
  const entries=sets[level.id]||[];
  if(!entries.length)return false;
  let done=0,total=entries.length*3;
  const maps=["color","normalgl","roughness"];
  await Promise.all(entries.flatMap(([material,source,repeat,roughness,label])=>{
    material.roughness=roughness;
    material.color.setHex(0xffffff);
    return maps.map(async map=>{
      const kind=map==="color"?"map":map==="normalgl"?"normalMap":"roughnessMap";
      const color=map==="color";
      const normalStrength=map==="normalgl"?.32:.2;
      const url=typeof source==="string"
        ?LOCAL_LEVEL_PBR_BASE+source+"/"+map+".jpg"
        :source[map==="color"?"color":map==="normalgl"?"normal":"rough"];
      await applyRemoteTexture(material,kind,url,color,repeat,normalStrength);
      done++;onProgress(done/total,"LOADING LEVEL SURFACES",label+" "+map);
    });
  }));
  onProgress(1,"LEVEL SURFACES READY","Level-specific CC0 PBR maps loaded");
  return true;
}

export async function applyLevel1Assets(library,level,onProgress=()=>{}){
  if(level.id!=="1")return false;
  const maps=[
    [library.floor,"map",LEVEL1_ASSET_SOURCES.concreteColor,true,3.2,.18,"Concrete floor"],
    [library.floor,"normalMap",LEVEL1_ASSET_SOURCES.concreteNormal,false,3.2,.22,"Concrete floor normal"],
    [library.concrete,"map",LEVEL1_ASSET_SOURCES.concreteColor,true,3.2,.18,"Concrete walls"],
    [library.concrete,"normalMap",LEVEL1_ASSET_SOURCES.concreteNormal,false,3.2,.22,"Concrete wall normal"],
    [library.maintenanceWall,"map",LEVEL1_ASSET_SOURCES.brickColor,true,2.4,.20,"White brick corridors"],
    [library.crate,"map",LEVEL1_ASSET_SOURCES.crateColor,true,1,.16,"Wooden crates"],
    [library.level1Light,"map",LEVEL1_ASSET_SOURCES.fluorescent,true,1,.18,"Fluorescent fixtures"],
    [library.trim,"map",LEVEL1_ASSET_SOURCES.wallTrim,true,1,.12,"Wall trim"],
    [library.trimTop,"map",LEVEL1_ASSET_SOURCES.wallTrim,true,1,.12,"Wall trim top"],
    [library.stairs,"map",LEVEL1_ASSET_SOURCES.stairs,true,1,.12,"Concrete stairs"]
  ];
  let done=0;
  onProgress(0,"LOADING LEVEL 1 ASSETS","Level 1 reference materials");
  await Promise.all(maps.map(async([material,kind,url,color,repeat,normalStrength,label])=>{
    await applyRemoteTexture(material,kind,url,color,repeat,normalStrength);
    done++;
    onProgress(done/maps.length,"LOADING LEVEL 1 ASSETS",label);
  }));
  // Level 1's roof slab and square columns use the same concrete stone as the
  // supports, not Level 0's ceiling grid. Keep the pillar UV material at 1:1
  // repeat so its geometry can encode the real world tile size.
  for(const key of ["map","normalMap","roughnessMap"]){
    const source=library.concrete[key];
    if(!source)continue;
    const pillarTexture=source.clone();
    pillarTexture.userData.backroomsOwned=true;
    pillarTexture.repeat.set(1,1);pillarTexture.offset.set(0,0);pillarTexture.needsUpdate=true;
    library.level1Pillar[key]=pillarTexture;
    const previousCeilingTexture=library.ceiling[key];
    if(previousCeilingTexture?.userData?.backroomsOwned)previousCeilingTexture.dispose();
    const ceilingTexture=source.clone();
    ceilingTexture.userData.backroomsOwned=true;
    ceilingTexture.repeat.set(1,1);ceilingTexture.offset.set(0,0);ceilingTexture.needsUpdate=true;
    library.ceiling[key]=ceilingTexture;
  }
  library.level1Pillar.color.setHex(0xffffff);
  library.ceiling.color.setHex(0xffffff);
  library.ceiling.roughness=library.concrete.roughness;
  library.ceiling.needsUpdate=true;
  library.level1Pillar.needsUpdate=true;
  return true;
}

export function disposeMaterial(material){
  if(!material)return;
  for(const key of ["map","roughnessMap","normalMap","metalnessMap","aoMap","emissiveMap","alphaMap"]){
    const texture=material[key];
    if(texture && texture.userData?.backroomsOwned)texture.dispose();
  }
  material.dispose();
}

export function disposeLibrary(library){
  if(!library)return;
  for(const [key,material] of Object.entries(library)){
    if(material?.isMaterial && key!=="exit")disposeMaterial(material);
  }
  if(library.exit?.isMaterial)disposeMaterial(library.exit);
}

export function makeLibrary(level){
  const ceiling=createPBRMaterial({base:level.id==="1"?0x767976:level.theme.ceiling,seed:89+Number(level.id),rough:level.id==="1"?.97:.9,scale:level.id==="1"?4:2,normalStrength:level.id==="1"?.22:.24});
  const floor=createPBRMaterial({base:level.id==="1"?0x666966:level.theme.floor,seed:17+Number(level.id),rough:.98,scale:5,normalStrength:.18});
  const concrete=createPBRMaterial({base:level.id==="1"?0xcfd0cb:level.theme.wall,seed:57+Number(level.id),rough:.97,scale:5.5,normalStrength:.3});
  const level1Pillar=concrete.clone();
  if(level.id==="0"){
    // The color texture is a brown, worn carpet; avoid multiplying it by the
    // old mustard-brown base tint, which made the entire floor nearly black.
    floor.color.setHex(0xd2c5a3);
    floor.emissive=new THREE.Color(0x211c12);
    floor.emissiveIntensity=.028;
  }
  ceiling.side=THREE.FrontSide;
  ceiling.color.setHex(level.theme.ceiling);
  ceiling.emissive=new THREE.Color(level.id==="0"?0x766b3e:level.id==="4"?0xd8d8d4:0x252725);
  ceiling.emissiveIntensity=level.id==="0"?.022:level.id==="1"?0:level.id==="4"?.008:.028;
  if(level.id==="4"){
    floor.color.setHex(0x6e7074);
    floor.map=null;floor.normalMap=null;floor.roughnessMap=null;
    ceiling.color.setHex(0xecece8);
    ceiling.map=null;ceiling.normalMap=null;ceiling.roughnessMap=null;
  }
  const redWall=createPBRMaterial({base:0x8b1717,seed:211,rough:.94,scale:1,normalStrength:.28});
  const redFloor=createPBRMaterial({base:0x4a1212,seed:212,rough:.99,scale:5,normalStrength:.12});
  redWall.color.setHex(0xb51b1b);
  redWall.emissive=new THREE.Color(0x100000);
  redWall.emissiveIntensity=.018;
  redFloor.color.setHex(0x6b1717);
  const library = {
    floor,
    wall:createPBRMaterial({base:level.theme.wall,seed:29+Number(level.id),rough:level.theme.wallRough,scale:level.id==="0"?1:3.8,normalStrength:.35}),
    wall2:createPBRMaterial({base:level.theme.wall,seed:129+Number(level.id),rough:level.theme.wallRough,scale:1,normalStrength:.35}),
    wallBottom:createPBRMaterial({base:level.theme.wall,seed:129+Number(level.id),rough:level.theme.wallRough,scale:1,normalStrength:.08}),
    wallBottom2:createPBRMaterial({base:level.theme.wall,seed:131+Number(level.id),rough:level.theme.wallRough,scale:1,normalStrength:.08}),
    concrete,
    level1Pillar,
    maintenanceWall:createPBRMaterial({base:0xe4e3dc,seed:117+Number(level.id),rough:.9,scale:2.4,normalStrength:.28}),
    stairs:new THREE.MeshStandardMaterial({color:0x8b8d89,roughness:.88,metalness:0}),
    parkingLine:new THREE.MeshStandardMaterial({color:0xb5b8b4,roughness:.82,metalness:0}),
    warningLine:new THREE.MeshStandardMaterial({color:0xd0b64a,roughness:.9,metalness:0}),
    garageBeam:new THREE.MeshStandardMaterial({color:0x383a39,roughness:.88,metalness:0}),
    garageBase:new THREE.MeshStandardMaterial({color:0x555957,roughness:.86,metalness:0}),
    puddle:createLevel1PuddleMaterial(),
    wetConcrete:new THREE.MeshPhysicalMaterial({color:0x343a38,roughness:.28,metalness:.025,clearcoat:.92,clearcoatRoughness:.16,transparent:true,opacity:.34,depthWrite:false,side:THREE.DoubleSide}),
    level1Light:new THREE.MeshStandardMaterial({color:0xffffff,roughness:.28,metalness:0,emissive:0xfff8e8,emissiveIntensity:2.9}),
    ceiling,
    metal:new THREE.MeshStandardMaterial({color:0x3d3f3e,roughness:.78,metalness:.72}),
    rustMetal:new THREE.MeshStandardMaterial({color:0x6a4030,roughness:.86,metalness:.48}),
    cable:new THREE.MeshStandardMaterial({color:0x171817,roughness:.79,metalness:.58}),
    water:new THREE.MeshStandardMaterial({color:0x263236,roughness:.09,metalness:.18,transparent:true,opacity:.72,side:THREE.DoubleSide}),
    wheat:new THREE.MeshStandardMaterial({color:0xffffff,roughness:.96,metalness:0}),
    wheatHead:new THREE.MeshStandardMaterial({color:0xffffff,roughness:.98,metalness:0}),
    treeBark:new THREE.MeshStandardMaterial({color:0x423529,roughness:.98,metalness:0}),
    treeLeaves:new THREE.MeshStandardMaterial({color:0x596044,roughness:.98,metalness:0}),
    dark:new THREE.MeshStandardMaterial({color:0x030303,roughness:1,metalness:0}),
    dampPatch:new THREE.MeshStandardMaterial({color:0x3b3325,roughness:.98,metalness:0,transparent:true,opacity:.15,depthWrite:false,side:THREE.DoubleSide}),
    crate:new THREE.MeshStandardMaterial({color:0x6e5132,roughness:.92,metalness:0}),
    trim:new THREE.MeshStandardMaterial({color:level.id==="0"?0xd7d3c8:0xf4f0e3,roughness:level.id==="0"?.9:.66,metalness:0}),
    trimTop:new THREE.MeshStandardMaterial({color:level.id==="0"?level.theme.wall:0xe8e5dc,roughness:.82,metalness:0}),
    outlet:new THREE.MeshStandardMaterial({color:0xe7e4dc,roughness:.58,metalness:0}),
    socket:new THREE.MeshStandardMaterial({color:0x2a2824,roughness:.88,metalness:0}),
    intercom:new THREE.MeshStandardMaterial({color:0xcac5b5,roughness:.72,metalness:.12}),
    intercomSlot:new THREE.MeshStandardMaterial({color:0x302f2b,roughness:.9,metalness:0}),
    cameraDome:new THREE.MeshStandardMaterial({color:0x252522,roughness:.55,metalness:.42}),
    handle:new THREE.MeshStandardMaterial({color:0x8b8067,roughness:.34,metalness:.72}),
    door:new THREE.MeshStandardMaterial({color:0xd8d2be,roughness:.73,metalness:.02}),
    doorFrame:new THREE.MeshStandardMaterial({color:0xf0eee5,roughness:.6,metalness:0}),
    exitDoor:new THREE.MeshStandardMaterial({color:0xd8d1bd,roughness:.68,metalness:.03,emissive:level.theme.accent,emissiveIntensity:.12}),
    exitFrame:new THREE.MeshStandardMaterial({color:0xf3f0e4,roughness:.56,metalness:0}),
    wallAnomaly:new THREE.MeshStandardMaterial({color:0xd2bf61,roughness:.72,metalness:0,emissive:0xffdc69,emissiveIntensity:.7}),
    redWall,
    pole:new THREE.MeshStandardMaterial({color:0xffffff,roughness:.82,metalness:0}),
    pillar:new THREE.MeshStandardMaterial({color:0xffffff,roughness:.88,metalness:0}),
    redFloor,
    manilaWall:createPBRMaterial({base:0x8a7357,seed:213,rough:.9,scale:1.2,normalStrength:.22}),
    mold:new THREE.MeshStandardMaterial({color:0x4e5437,roughness:1,metalness:0}),
    exit:new THREE.MeshStandardMaterial({color:0xffffff,roughness:.38,metalness:.1,emissive:level.theme.accent,emissiveIntensity:1.2}),
    light:new THREE.MeshStandardMaterial({color:level.id==="0"?0xfffbed:0xfff5d3,roughness:.34,metalness:0,emissive:level.id==="0"?0xffe9bf:0xffcf5b,emissiveIntensity:level.id==="0"?1.05:3.0}),
    redLight:new THREE.MeshStandardMaterial({color:0x9a2825,roughness:.42,metalness:0,emissive:0x6e1714,emissiveIntensity:1.5}),
    orangeLight:new THREE.MeshStandardMaterial({color:0xffe0b6,roughness:.34,metalness:0,emissive:0xff9b52,emissiveIntensity:2.2}),
    battery:new THREE.MeshStandardMaterial({color:0x1c1d1b,roughness:.55,metalness:.35}),
    batteryLabel:new THREE.MeshStandardMaterial({color:0xc9b85f,roughness:.45,metalness:.15,emissive:0x6f5b1c,emissiveIntensity:.45}),
    windowDark:new THREE.MeshStandardMaterial({color:0x121412,roughness:.9,metalness:.05}),
    officeWood:new THREE.MeshStandardMaterial({color:0x6a6253,roughness:.86,metalness:0}),
    mahogany:new THREE.MeshStandardMaterial({color:0x482522,roughness:.62,metalness:.02}),
    hotelGold:new THREE.MeshStandardMaterial({color:0xb18b4d,roughness:.34,metalness:.72}),
    brickWall:new THREE.MeshStandardMaterial({color:0x59443b,roughness:.96,metalness:0}),
    asphalt:new THREE.MeshStandardMaterial({color:0x202426,roughness:.94,metalness:0}),
    wetAsphalt:new THREE.MeshPhysicalMaterial({color:0x12191b,roughness:.2,metalness:.04,clearcoat:.92,clearcoatRoughness:.12}),
    sidewalk:new THREE.MeshStandardMaterial({color:0x777a77,roughness:.94,metalness:0}),
    lawn:new THREE.MeshStandardMaterial({color:0x46513a,roughness:.99,metalness:0}),
    farmDirt:new THREE.MeshStandardMaterial({color:0x554a35,roughness:.98,metalness:0}),
    leaf:new THREE.MeshStandardMaterial({color:0x5b5b3e,roughness:.98,metalness:0}),
    suburbSiding0:new THREE.MeshStandardMaterial({color:0x79877b,roughness:.92,metalness:0}),
    suburbSiding1:new THREE.MeshStandardMaterial({color:0x596d78,roughness:.92,metalness:0}),
    suburbSiding2:new THREE.MeshStandardMaterial({color:0x8c8980,roughness:.94,metalness:0}),
    suburbSiding3:new THREE.MeshStandardMaterial({color:0x68564d,roughness:.95,metalness:0}),
    suburbRoof0:new THREE.MeshStandardMaterial({color:0x29302f,roughness:.94,metalness:.02}),
    suburbRoof1:new THREE.MeshStandardMaterial({color:0x43342e,roughness:.95,metalness:.01}),
    suburbRoof2:new THREE.MeshStandardMaterial({color:0x394338,roughness:.94,metalness:.01}),
    suburbTrim:new THREE.MeshStandardMaterial({color:0xa9aaa0,roughness:.84,metalness:0}),
    suburbWindow:new THREE.MeshStandardMaterial({color:0x080e0d,roughness:.38,metalness:.02}),
    suburbDoor:new THREE.MeshStandardMaterial({color:0x45352c,roughness:.86,metalness:0}),
    suburbGarage:new THREE.MeshStandardMaterial({color:0x56615a,roughness:.9,metalness:0}),
    suburbDriveway:new THREE.MeshStandardMaterial({color:0x4b514d,roughness:.9,metalness:0}),
    suburbFence:new THREE.MeshStandardMaterial({color:0x98988c,roughness:.9,metalness:0}),
    suburbBin:new THREE.MeshStandardMaterial({color:0x354a40,roughness:.88,metalness:.02}),
    suburbLampBulb:new THREE.MeshStandardMaterial({color:0xffd7a5,roughness:.32,metalness:0,emissive:0xffad61,emissiveIntensity:2.5}),
    officePlastic:level.id==="4"?createPBRMaterial({base:0xe8e9e6,seed:444,rough:.96,scale:2.6,normalStrength:.14}):new THREE.MeshStandardMaterial({color:0xe8e8e4,roughness:.88,metalness:0}),
    officeColumn:new THREE.MeshStandardMaterial({color:0xf2f2ee,roughness:.9,metalness:0}),
    officeCeilingTile:level.id==="4"?createPBRMaterial({base:0xc9cdca,seed:445,rough:.97,scale:2.1,normalStrength:.12}):new THREE.MeshStandardMaterial({color:0xc9cdca,roughness:.94,metalness:0}),
    officeCeilingLight:new THREE.MeshStandardMaterial({color:0xe7eae7,roughness:.32,metalness:0,emissive:0xb8c0bd,emissiveIntensity:.72}),
    officeWindowBlackout:new THREE.MeshStandardMaterial({color:0x10191e,roughness:.98,metalness:0}),
    officeBlind:new THREE.MeshStandardMaterial({color:0x737d80,roughness:.94,metalness:0}),
    officeCeilingCavity:new THREE.MeshStandardMaterial({color:0x20272a,roughness:1,metalness:0}),
    officeCarpetWear:new THREE.MeshStandardMaterial({color:0x46515a,roughness:1,metalness:0,transparent:true,opacity:.12,depthWrite:false,side:THREE.DoubleSide}),
    officePaper:new THREE.MeshStandardMaterial({color:0xb9b9ae,roughness:.98,metalness:0,side:THREE.DoubleSide}),
    officeCubicle:new THREE.MeshStandardMaterial({color:0x737d7d,roughness:.92,metalness:0}),
    officeFileCabinet:new THREE.MeshStandardMaterial({color:0x7b8180,roughness:.76,metalness:.18}),
    officeWindowGlass:new THREE.MeshPhysicalMaterial({color:0x83939a,roughness:.2,metalness:.04,transparent:true,opacity:.76,clearcoat:.75,clearcoatRoughness:.12,depthWrite:false,side:THREE.DoubleSide}),
    officeWindowStreak:new THREE.MeshStandardMaterial({color:0xb8c4c7,roughness:.24,metalness:0,transparent:true,opacity:.56,depthWrite:false}),
    indicator:new THREE.MeshStandardMaterial({color:0xff8a3c,roughness:.35,metalness:.1,emissive:0xff5d14,emissiveIntensity:2.2})
  };
  const worldUvSizes={
    wall:2.4,wall2:2.4,wallBottom:2.4,wallBottom2:2.4,
    redWall:2.4,manilaWall:2.4,concrete:2.4,level1Pillar:2.4,
    maintenanceWall:1.4,brickWall:1.4,
    metal:1.25,rustMetal:1.25,pole:1.2,pillar:1.2,
    crate:.9,stairs:1.8,trim:1.0,trimTop:1.0,redFloor:2.4,
    officeWood:1.8,mahogany:1.8,officePlastic:2.4,officeCeilingTile:2.1,
    asphalt:3.0,wetAsphalt:3.0,sidewalk:2.4,lawn:1.5,farmDirt:2.4,
    suburbSiding0:2.4,suburbSiding1:2.4,suburbSiding2:2.4,suburbSiding3:2.4,
    suburbRoof0:2.4,suburbRoof1:2.4,suburbRoof2:2.4,suburbTrim:1.0,suburbWindow:1.0,
    suburbDoor:1.4,suburbGarage:1.4,suburbDriveway:2.4,suburbFence:1.2,suburbBin:1.0
  };
  for(const [key,tileSize] of Object.entries(worldUvSizes)){
    const material=library[key];
    if(material)material.userData.backroomsUvTileSize=tileSize;
  }
  return library;
}

export function box(parent,geometry,material,x,y,z,rx=0,ry=0,rz=0){
  const m=new THREE.Mesh(tileGeometryUV(geometry,material),material);m.position.set(x,y,z);m.rotation.set(rx,ry,rz);parent.add(m);return m;
}

export function makePropSet(parent,level,library,rng,x,z){
  if(rng()<.09 && level.id!=="0"){
    box(parent,new THREE.BoxGeometry(.8,.7,.8),library.crate,x,.35,z);
    box(parent,new THREE.BoxGeometry(.86,.06,.86),library.metal,x,.72,z);
  }
  if(rng()<level.pipeChance){
    const pipe=new THREE.Mesh(tileGeometryUV(new THREE.CylinderGeometry(.09,.09,4.4,8),library.metal),library.metal);
    pipe.rotation.z=Math.PI/2;pipe.position.set(x,2.7,z);parent.add(pipe);
  }
}
