import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { MTLLoader } from "three/addons/loaders/MTLLoader.js";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import { USDLoader } from "three/addons/loaders/USDLoader.js";

const MODEL_BASE = new URL("../assets/entities/", import.meta.url).href;
const SUPPORTED_FORMATS = Object.freeze(["fbx","glb","gltf","obj","usdz"]);
const DEFAULT_FILE_ORDER = Object.freeze(["fbx","glb","gltf","obj","usdz"]);

// GLB assets come from different source projects and use inconsistent authoring
// scales. These are intentional in-game display heights (world units), audited
// against each committed model's actual bounds instead of assuming its source units.
const ENTITY_MODEL_TARGET_HEIGHTS = Object.freeze({
  bacteria: 3.0, // Fallback for a standard Level 0 room; runtime fits Bacteria to the active ceiling
  deathmoth: 3.6,
  duller: 2.8,
  faceling: 3.2,
  hound: 2.7,
  partygoer: 3.4,
  skinstealer: 3.4,
  smiler: 2.0
});
const ENTITY_MODEL_TARGET_WIDTHS = Object.freeze({
  bacteria: 1.15
});
const ENTITY_MODEL_YAWS = Object.freeze({
  smiler: Math.PI / 2,
  // Source Skin-Stealer GLB faces -Z; default Math.PI makes it walk backwards.
  skinstealer: 0,
  hound: Math.PI,          // keep current if already correct; override if needed
  deathmoth: Math.PI,
  faceling: Math.PI,
  partygoer: Math.PI,
  duller: Math.PI,
  bacteria: Math.PI
});

export const ENTITY_MODEL_SOURCES = Object.freeze({
  smiler: { files:["smiler.fbx","smiler.glb","smiler.gltf","smiler.obj","smiler.usdz"], creator:"🇧🇷 Fog 🇧🇷", license:"CC BY 4.0", source:"https://sketchfab.com/3d-models/smiler-entity3-backrooms-994d17d347da4806968bb8ed9af5dedd" },
  hound: { files:["hound.fbx","hound.glb","hound.gltf","hound.obj","hound.usdz"], creator:"🇧🇷 Fog 🇧🇷", license:"CC BY 4.0", source:"https://sketchfab.com/3d-models/hound-backrooms-b835cbb0440942a0856da6cefd365d38" },
  skinstealer: { files:["skinstealer.fbx","skinstealer.glb","skinstealer.gltf","skinstealer.obj","skinstealer.usdz"], creator:"Speed12 / RocketOfficial", license:"CC BY 4.0", source:"https://sketchfab.com/3d-models/skin-stealer-the-backrooms-blender-302-c0db7c843ce44bb0a86a0b3a7d7884e1" },
  duller: { files:["duller.fbx","duller.glb","duller.gltf","duller.obj","duller.usdz"], creator:"Hunter198511", license:"CC BY 4.0", source:"https://sketchfab.com/3d-models/backrooms-entity-6-duller-84d9383ca8dc4bdbbeba87dae49ccecb" },
  deathmoth: { files:["deathmoth.fbx","deathmoth.glb","deathmoth.gltf","deathmoth.obj","deathmoth.usdz"], creator:"Bittergiggle Playz [OFFICIAL]", license:"CC BY 4.0", source:"https://sketchfab.com/3d-models/deathmoth-backrooms-6101e3e3991545d6a8cce026fb2a51b2" },
  faceling: { files:["faceling.fbx","faceling.glb","faceling.gltf","faceling.obj","faceling.usdz"], creator:"TacoModels / original model by AlanH1213", license:"CC BY 4.0", source:"https://sketchfab.com/3d-models/backrooms-faceling-ps1psx-style-76ff872b6d12402ba6d363c6d16f64c7" },
  partygoer: { files:["partygoer.fbx","partygoer.glb","partygoer.gltf","partygoer.obj","partygoer.usdz"], creator:"bigdowsey", license:"CC BY 4.0", source:"https://sketchfab.com/3d-models/the-partygoer-backrooms-entity-0593ef4788b146e4b2f820b10245a948" },
  bacteria: { files:["bacteria-animation-pack.glb","bacteria-roof-v2.glb","bacteria.fbx","bacteria.gltf","bacteria.obj","bacteria.usdz"], creator:"User-provided KinemIQ Bacteria model; legacy fallback by Unschooling with Fin", license:"Primary model license not supplied; legacy fallback CC BY 4.0", source:"" }
});

function normalizeClipName(name){ return String(name||"").toLowerCase().replace(/[^a-z0-9]/g,""); }
function collectEntityRig(root,type){
  if(type!=="faceling")return null;
  const roles={leftThigh:[],rightThigh:[],leftCalf:[],rightCalf:[],leftFoot:[],rightFoot:[],
    leftShoulder:[],rightShoulder:[],leftForearm:[],rightForearm:[],spine:[],neck:[],head:[]};
  root.traverse(object=>{
    if(!object.isBone)return;
    const name=normalizeClipName(object.name);
    const add=(role)=>roles[role].push({bone:object,rest:object.rotation.clone()});
    if(name.includes("thighl"))add("leftThigh");
    else if(name.includes("thighr"))add("rightThigh");
    else if(name.includes("calfl"))add("leftCalf");
    else if(name.includes("calfr"))add("rightCalf");
    else if(name.includes("footl"))add("leftFoot");
    else if(name.includes("footr"))add("rightFoot");
    else if(name.includes("shoulderl"))add("leftShoulder");
    else if(name.includes("shoulderr"))add("rightShoulder");
    else if(name.includes("foearml")||name.includes("forearml"))add("leftForearm");
    else if(name.includes("foearmr")||name.includes("forearmr"))add("rightForearm");
    else if(name.includes("spine"))add("spine");
    else if(name.includes("neck"))add("neck");
    else if(name.includes("head"))add("head");
  });
  const usable=Object.values(roles).some(group=>group.length);
  return usable?roles:null;
}
function pickClip(clips,names){
  const wanted=names.map(normalizeClipName);
  return clips.find(c=>wanted.some(n=>normalizeClipName(c.name).includes(n)))||null;
}

function asLoadedAsset(root,animations=[],format,file){
  return {scene:root,animations:Array.isArray(animations)?animations:[],format,file};
}

function loadWith(loader,url){
  return new Promise((resolve,reject)=>{
    loader.load(url,asset=>resolve(asset),undefined,error=>reject(error||new Error("Model failed to load: "+url)));
  });
}

export class EntityModelLibrary{
  constructor(game){
    this.game=game;
    this.gltfLoader=new GLTFLoader();
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    this.fbxLoader=new FBXLoader();
    this.objLoader=new OBJLoader();
    this.mtlLoader=new MTLLoader();
    this.usdLoader=new USDLoader();
    this.cache=new Map();
  }

  async loadOne(file){
    const url=new URL(file,MODEL_BASE).href;
    const format=file.split(".").pop().toLowerCase();
    if(format==="glb"||format==="gltf"){
      const asset=await loadWith(this.gltfLoader,url);
      return asLoadedAsset(asset.scene,asset.animations,"gltf",file);
    }
    if(format==="fbx"){
      const asset=await loadWith(this.fbxLoader,url);
      return asLoadedAsset(asset,asset.animations||[],"fbx",file);
    }
    if(format==="obj"){
      // OBJ is static. If a matching MTL exists, use it so downloaded
      // Sketchfab OBJ packages keep their original materials/textures.
      const mtlFile=file.replace(/\.obj$/i,".mtl");
      try{
        const materials=await loadWith(this.mtlLoader,new URL(mtlFile,MODEL_BASE).href);
        materials.preload();
        this.objLoader.setMaterials(materials);
      }catch{
        // A standalone OBJ is valid too. OBJLoader will use its fallback material.
        this.objLoader.setMaterials(null);
      }
      const asset=await loadWith(this.objLoader,url);
      return asLoadedAsset(asset,[],"obj",file);
    }
    if(format==="usdz"){
      const asset=await loadWith(this.usdLoader,url);
      return asLoadedAsset(asset,[],"usdz",file);
    }
    throw new Error("Unsupported entity model format: "+format);
  }

  async load(type){
    const source=ENTITY_MODEL_SOURCES[type];
    if(!source?.files?.length)return null;
    if(this.cache.has(type))return this.cache.get(type);

    const promise=(async()=>{
      const errors=[];
      // Prefer FBX first because it is the most likely of these downloads
      // to preserve the rig/animation clips, then use the web-friendly formats.
      const files=[...source.files].sort((a,b)=>{
        const ai=DEFAULT_FILE_ORDER.indexOf(a.split(".").pop().toLowerCase());
        const bi=DEFAULT_FILE_ORDER.indexOf(b.split(".").pop().toLowerCase());
        return ai-bi;
      });
      for(const file of files){
        try{
          const asset=await this.loadOne(file);
          console.info("[Backrooms] Loaded entity model:",type,file,asset.format,asset.animations.length?"with animations":"static");
          return asset;
        }catch(error){
          errors.push(file+": "+(error?.message||error));
        }
      }
      console.warn("[Backrooms] No supported entity model found; using procedural fallback:",type,errors);
      return null;
    })();

    this.cache.set(type,promise);
    return promise;
  }

  async attach(entity){
    const asset=await this.load(entity.type);
    if(!asset||!entity.group.parent)return false;

    let root,container,model,normalizedRoot,visibleRenderableMeshes=[];
    try{
      if(!asset.scene?.isObject3D)throw new Error("Loaded asset has no valid Three.js scene");
      // Clone cached content per entity. Never re-parent the shared cached scene.
      root=cloneSkeleton(asset.scene);
      if(!root?.isObject3D)throw new Error("Could not clone the loaded scene");

      // The source Bacteria GLB has a detached export mesh (glTF node
      // Object_166 / mesh Cube.016_Material.002_0) suspended ~55 source units
      // above the rig. GLTFLoader exposes the node as Object_166 and leaves the
      // geometry name blank, so checking only the Blender mesh name misses it.
      // Exclude it by both source identity and its transformed world-space bounds
      // before normalizing the creature. Local accessor bounds are normalized
      // signed-short values, so a local-coordinate >100 check cannot catch it.
      if(entity.type==="bacteria"){
        root.updateMatrixWorld(true);
        root.traverse(object=>{
          if(!object.isMesh||!object.geometry)return;
          const sourceName=[object.name,object.geometry.name,object.userData?.name].filter(Boolean).join(" ");
          if(/Object_166|Cube\.016_Material\.002_0/i.test(sourceName)){
            object.visible=false;
            object.userData.backroomsExportArtifact=true;
            return;
          }
          const worldBounds=new THREE.Box3().setFromObject(object,object.isSkinnedMesh===true);
          if(worldBounds.isEmpty())return;
          const worldSize=worldBounds.getSize(new THREE.Vector3());
          const worldCenter=worldBounds.getCenter(new THREE.Vector3());
          // Repacked copies can rename the stray node; this catches the same
          // detached outlier without relying on compressed accessor values.
          if(Math.abs(worldCenter.y)>8||worldSize.y>12||Math.max(worldSize.x,worldSize.z)>14){
            object.visible=false;
            object.userData.backroomsExportArtifact=true;
          }
        });
      }

      const isVisibleRenderableMesh=object=>{
        if(!object.isMesh||!object.geometry?.attributes?.position?.count)return false;
        let ancestor=object;
        while(ancestor){
          if(!ancestor.visible)return false;
          if(ancestor===root)break;
          ancestor=ancestor.parent;
        }
        const materials=Array.isArray(object.material)?object.material:[object.material];
        return !(materials.length&&materials.every(material=>!material||material.visible===false||(material.opacity??1)<=0));
      };

      let meshCount=0;
      visibleRenderableMeshes=[];
      root.traverse(object=>{
        if(!isVisibleRenderableMesh(object))return;
        meshCount++;
        visibleRenderableMeshes.push(object);
        object.castShadow=false;
        object.receiveShadow=true;
        object.frustumCulled=true;
        const materials=Array.isArray(object.material)?object.material:[object.material];
        for(const material of materials){
          if(!material)continue;
          if(material.map)material.map.colorSpace=THREE.SRGBColorSpace;
          material.needsUpdate=true;
        }
      });
      if(meshCount===0)throw new Error("Loaded model contains no visible renderable mesh geometry");

      // Work in the importer's original world transform before choosing a scale.
      root.updateMatrixWorld(true);
      const visibleBounds=new THREE.Box3();
      root.traverse(object=>{
        if(!isVisibleRenderableMesh(object))return;
        // Skinned meshes need precise vertex bounds; their bind-pose box can badly misrepresent the animated creature.
        const meshBounds=new THREE.Box3().setFromObject(object,object.isSkinnedMesh===true);
        if(!meshBounds.isEmpty())visibleBounds.union(meshBounds);
      });
      if(visibleBounds.isEmpty())throw new Error("Loaded model has empty visible bounds");

      const size=visibleBounds.getSize(new THREE.Vector3());
      if(!Number.isFinite(size.y)||size.y<=.001)throw new Error("Loaded model has no usable visible height");

      // Source models use inconsistent authoring scales. Normalize height and any
      // explicit horizontal footprint independently.
      const levelRoofHeight=this.game.level?.wallHeight;
      const targetHeight=entity.type==="bacteria"&&Number.isFinite(levelRoofHeight)?Math.max(2.8,Math.min(4.2,levelRoofHeight*.92)):(ENTITY_MODEL_TARGET_HEIGHTS[entity.type]||Math.max(.55,entity.group.userData.height||1.8));
      const targetWidth=ENTITY_MODEL_TARGET_WIDTHS[entity.type]||null;
      const heightScale=targetHeight/size.y;
      const sourceHorizontalSize=Math.max(size.x,size.z);
      if(!Number.isFinite(heightScale)||heightScale<=0)throw new Error("Loaded model has an invalid height scale");
      if(!Number.isFinite(sourceHorizontalSize)||sourceHorizontalSize<=.001)throw new Error("Loaded model has no usable horizontal bounds");
      const horizontalScale=targetWidth?Math.max(heightScale,targetWidth/sourceHorizontalSize):heightScale;
      if(!Number.isFinite(horizontalScale)||horizontalScale<=0)throw new Error("Loaded model has an invalid horizontal scale");
      const displayScaleXZ=horizontalScale*sourceHorizontalSize;
      if(!Number.isFinite(displayScaleXZ)||displayScaleXZ<=0)throw new Error("Loaded model has an invalid display scale");

      // Normalize the imported asset to unit dimensions, then apply the intended
      // in-game display dimensions on the outer container. This keeps displayed
      // scale values meaningful instead of exposing a tiny correction factor
      // caused by the source GLB being authored in unusually large units.
      const sourceCenter=visibleBounds.getCenter(new THREE.Vector3());
      container=new THREE.Group();
      container.scale.set(displayScaleXZ,targetHeight,displayScaleXZ);
      container.rotation.y=ENTITY_MODEL_YAWS[entity.type]??Math.PI;
      normalizedRoot=new THREE.Group();
      normalizedRoot.scale.set(1/sourceHorizontalSize,1/size.y,1/sourceHorizontalSize);
      normalizedRoot.position.set(-sourceCenter.x/sourceHorizontalSize,-visibleBounds.min.y/size.y,-sourceCenter.z/sourceHorizontalSize);
      normalizedRoot.add(root);
      container.add(normalizedRoot);

      // A scale track on the common parent of every visible mesh is a model
      // transform, not limb animation, and must not shrink the whole entity.
      const isSharedModelTransform=target=>!!target&&visibleRenderableMeshes.every(mesh=>{
        let ancestor=mesh;
        while(ancestor){
          if(ancestor===target)return true;
          ancestor=ancestor.parent;
        }
        return false;
      });

      const sourceClips=Array.isArray(asset.animations)?asset.animations:[];
      let ignoredRootScaleTracks=0;
      // The container owns the model's normalized world scale. Some imported
      // clips also animate the scene/armature root scale, which can shrink an
      // otherwise correctly normalized creature to a tiny figure.
      const clips=sourceClips.map(clip=>{
        const safeClip=clip.clone();
        safeClip.tracks=safeClip.tracks.filter(track=>{
          if(entity.type==="bacteria"&&track.name==="Bone001_03.position")return false;
          if(track.name!=="scale"&&!track.name.endsWith(".scale"))return true;
          let target=root;
          if(track.name!=="scale"){
            let parsed;
            try{parsed=THREE.PropertyBinding.parseTrackName(track.name)}catch{return true}
            if(parsed.propertyName!=="scale")return true;
            target=THREE.PropertyBinding.findNode(root,parsed.nodeName);
          }
          // Keep bone-local scale animation; only strip scale keys on a node that
          // is a common transform for every visible mesh, since that key can shrink
          // the entire creature and defeat the display normalization.
          if(!target||!isSharedModelTransform(target))return true;
          ignoredRootScaleTracks++;
          return false;
        });
        safeClip.resetDuration();
        return safeClip;
      }).filter(clip=>clip.tracks.length>0&&Number.isFinite(clip.duration)&&clip.duration>.001);
      if(ignoredRootScaleTracks)console.info("[Backrooms] Ignored model scale animation tracks:",entity.type,ignoredRootScaleTracks);
      const usesKinemIQBacteria=entity.type==="bacteria"&&clips.some(clip=>normalizeClipName(clip.name)==="bacteriaidle");
      const mixer=clips.length?new THREE.AnimationMixer(root):null;
      model={root,container,mixer,clips,format:asset.format,file:asset.file,targetHeight,targetWidth,scale:targetHeight,horizontalScale:displayScaleXZ,sourceCenter:sourceCenter.clone(),sourceHeight:size.y,sourceHorizontalSize,actions:new Map(),current:null,ready:true,pendingClip:null,pendingTime:0,animationSet:usesKinemIQBacteria?"kinemiq":"legacy",stableMode:usesKinemIQBacteria?"idle":"stalk",pendingMode:usesKinemIQBacteria?"idle":"stalk",transition:null,completedClips:new Set()};
      model.rig=collectEntityRig(root,entity.type);
      if(mixer)mixer.addEventListener("finished",event=>{
        const finishedName=normalizeClipName(event.action?.getClip?.().name);
        for(const clipName of ["jumpscare","bendingoverscene","chasesceneend"]){
          if(finishedName.includes(clipName))model.completedClips.add(clipName);
        }
        if(model.animationSet==="kinemiq"&&finishedName.startsWith("bacteria"))model.completedClips.add(finishedName);
      });
      if(mixer)for(const clip of clips){
        const action=mixer.clipAction(clip);
        if(entity.type==="bacteria"){
          const clipName=normalizeClipName(clip.name);
          if(model.animationSet==="kinemiq"){
            const loopingClips=new Set(["bacteriaidle","bacteriastalking","bacteriasearching","bacteriarunloop","bacteriacrawlloop","bacteriachaseidle","bacteriafallbackwardloop","bacteriafallbackwardloopalternate"]);
            const shouldLoop=loopingClips.has(clipName);
            action.timeScale=1;
            action.setLoop(shouldLoop?THREE.LoopRepeat:THREE.LoopOnce,shouldLoop?Infinity:1);
            action.clampWhenFinished=!shouldLoop;
          }else if(clipName.includes("bendingoverscene")){
            action.timeScale=.24;
            action.setLoop(THREE.LoopRepeat,Infinity);
          }else{
            action.timeScale=clipName.includes("jumpscare")?.68:.52;
            action.setLoop(THREE.LoopOnce,1);
            action.clampWhenFinished=true;
          }
        }
        model.actions.set(clip.name,action);
      }
    }catch(error){
      // Keep the original procedural children untouched if a GLB is corrupt,
      // empty, unsupported, or otherwise unusable.
      console.warn("[Backrooms] Entity model unusable; preserving procedural fallback:",entity.type,asset.file,error);
      return false;
    }

    // Swap only after cloning, bounds validation, and mixer setup all succeed.
    // A failed model can never erase the built-in procedural entity.
    for(const child of [...entity.group.children])entity.group.remove(child);
    entity.group.add(container);
    // Start the real continuous Bacteria clip before evaluating its skinned
    // bounds. The source stalkingpose clip is a zero-duration static pose and
    // was filtered above, so bendingOverScene is the usable looping idle.
    if(entity.type==="bacteria"&&model.mixer){
      const initialClip=pickClip(model.clips,model.animationSet==="kinemiq"?["Bacteria_Idle"]:["bendingOverScene"]);
      if(initialClip){const action=model.actions.get(initialClip.name);if(action){action.play();model.current=action}}
      model.mixer.update(0);
      entity.group.updateMatrixWorld(true);
      root.traverse(object=>{if(object.isSkinnedMesh)object.skeleton.update()});
      const posedBounds=new THREE.Box3();
      for(const mesh of visibleRenderableMeshes){
        const meshBounds=new THREE.Box3().setFromObject(mesh,mesh.isSkinnedMesh===true);
        if(!meshBounds.isEmpty())posedBounds.union(meshBounds);
      }
      if(!posedBounds.isEmpty()){
        const relativeCenter=posedBounds.getCenter(new THREE.Vector3()).sub(entity.group.position);
        const correction=new THREE.Vector3(-relativeCenter.x,-(posedBounds.min.y-entity.group.position.y),-relativeCenter.z);
        correction.applyQuaternion(entity.group.getWorldQuaternion(new THREE.Quaternion()).invert());
        correction.applyQuaternion(container.quaternion.clone().invert());
        correction.divide(container.scale);
        normalizedRoot.position.add(correction);
        normalizedRoot.updateMatrix();
        entity.group.updateMatrixWorld(true);
      }
    }
    entity.model=model;
    entity.group.userData.height=model.targetHeight;
    entity.group.userData.modelWidth=model.targetWidth??null;
    if(model.mixer)this.play(entity,entity.type==="bacteria"?(model.animationSet==="kinemiq"?["Bacteria_Idle"]:["bendingOverScene"]):["idle","stand","breath"]);
    entity.group.userData.realModel=true;
    entity.group.userData.modelFormat=asset.format;
    console.info("[Backrooms] Attached entity model:",entity.type,asset.file,"height",model.targetHeight,"width",model.targetWidth??"auto","units","scaleY",Number(model.container.scale.y.toFixed(3)),"scaleXZ",Number(model.container.scale.x.toFixed(3)),"sourcePivot",model.sourceCenter.toArray().map(v=>Number(v.toFixed(2))));
    return true;
  }

  play(entity,names){
    const model=entity.model;
    if(!model?.mixer)return;
    const clip=pickClip(model.clips,names);
    if(!clip)return;
    if(model.current===model.actions.get(clip.name))return;
    const next=model.actions.get(clip.name);
    if(!next)return;
    const previous=model.current;
    next.reset();
    if(previous)next.crossFadeFrom(previous,entity.type==="bacteria"?0.32:0.12,false).play();
    else next.play();
    model.current=next;
  }

  updateKinemIQBacteria(entity,dt){
    const model=entity.model;
    const state=entity.state;
    if(state==="attack"||state==="frenzy"){
      model.transition=null;
      const name=state==="frenzy"?"Bacteria_Jumpscare":"Bacteria_Attack_Lunge";
      const clip=pickClip(model.clips,[name]);
      if(clip){
        if(!model.completedClips.has(normalizeClipName(clip.name)))this.play(entity,[clip.name]);
      }else this.play(entity,["Bacteria_Idle"]);
      model.container.position.y=0;
      model.container.rotation.set(0,0,0);
      return;
    }

    const observedMode=state==="crawl"?"crawl":state==="crouch"?"crouch":state==="chase"?"chase":(state==="investigate"||state==="alert")?"investigate":state==="stalk"?"stalk":"idle";
    if(observedMode===model.stableMode){
      model.pendingMode=observedMode;model.pendingTime=0;
    }else if(observedMode!==model.pendingMode){
      model.pendingMode=observedMode;model.pendingTime=0;
    }else model.pendingTime+=dt;

    const transitionNames={run_start:"Bacteria_Run_Start",run_end:"Bacteria_Run_End",crawl_start:"Bacteria_Crawl_Start",crawl_end:"Bacteria_Crawl_End",crouch_start:"Bacteria_Crouch_Start",crouch_end:"Bacteria_Crouch_End"};
    const activeTransition=transitionNames[model.transition];
    const activeTransitionClip=activeTransition&&pickClip(model.clips,[activeTransition]);
    const transitionPlaying=!!activeTransitionClip&&!model.completedClips.has(normalizeClipName(activeTransitionClip.name));
    const stableFor=(observedMode==="chase"||observedMode==="crawl"||observedMode==="crouch")?.35:.85;

    // Let authored one-shot transitions finish. AI visibility can flicker at
    // thresholds; the latest stable mode is queued instead of cutting the clip.
    if(model.pendingTime>=stableFor&&!transitionPlaying){
      const previousMode=model.stableMode;
      model.stableMode=model.pendingMode;model.pendingTime=0;model.completedClips.clear();
      if(previousMode==="chase"&&model.stableMode!=="chase")model.transition="run_end";
      else if(previousMode==="crawl"&&model.stableMode!=="crawl")model.transition="crawl_end";
      else if(previousMode==="crouch"&&model.stableMode!=="crouch")model.transition="crouch_end";
      else if(previousMode!=="chase"&&model.stableMode==="chase")model.transition="run_start";
      else if(previousMode!=="crawl"&&model.stableMode==="crawl")model.transition="crawl_start";
      else if(previousMode!=="crouch"&&model.stableMode==="crouch")model.transition="crouch_start";
      else model.transition=null;
    }

    if(model.transition){
      const transitionClip=pickClip(model.clips,[transitionNames[model.transition]]);
      if(!transitionClip||model.completedClips.has(normalizeClipName(transitionClip.name)))model.transition=null;
      else this.play(entity,[transitionClip.name]);
    }

    if(!model.transition){
      let desired=["Bacteria_Idle"];
      if(model.stableMode==="chase")desired=entity.motion>.16?["Bacteria_Run_Loop"]:["Bacteria_Idle"];
      else if(model.stableMode==="investigate")desired=["Bacteria_Searching"];
      else if(model.stableMode==="stalk")desired=["Bacteria_Stalking"];
      else if(model.stableMode==="crawl")desired=["Bacteria_Crawl_Loop"];
      else if(model.stableMode==="crouch")desired=["Bacteria_Crouch_Start"];
      this.play(entity,desired);
    }

    // The exported clips contain their own body motion; do not layer the old procedural bob over them.
    model.container.position.y=0;
    model.container.rotation.set(0,0,0);
  }

  update(entity,dt){
    const model=entity.model;
    if(!model)return;
    if(model.mixer){
      const state=entity.state;
      if(entity.type==="bacteria"&&model.animationSet==="kinemiq"){
        this.updateKinemIQBacteria(entity,dt);
      }else if(entity.type==="bacteria"){
        // Line of sight/noise can flicker each frame. Require a stable AI mode before switching clips.
        const observedMode=state==="frenzy"?"frenzy":state==="chase"?"chase":(state==="investigate"||state==="alert")?"investigate":"stalk";
        if(observedMode===model.stableMode){
          model.pendingMode=observedMode;model.pendingTime=0;
        }else if(observedMode!==model.pendingMode){
          model.pendingMode=observedMode;model.pendingTime=0;
        }else{
          model.pendingTime+=dt;
          const stableFor=(observedMode==="chase"||observedMode==="frenzy")?.35:0.85;
          if(model.pendingTime>=stableFor){
            model.stableMode=observedMode;model.pendingTime=0;model.completedClips.clear();
          }
        }
        // These source clips are cinematic one-shots, not walk cycles. Once each
        // has finished, return to the continuous stalking pose until the AI mode changes.
        let desiredName="bendingOverScene";
        if(model.stableMode==="chase"&&!model.completedClips.has("chasesceneend"))desiredName="chaseSceneEnd";
        else if(model.stableMode==="frenzy"&&!model.completedClips.has("jumpscare"))desiredName="JUMPSCARE";
        const desired=pickClip(model.clips,[desiredName])||pickClip(model.clips,["bendingOverScene"]);
        if(desired)this.play(entity,[desired.name]);
        if(model.current&&normalizeClipName(model.current.getClip().name).includes("bendingoverscene")){
          // No dedicated run cycle in the source GLB; drive the continuous pose harder while chasing
          // so the creature reads as running instead of sliding.
          model.current.timeScale = state==="frenzy" ? 0.92 : state==="chase" ? 0.78 : 0.24;
        }
        const chaseLike = state==="chase" || state==="frenzy";
        model.phase = (model.phase||0) + dt * (chaseLike ? 11.5 : 1.4);
        // Stronger vertical bob + slight forward lean to sell running motion.
        model.container.position.y = Math.sin(model.phase) * (chaseLike ? 0.055 : 0.018);
        model.container.rotation.z = Math.sin(model.phase * 0.63) * (chaseLike ? 0.045 : 0.018);
        if(chaseLike) model.container.rotation.x = -0.06 + Math.sin(model.phase * 0.5) * 0.02;
        else model.container.rotation.x = 0;
      }else{
        // Prefer real clips when the GLB has them; otherwise fall through to procedural motion.
        if(state==="chase"||state==="frenzy")this.play(entity,["run","sprint","attack","walk","idle"]);
        else if(state==="investigate"||state==="alert")this.play(entity,["walk","look","idle"]);
        else if(state==="stalk")this.play(entity,["walk","creep","idle"]);
        else this.play(entity,["idle","stand","breath","walk"]);
      }
      model.mixer.update(dt);
    }
    // KinemIQ Bacteria clips animate the full rig. Do not layer the old procedural gait
    // over those tracks; other entities and the legacy Bacteria fallback keep this behavior.
    if(!(entity.type==="bacteria"&&model.animationSet==="kinemiq")){
    // Procedural locomotion for every entity (especially static GLBs with no usable clips).
    // Gives weight and life even when the source model is a single T-pose or idle pose.
    const state = entity.state || "idle";
    const moving = state === "chase" || state === "frenzy" || state === "investigate" || state === "alert" || state === "stalk";
    const chaseLike = state === "chase" || state === "frenzy";
    model.phase = (model.phase || 0) + dt * (chaseLike ? 9.5 : moving ? 4.2 : 1.1);
    const ampY = chaseLike ? 0.048 : moving ? 0.028 : 0.012;
    const ampZ = chaseLike ? 0.038 : moving ? 0.022 : 0.01;
    if (model.container) {
      model.container.position.y = Math.sin(model.phase) * ampY;
      model.container.rotation.z = Math.sin(model.phase * 0.71) * ampZ;
      if (chaseLike) model.container.rotation.x = -0.05 + Math.sin(model.phase * 0.48) * 0.018;
      else if (moving) model.container.rotation.x = -0.02;
      else model.container.rotation.x = 0;
    }
    if(model.rig){
      const stride=chaseLike?.78:moving?.38:.035;
      const swing=Math.sin(model.phase),lift=Math.max(0,Math.cos(model.phase));
      const pose=(role,x=0,y=0,z=0)=>{
        for(const entry of model.rig[role]||[]){
          const r=entry.rest,b=entry.bone;
          b.rotation.set(r.x+x,r.y+y,r.z+z);
        }
      };
      pose("leftThigh",swing*stride);
      pose("rightThigh",-swing*stride);
      pose("leftCalf",lift*stride*.48);
      pose("rightCalf",(1-lift)*stride*.48);
      pose("leftFoot",-lift*stride*.18);
      pose("rightFoot",-(1-lift)*stride*.18);
      pose("leftShoulder",-swing*stride*.3);
      pose("rightShoulder",swing*stride*.3);
      pose("leftForearm",.08+lift*stride*.12);
      pose("rightForearm",.08+(1-lift)*stride*.12);
      pose("spine",0,0,Math.sin(model.phase*.5)*(chaseLike?.055:.018));
      pose("neck",Math.sin(model.phase*.5)*(chaseLike?.045:.012));
      pose("head",-Math.sin(model.phase*.5)*(chaseLike?.065:.018));
    }
    }
  }
}
