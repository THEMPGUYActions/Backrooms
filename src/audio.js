const AUDIO_BASE=new URL("../assets/audio/",import.meta.url).href;
const RED_ZONE_AUDIO=new URL("../assets/RedZone.ogg",import.meta.url).href;
const CAMERAMAN_ALERT_AUDIO=Object.freeze([1,2,3].map(i=>AUDIO_BASE+"cameraman/cameraman-alert-"+i+".mp3"));

export const BACKROOMS_AUDIO_SOURCES=Object.freeze({
  ambient_horror:AUDIO_BASE+"ambient_horror.ogg",
  electric_buzz:AUDIO_BASE+"electric_buzz.ogg",
  level2_machinery:AUDIO_BASE+"level2_machinery.ogg",
  ocean_waves:AUDIO_BASE+"ocean_waves.ogg",
  field_wind:AUDIO_BASE+"field_wind.ogg",
  field_rain:AUDIO_BASE+"field_rain.ogg",
  cave_ambience:AUDIO_BASE+"cave_ambience.ogg",
  poolroom_ambience:AUDIO_BASE+"poolroom_ambience.ogg",
  transformer_hum:AUDIO_BASE+"transformer_hum.ogg",
  industrial_switch:AUDIO_BASE+"industrial_switch.ogg",
  steam_hiss:AUDIO_BASE+"steam_hiss.ogg",
  door_creak:AUDIO_BASE+"door_creak.ogg",
  entity_growl:AUDIO_BASE+"entity_growl.ogg",
  hound_bark:AUDIO_BASE+"hound_bark.ogg",
  deathmoth_wings:AUDIO_BASE+"deathmoth_wings.ogg",
  partygoer_laugh:AUDIO_BASE+"partygoer_laugh.ogg",
  skinstealer_sigh:AUDIO_BASE+"skinstealer_sigh.ogg",
  wretch_howl:AUDIO_BASE+"wretch_howl.ogg",
  footsteps:Object.freeze([
    AUDIO_BASE+"footstep_01.ogg",
    AUDIO_BASE+"footstep_02.ogg",
    AUDIO_BASE+"footstep_03.ogg",
    AUDIO_BASE+"footstep_04.ogg",
    AUDIO_BASE+"footstep_05.ogg",
    AUDIO_BASE+"footstep_06.ogg"
  ]),
  footstepsConcrete:Object.freeze(Array.from({length:6},(_,i)=>AUDIO_BASE+"footstep_concrete_0"+(i+1)+".ogg")),
  footstepsWood:Object.freeze(Array.from({length:6},(_,i)=>AUDIO_BASE+"footstep_wood_0"+(i+1)+".ogg"))
});

function clamp(v,a=0,b=1){return Math.max(a,Math.min(b,v))}

export class AudioDirector{
  constructor(){
    this.ctx=null;this.master=null;this.fxBus=null;this.reverb=null;this.delay=null;
    this.ready=false;this.loading=null;this.buffers=new Map();
    this.stepDistance=0;this.ambientTimer=70;this.buzzTimer=11;this.humGain=null;this.lastRareEvent=-Infinity;
    this.levelId="0";this.zoneId="normal";this.levelAmbienceSource=null;this.levelAmbienceGain=null;this.levelAmbienceKey="";this.levelAmbienceTimer=12;
    this.levelRainSource=null;this.levelRainGain=null;
    this.blackoutBedSource=null;this.blackoutBedGain=null;this.blackoutEventTimer=18+Math.random()*16;
    this.volume=Number(localStorage.getItem("br.volume")??.65);
    this.redZoneSource=null;this.redZoneGain=null;this.redZoneStartedAt=0;this.redZoneDuration=0;this.redZoneLoading=null;
    this.redZoneMedia=null;this.redZoneMediaSource=null;this.redZoneMediaGain=null;this.redZoneMediaUnlocked=false;this.redZoneMetadataPromise=null;this.redZonePrimePromise=null;this.redZoneClockStartedAt=0;
    this.cameramanAlertEnvelopes=new Map();this.cameramanAlertPlaybacks=new Set();this.spatialEmitters=new Set();this.listenerPosition=null;
  }
  createImpulse(seconds=1.6,decay=2.8){
    const length=Math.floor(this.ctx.sampleRate*seconds),buffer=this.ctx.createBuffer(2,length,this.ctx.sampleRate);
    for(let ch=0;ch<2;ch++){
      const data=buffer.getChannelData(ch);
      for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/length,decay);
    }
    return buffer;
  }
  createNoiseLoop(seconds=2){
    const length=Math.floor(this.ctx.sampleRate*seconds),buffer=this.ctx.createBuffer(1,length,this.ctx.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<length;i++){
      const fade=Math.min(1,Math.min(i/4000,(length-i)/4000));
      data[i]=(Math.random()*2-1)*fade;
    }
    return buffer;
  }
  buildCameramanEnvelope(buffer){
    const windowSize=Math.max(1,Math.floor(buffer.sampleRate*.02));
    const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
    const count=Math.ceil(buffer.length/windowSize),envelope=new Float32Array(count);
    let peak=0;
    for(let frame=0;frame<count;frame++){
      const start=frame*windowSize,end=Math.min(buffer.length,start+windowSize);
      let sum=0,samples=0;
      for(const channel of channels)for(let i=start;i<end;i++){const value=channel[i];sum+=value*value;samples++}
      const rms=samples?Math.sqrt(sum/samples):0;
      envelope[frame]=rms;peak=Math.max(peak,rms);
    }
    if(peak>0)for(let i=0;i<envelope.length;i++)envelope[i]/=peak;
    const threshold=.035,requiredFrames=3;
    let onsetFrame=0;
    for(let frame=0;frame<=envelope.length-requiredFrames;frame++){
      if(envelope[frame]>=threshold&&envelope[frame+1]>=threshold&&envelope[frame+2]>=threshold){onsetFrame=frame;break}
    }
    return{levels:envelope,windowSeconds:windowSize/buffer.sampleRate,offset:Math.max(0,onsetFrame*windowSize/buffer.sampleRate-.015)};
  }
  async init(){
    if(this.ready)return;
    if(this.loading){await this.loading;return}
    this.loading=(async()=>{
      if(!this.ctx){
        const Ctx=window.AudioContext||window.webkitAudioContext;
        if(!Ctx)throw new Error("Web Audio API unavailable");
        this.ctx=new Ctx();
      }
      this.master=this.ctx.createGain();this.master.gain.value=this.volume;this.master.connect(this.ctx.destination);
      this.fxBus=this.ctx.createGain();this.fxBus.gain.value=.64;this.fxBus.connect(this.master);
      this.reverb=this.ctx.createConvolver();this.reverb.buffer=this.createImpulse();
      const reverbGain=this.ctx.createGain();reverbGain.gain.value=.24;this.reverb.connect(reverbGain).connect(this.fxBus);
      this.delay=this.ctx.createDelay(.8);this.delay.delayTime.value=.24;
      const feedback=this.ctx.createGain();feedback.gain.value=.14;this.delay.connect(feedback).connect(this.delay);
      const delayGain=this.ctx.createGain();delayGain.gain.value=.1;this.delay.connect(delayGain).connect(this.fxBus);

      this.humGain=this.ctx.createGain();this.humGain.gain.value=.008;
      const humFilter=this.ctx.createBiquadFilter();humFilter.type="lowpass";humFilter.frequency.value=520;humFilter.Q.value=.35;
      humFilter.connect(this.humGain).connect(this.master);
      const humMix=this.ctx.createGain();humMix.gain.value=.9;humMix.connect(humFilter);
      const o1=this.ctx.createOscillator();o1.type="sine";o1.frequency.value=60;
      const o1g=this.ctx.createGain();o1g.gain.value=.52;o1.connect(o1g).connect(humMix);
      const o2=this.ctx.createOscillator();o2.type="triangle";o2.frequency.value=120;
      const o2g=this.ctx.createGain();o2g.gain.value=.2;o2.connect(o2g).connect(humMix);
      const o3=this.ctx.createOscillator();o3.type="sine";o3.frequency.value=240;
      const o3g=this.ctx.createGain();o3g.gain.value=.08;o3.connect(o3g).connect(humMix);
      o1.start();o2.start();o3.start();

      const noise=this.ctx.createBufferSource();noise.buffer=this.createNoiseLoop();noise.loop=true;
      const buzzFilter=this.ctx.createBiquadFilter();buzzFilter.type="bandpass";buzzFilter.frequency.value=235;buzzFilter.Q.value=.55;
      const noiseGain=this.ctx.createGain();noiseGain.gain.value=.006;
      noise.connect(buzzFilter).connect(noiseGain).connect(this.humGain);noise.start();

      this.ready=true;

      const entries=[
        ...Object.entries(BACKROOMS_AUDIO_SOURCES).filter(([key,value])=>key!=="footsteps"&&typeof value==="string"),
        ...BACKROOMS_AUDIO_SOURCES.footsteps.map((url,i)=>["footstep_"+String(i+1).padStart(2,"0"),url]),
        ...BACKROOMS_AUDIO_SOURCES.footstepsConcrete.map((url,i)=>["footstep_concrete_"+String(i+1).padStart(2,"0"),url]),
        ...BACKROOMS_AUDIO_SOURCES.footstepsWood.map((url,i)=>["footstep_wood_"+String(i+1).padStart(2,"0"),url]),
        ...CAMERAMAN_ALERT_AUDIO.map((url,i)=>["cameraman_alert_"+(i+1),url])
      ];
      Promise.allSettled(entries.map(async([key,url])=>{
        const response=await fetch(url,{cache:"force-cache"});
        if(!response.ok)throw new Error("HTTP "+response.status);
        const buffer=await this.ctx.decodeAudioData(await response.arrayBuffer());
        this.buffers.set(key,buffer);
        if(key.startsWith("cameraman_alert_"))this.cameramanAlertEnvelopes.set(key,this.buildCameramanEnvelope(buffer));
      })).then(results=>{
        for(let i=0;i<results.length;i++)if(results[i].status==="rejected")console.warn("[Backrooms] Audio asset unavailable; generated fallback remains active.",entries[i]?.[0],results[i].reason);
        this.startLevelAmbience();
      });
    })();
    try{
      await this.loading;
    }finally{
      this.loading=null;
    }
  }
  setVolume(v){
    this.volume=clamp(Number(v));localStorage.setItem("br.volume",this.volume);
    if(this.master)this.master.gain.setTargetAtTime(this.volume,this.ctx.currentTime,.04);
  }
  setLevel(levelId){
    this.levelId=String(levelId??"0");
    this.zoneId="normal";
    this.levelAmbienceTimer=8+Math.random()*12;
    this.startLevelAmbience();
  }
  setZone(zoneId){
    const next=zoneId==="blackout"?"blackout":"normal";
    if(next===this.zoneId)return;
    this.zoneId=next;
    this.blackoutEventTimer=18+Math.random()*18;
    this.startLevelAmbience();
  }
  startBlackoutBed(){
    if(!this.ready||!this.ctx||this.blackoutBedSource)return;
    const source=this.ctx.createBufferSource();source.buffer=this.createNoiseLoop(6);source.loop=true;
    const highpass=this.ctx.createBiquadFilter();highpass.type="highpass";highpass.frequency.value=34;highpass.Q.value=.35;
    const lowpass=this.ctx.createBiquadFilter();lowpass.type="lowpass";lowpass.frequency.value=210;lowpass.Q.value=.4;
    const gain=this.ctx.createGain();gain.gain.value=.0055;
    source.connect(highpass).connect(lowpass).connect(gain);this.connectFx(gain,.08,.035);source.start();
    source.onended=()=>{source.disconnect();highpass.disconnect();lowpass.disconnect();gain.disconnect()};
    this.blackoutBedSource=source;this.blackoutBedGain=gain;
  }
  stopBlackoutBed(){
    const source=this.blackoutBedSource,gain=this.blackoutBedGain;
    if(!source)return;
    this.blackoutBedSource=null;this.blackoutBedGain=null;
    try{
      const now=this.ctx.currentTime;
      gain?.gain.setTargetAtTime(.00001,now,.055);
      source.stop(now+.32);
    }catch{}
  }
  startFieldRain(){
    if(!this.ready||!this.ctx||this.levelId!=="10"||this.levelRainSource)return;
    const buffer=this.buffers.get("field_rain");if(!buffer)return;
    const source=this.ctx.createBufferSource();source.buffer=buffer;source.loop=true;
    const filter=this.ctx.createBiquadFilter();filter.type="lowpass";filter.frequency.value=1650;filter.Q.value=.35;
    const gain=this.ctx.createGain();gain.gain.value=.032;
    source.connect(filter).connect(gain);this.connectFx(gain,.09,.045);source.start();
    this.levelRainSource=source;this.levelRainGain=gain;
  }
  startLevelAmbience(){
    if(!this.ready||!this.ctx)return;
    if(this.levelId==="0"&&this.zoneId==="blackout"){
      if(this.levelAmbienceSource){try{this.levelAmbienceSource.stop()}catch{}this.levelAmbienceSource.disconnect();this.levelAmbienceSource=null}
      if(this.levelRainSource){try{this.levelRainSource.stop()}catch{}this.levelRainSource.disconnect();this.levelRainSource=null}
      this.levelAmbienceGain?.disconnect();this.levelAmbienceGain=null;
      this.levelRainGain?.disconnect();this.levelRainGain=null;
      this.levelAmbienceKey="blackout:0";
      this.startBlackoutBed();
      return;
    }
    this.stopBlackoutBed();
    const key=this.levelId==="2"?"level2_machinery":this.levelId==="3"?"transformer_hum":this.levelId==="8"?"cave_ambience":this.levelId==="37"?"poolroom_ambience":this.levelId==="7"?"ocean_waves":(this.levelId==="9"||this.levelId==="10")?"field_wind":"";
    const routeKey=key+":"+this.levelId;
    if(routeKey===this.levelAmbienceKey&&this.levelAmbienceSource){this.startFieldRain();return}
    if(this.levelAmbienceSource){try{this.levelAmbienceSource.stop()}catch{}this.levelAmbienceSource.disconnect();this.levelAmbienceSource=null}
    if(this.levelRainSource){try{this.levelRainSource.stop()}catch{}this.levelRainSource.disconnect();this.levelRainSource=null}
    this.levelAmbienceGain?.disconnect();this.levelAmbienceGain=null;
    this.levelRainGain?.disconnect();this.levelRainGain=null;
    this.levelAmbienceKey=routeKey;
    if(key){
      const buffer=this.buffers.get(key);if(!buffer)return;
      const isPool=this.levelId==="37",isCave=this.levelId==="8";
      const source=this.ctx.createBufferSource();source.buffer=buffer;source.loop=true;
      const filter=this.ctx.createBiquadFilter();filter.type="lowpass";
      filter.frequency.value=isPool?1250:isCave?720:this.levelId==="7"?680:this.levelId==="10"?980:this.levelId==="9"?760:this.levelId==="3"?1450:1150;
      filter.Q.value=.45;
      const gain=this.ctx.createGain();
      gain.gain.value=isPool?.14:isCave?.12:this.levelId==="7"?.145:this.levelId==="10"?.12:this.levelId==="9"?.035:this.levelId==="3"?.075:.105;
      source.connect(filter).connect(gain);this.connectFx(gain,isPool?.28:isCave?.42:.11,isPool?.22:isCave?.2:.045);source.start();
      this.levelAmbienceSource=source;this.levelAmbienceGain=gain;
      this.startFieldRain();
    }else if(this.levelId==="3"){
      this.playBuffer("transformer_hum",{gain:.075,rate:.92+Math.random()*.12,pan:(Math.random()-.5)*.3,send:.3,delay:.1});
    }
  }
  async testUnlock(){
    if(!this.ctx)return false;
    try{
      if(this.ctx.state==="suspended")await this.ctx.resume();
      const buffer=this.ctx.createBuffer(1,1,this.ctx.sampleRate);
      const source=this.ctx.createBufferSource();
      source.buffer=buffer;
      source.connect(this.ctx.destination);
      source.start();
      return this.ctx.state==="running";
    }catch{return false}
  }
  isEnabled(){
    return !!this.ctx&&this.ctx.state==="running";
  }
  unlockRedZoneMediaFromGesture(){
    try{
      if(!this.ctx)return;
      if(!this.redZoneMedia){
        const media=new Audio();
        media.preload="auto";
        media.src=RED_ZONE_AUDIO;
        media.setAttribute("playsinline","");
        media.setAttribute("webkit-playsinline","");
        media.controls=false;
        media.loop=false;
        this.redZoneMedia=media;

        this.redZoneMediaSource=this.ctx.createMediaElementSource(media);
        this.redZoneMediaGain=this.ctx.createGain();
        this.redZoneMediaGain.gain.value=0;
        // During the actual tap, keep the element alive through the native
        // iOS media pipeline. It is silent through a zero-gain Web Audio node.
        this.redZoneMediaSource.connect(this.redZoneMediaGain).connect(this.ctx.destination);
      }

      const media=this.redZoneMedia;
      media.muted=false;
      media.volume=1;
      const result=media.play();
      Promise.resolve(result).then(()=>{
        this.redZoneMediaUnlocked=true;
        this.debug("RedZone media gesture unlock",{readyState:media.readyState,duration:media.duration});
        media.pause();
        try{media.currentTime=0}catch{}
      }).catch(error=>{
        this.debug("RedZone gesture unlock failed",{name:error?.name,message:error?.message||String(error)});
      });
    }catch(error){
      this.debug("RedZone gesture setup failed",{name:error?.name,message:error?.message||String(error)});
    }
  }

  unlockFromGesture(){
    try{
      if(!this.ctx){
        const Ctx=window.AudioContext||window.webkitAudioContext;
        if(!Ctx)return;
        // Construct the context synchronously from the user gesture.
        this.ctx=new Ctx();
      }
      if(this.ctx.state==="suspended"){
        const resume=this.ctx.resume();
        Promise.resolve(resume).then(()=>{
          if(this.isEnabled()&&this.ready)this.clickToEnter();
        }).catch(error=>console.warn("[Backrooms] Audio resume failed:",error));
      }else if(this.isEnabled()&&this.ready){
        this.clickToEnter();
      }
      // Must happen synchronously in the same tap/click. iOS WebKit applies
      // the media-element gesture permission per element.
      this.unlockRedZoneMediaFromGesture();
      if(!this.ready){
        this.init().then(()=>this.unlockRedZoneMedia()).catch(error=>console.warn("[Backrooms] Audio init failed:",error));
      }else{
        this.unlockRedZoneMedia().catch(()=>{});
      }
    }catch(error){
      console.warn("[Backrooms] Audio unlock failed:",error);
    }
  }
  async resume(){
    await this.init();
    if(this.ctx?.state==="suspended"){
      try{await this.ctx.resume()}catch(error){console.warn("[Backrooms] Audio resume failed:",error)}
    }
  }
  connectFx(node,send=.3,delay=.18){
    node.connect(this.master);
    if(this.reverb){const g=this.ctx.createGain();g.gain.value=send;node.connect(g).connect(this.reverb)}
    if(this.delay){const g=this.ctx.createGain();g.gain.value=delay;node.connect(g).connect(this.delay)}
  }
  playBuffer(name,{gain=.16,rate=1,pan=0,send=.24,delay=.08}={}){
    const buffer=this.buffers.get(name);if(!buffer||!this.ready)return false;
    const source=this.ctx.createBufferSource();source.buffer=buffer;source.playbackRate.value=rate;
    const gainNode=this.ctx.createGain();gainNode.gain.value=gain;
    const panner=this.ctx.createStereoPanner();panner.pan.value=clamp(pan,-1,1);
    source.connect(gainNode).connect(panner);this.connectFx(panner,send,delay);source.start();return true;
  }
  debug(message,detail){
    try{window.__backroomsDebug?.log?.("[Audio] "+message,detail)}catch{}
  }
  async getRedZoneMetadata(){
    if(this.redZoneDuration>0)return this.redZoneDuration;
    if(this.redZoneMetadataPromise)return this.redZoneMetadataPromise;
    this.redZoneMetadataPromise=new Promise(resolve=>{
      let media=this.redZoneMedia;
      if(!media){
        media=new Audio();
        media.preload="metadata";
        media.src=RED_ZONE_AUDIO;
        media.setAttribute("playsinline","");
        media.controls=false;
        this.redZoneMedia=media;
      }
      const finish=()=>{
        const duration=Number.isFinite(media.duration)&&media.duration>0?media.duration:0;
        if(duration)this.redZoneDuration=duration;
        this.debug("RedZone metadata",{duration,readyState:media.readyState,networkState:media.networkState,canPlay:media.canPlayType("audio/ogg; codecs=vorbis")});
        resolve(duration);
      };
      if(Number.isFinite(media.duration)&&media.duration>0){finish();return}
      media.addEventListener("loadedmetadata",finish,{once:true});
      media.addEventListener("error",()=>{
        this.debug("RedZone metadata error",{code:media.error?.code,message:media.error?.message||"unknown"});
        resolve(0);
      },{once:true});
      try{media.load()}catch(error){
        this.debug("RedZone metadata load threw",error);
        resolve(0);
      }
    }).finally(()=>{this.redZoneMetadataPromise=null});
    return this.redZoneMetadataPromise;
  }
  async unlockRedZoneMedia(){
    await this.init();
    if(this.redZoneMediaUnlocked&&this.redZoneMedia)return this.redZoneMedia;
    if(!this.redZoneMedia){
      const media=new Audio();
      media.preload="auto";
      media.src=RED_ZONE_AUDIO;
      media.setAttribute("playsinline","");
      media.setAttribute("webkit-playsinline","");
      media.controls=false;
      media.loop=false;
      media.crossOrigin="anonymous";
      this.redZoneMedia=media;

      try{
        this.redZoneMediaSource=this.ctx.createMediaElementSource(media);
        this.redZoneMediaGain=this.ctx.createGain();
        this.redZoneMediaGain.gain.value=0;
        this.redZoneMediaSource.connect(this.redZoneMediaGain);
      }catch(error){
        this.debug("RedZone media graph failed",{name:error?.name,message:error?.message||String(error)});
        return null;
      }
    }

    const media=this.redZoneMedia;
    try{
      // iOS WebKit applies the user-gesture restriction per media element.
      // Touching play() here, during the intro/audio unlock gesture, unlocks
      // this exact element for later Red Zone playback.
      media.muted=false;
      media.volume=1;
      const playPromise=media.play();
      await Promise.resolve(playPromise);
      this.redZoneMediaUnlocked=true;
      this.debug("RedZone media unlocked",{readyState:media.readyState,duration:media.duration});
      media.pause();
      try{media.currentTime=0}catch{}
      return media;
    }catch(error){
      this.debug("RedZone media unlock failed",{name:error?.name,message:error?.message||String(error)});
      return null;
    }
  }

  async primeRedZone(){
    // Kept as a compatibility alias for callers from older builds.
    return this.unlockRedZoneMedia();
  }

  startRedZoneClock(){
    this.redZoneClockStartedAt=performance.now()/1000;
    if(this.redZoneDuration<=0)this.getRedZoneMetadata().catch(()=>{});
  }
  async playRedZone(){
    await this.init();
    if(this.ctx?.state==="suspended"){
      try{await this.ctx.resume()}catch(error){
        this.debug("Red Zone audio resume failed",{name:error?.name,message:error?.message||String(error)});
      }
    }

    const media=this.redZoneMedia||await this.unlockRedZoneMedia();
    if(!media||!this.redZoneMediaGain)return null;

    const duration=Number.isFinite(media.duration)&&media.duration>0
      ?media.duration
      :await this.getRedZoneMetadata();
    if(duration>0)this.redZoneDuration=duration;

    const clockStartedAt=this.redZoneClockStartedAt||performance.now()/1000;
    this.stopRedZone();
    this.redZoneClockStartedAt=clockStartedAt;

    try{media.currentTime=0}catch{}
    try{this.redZoneMediaGain.disconnect(this.ctx.destination)}catch{}
    try{this.redZoneMediaGain.connect(this.master)}catch{}
    this.redZoneMediaGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.redZoneMediaGain.gain.setValueAtTime(0,this.ctx.currentTime);
    this.redZoneMediaGain.gain.linearRampToValueAtTime(.9,this.ctx.currentTime+.06);

    try{
      await media.play();
    }catch(error){
      this.redZoneMediaGain.gain.setTargetAtTime(0,this.ctx.currentTime,.02);
      this.debug("RedZone media playback failed",{name:error?.name,message:error?.message||String(error)});
      return null;
    }

    this.redZoneStartedAt=this.ctx.currentTime;
    media.onended=()=>{
      if(this.redZoneMedia===media){
        this.redZoneMediaGain?.gain.setTargetAtTime(0,this.ctx.currentTime,.03);
        this.redZoneStartedAt=0;
      }
    };
    this.debug("RedZone media playback started",{duration:this.redZoneDuration,audioState:this.ctx.state,readyState:media.readyState});
    return {duration:this.redZoneDuration,startedAt:this.redZoneStartedAt};
  }
  stopRedZone(){
    const source=this.redZoneSource;
    if(source){try{source.stop()}catch{}}
    if(this.redZoneMedia){
      try{this.redZoneMedia.pause()}catch{}
      try{this.redZoneMedia.currentTime=0}catch{}
    }
    if(this.redZoneMediaGain)this.redZoneMediaGain.gain.setTargetAtTime(0,this.ctx?.currentTime||0,.02);
    this.redZoneSource=null;this.redZoneGain=null;this.redZoneStartedAt=0;
  }
  redZoneElapsed(){
    if(!this.redZoneDuration)return 0;
    if(this.ctx&&this.redZoneStartedAt)return Math.max(0,Math.min(this.redZoneDuration,this.ctx.currentTime-this.redZoneStartedAt));
    if(this.redZoneClockStartedAt)return Math.max(0,Math.min(this.redZoneDuration,performance.now()/1000-this.redZoneClockStartedAt));
    return 0;
  }
  clickToEnter(){this.tone(1180,.055,"square",.08);this.tone(260,.08,"square",.04)}
  tone(freq,duration,type="sine",gain=.05){
    if(!this.ready)return;
    const o=this.ctx.createOscillator(),g=this.ctx.createGain(),now=this.ctx.currentTime;
    o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(.0001,now);
    g.gain.exponentialRampToValueAtTime(gain,now+.01);g.gain.exponentialRampToValueAtTime(.0001,now+duration);
    this.connectFx(g,.08,.04);o.connect(g);o.start(now);o.stop(now+duration+.02);
  }
  noise(duration=.12,gain=.035,band=900,pan=0){
    if(!this.ready)return;
    const len=Math.max(1,Math.floor(this.ctx.sampleRate*duration)),b=this.ctx.createBuffer(1,len,this.ctx.sampleRate),d=b.getChannelData(0);
    for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*(1-i/len);
    const s=this.ctx.createBufferSource(),f=this.ctx.createBiquadFilter(),g=this.ctx.createGain(),p=this.ctx.createStereoPanner();
    f.type="bandpass";f.frequency.value=band;f.Q.value=.75;g.gain.value=gain;p.pan.value=clamp(pan,-1,1);s.buffer=b;s.connect(f).connect(g).connect(p);
    this.connectFx(p,.06,.03);s.start();
  }
  wallScratch(pan=0,intensity=1){
    if(!this.ready)return;
    const side=clamp(pan,-1,1),scale=clamp(intensity,.15,1.5);
    this.noise(.48,.009*scale,2300+Math.random()*900,side);
    this.noise(.23,.006*scale,1250+Math.random()*650,side*.82);
    this.tone(145+Math.random()*70,.15,"triangle",.0025*scale);
  }
  blackoutMurmur(pan=0){
    if(!this.ready)return;
    const side=clamp(pan,-1,1),base=170+Math.random()*90;
    this.noise(.72,.0038,470+Math.random()*260,side);
    this.tone(base,.42,"triangle",.0022);
    setTimeout(()=>this.noise(.46,.0027,780+Math.random()*260,side*.9),180+Math.random()*260);
  }
  step(intensity=1){
    const pick=1+Math.floor(Math.random()*6),suffix=String(pick).padStart(2,"0");
    const surface=this.levelId==="5"?"wood":(["1","2","3","6","8","9","37"].includes(this.levelId)?"concrete":"default");
    const key=surface==="wood"?"footstep_wood_"+suffix:surface==="concrete"?"footstep_concrete_"+suffix:"footstep_"+suffix;
    const played=this.playBuffer(key,{
      gain:(surface==="wood"?.34:surface==="concrete"?.30:.28)*intensity,
      rate:.93+Math.random()*.12,pan:(Math.random()-.5)*.22,
      send:surface==="wood"?.42:surface==="concrete"?.28:.32,
      delay:surface==="wood"?.065:.045
    });
    if(!played){
      const fallback=this.playBuffer("footstep_"+suffix,{gain:.28*intensity,rate:.91+Math.random()*.1,pan:(Math.random()-.5)*.18,send:.32,delay:.045});
      if(!fallback){this.tone(62+Math.random()*17,.055,"triangle",.022*intensity);this.noise(.045,.014*intensity,1300)}
    }
  }
  click(){this.tone(420,.03,"square",.02);this.tone(70,.07,"sine",.01)}

  setAudioPosition(node,position){
    if(!node||!position)return;
    const x=position.x||0,y=position.y||0,z=position.z||0;
    if(node.positionX){
      const now=this.ctx.currentTime;
      node.positionX.setTargetAtTime(x,now,.025);node.positionY.setTargetAtTime(y,now,.025);node.positionZ.setTargetAtTime(z,now,.025);
    }else node.setPosition?.(x,y,z);
  }
  updateListener(position,forward={x:0,y:0,z:-1}){
    if(!this.ready||!this.ctx||!position)return;
    this.listenerPosition=position.clone?.()||{x:position.x,y:position.y,z:position.z};
    const listener=this.ctx.listener,now=this.ctx.currentTime;
    if(listener.positionX){
      listener.positionX.setTargetAtTime(position.x,now,.025);listener.positionY.setTargetAtTime(position.y,now,.025);listener.positionZ.setTargetAtTime(position.z,now,.025);
      listener.forwardX.setTargetAtTime(forward.x,now,.025);listener.forwardY.setTargetAtTime(forward.y,now,.025);listener.forwardZ.setTargetAtTime(forward.z,now,.025);
      listener.upX.setTargetAtTime(0,now,.025);listener.upY.setTargetAtTime(1,now,.025);listener.upZ.setTargetAtTime(0,now,.025);
    }else{
      listener.setPosition?.(position.x,position.y,position.z);listener.setOrientation?.(forward.x,forward.y,forward.z,0,1,0);
    }
    for(const playback of this.cameramanAlertPlaybacks){
      if(playback.entity?.position){const source=playback.entity.position;this.setAudioPosition(playback.panner,{x:source.x,y:source.y+1.45,z:source.z})}
    }
    for(const emitter of this.spatialEmitters){
      if(emitter.entity?.position){const source=emitter.entity.position;this.setAudioPosition(emitter.panner,{x:source.x,y:source.y+1.45,z:source.z})}
    }
  }
  playCameramanAlert(entity=null){
    if(!this.ready||!this.ctx)return false;
    const available=[1,2,3].map(i=>"cameraman_alert_"+i).filter(key=>this.buffers.has(key));
    if(!available.length)return false;
    const key=available[Math.floor(Math.random()*available.length)],buffer=this.buffers.get(key);
    const source=this.ctx.createBufferSource();source.buffer=buffer;
    const gain=this.ctx.createGain();gain.gain.value=.92;
    const panner=this.ctx.createPanner();panner.panningModel="HRTF";panner.distanceModel="inverse";panner.refDistance=2;panner.maxDistance=150;panner.rolloffFactor=1.25;panner.coneInnerAngle=360;panner.coneOuterAngle=360;panner.coneOuterGain=1;
    const sourcePosition=entity?.position?{x:entity.position.x,y:entity.position.y+1.45,z:entity.position.z}:this.listenerPosition;
    this.setAudioPosition(panner,sourcePosition);
    source.connect(gain).connect(panner).connect(this.master);
    const analysis=this.cameramanAlertEnvelopes.get(key)||{levels:new Float32Array(),windowSeconds:.02,offset:0};
    const offset=Math.min(analysis.offset,Math.max(0,buffer.duration-.05));
    const playback={source,panner,entity,key,startedAt:this.ctx.currentTime,duration:buffer.duration-offset,offset,windowSeconds:analysis.windowSeconds,envelope:analysis.levels,level:0};
    this.cameramanAlertPlaybacks.add(playback);
    source.onended=()=>{this.cameramanAlertPlaybacks.delete(playback);source.disconnect();gain.disconnect();panner.disconnect()};
    source.start(0,offset);
    return playback.duration;
  }
  cameramanDeath(entity=null){
    if(!this.ready||!this.ctx)return;
    const panner=this.ctx.createPanner();panner.panningModel="HRTF";panner.distanceModel="inverse";panner.refDistance=2;panner.maxDistance=150;panner.rolloffFactor=1.25;
    const position=entity?.position?{x:entity.position.x,y:entity.position.y+1.45,z:entity.position.z}:this.listenerPosition;
    this.setAudioPosition(panner,position);panner.connect(this.master);
    const emitter={panner,entity};this.spatialEmitters.add(emitter);
    let activeSources=3;const releasePanner=()=>{activeSources--;if(activeSources===0){this.spatialEmitters.delete(emitter);panner.disconnect()}};
    for(const [frequency,duration,wave,level] of [[39,4.1,"sine",.105],[53,3.7,"triangle",.052]]){
      const oscillator=this.ctx.createOscillator(),gain=this.ctx.createGain();oscillator.type=wave;oscillator.frequency.value=frequency;gain.gain.setValueAtTime(level,this.ctx.currentTime);gain.gain.setTargetAtTime(.00001,this.ctx.currentTime+duration-.35,.12);oscillator.connect(gain).connect(panner);oscillator.start();oscillator.stop(this.ctx.currentTime+duration);
      oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();releasePanner()};
    }
    const noise=this.ctx.createBufferSource();noise.buffer=this.createNoiseLoop(3.2);const filter=this.ctx.createBiquadFilter();filter.type="lowpass";filter.frequency.value=145;const gain=this.ctx.createGain();gain.gain.value=.012;noise.connect(filter).connect(gain).connect(panner);noise.start();noise.stop(this.ctx.currentTime+3.2);noise.onended=()=>{noise.disconnect();filter.disconnect();gain.disconnect();releasePanner()};
  }
  getCameramanAlertEffect(dt){
    let shake=0,blur=0;
    for(const playback of this.cameramanAlertPlaybacks){
      const elapsed=this.ctx.currentTime-playback.startedAt;
      if(elapsed>=playback.duration){this.cameramanAlertPlaybacks.delete(playback);continue}
      const sample=playback.envelope[Math.min(playback.envelope.length-1,Math.floor((elapsed+playback.offset)/playback.windowSeconds))]||0;
      const smoothing=1-Math.exp(-dt*(sample>playback.level?30:8));
      playback.level+=(sample-playback.level)*smoothing;
      const level=Math.pow(clamp(playback.level),.72);
      let currentShake=0;
      if(playback.key==="cameraman_alert_1"){
        if(elapsed>=2.5&&elapsed<3.5)currentShake=.18+level*.16;
        else if(elapsed>=4)currentShake=level*1.12;
      }else currentShake=level*.98;
      shake=Math.max(shake,currentShake);
      blur=Math.max(blur,level*5.5);
    }
    return{shake,blur};
  }
  entityCue(type,state="alert",distance=8,pan=0){
    if(!this.ready)return;
    const falloff=Math.max(.055,Math.min(1,1/(1+distance*.085)));
    const chase=state==="chase"||state==="frenzy";
    const play=(name,gain,rate=1,send=.32,delay=.08)=>this.playBuffer(name,{gain:gain*falloff,rate,pan,send,delay});
    if(type==="hound"){
      play("hound_bark",chase?.22:.12,.88+Math.random()*.24,.38,.1);
      this.tone(chase?88:104,chase?.18:.11,"sawtooth",(chase?.035:.022)*falloff);
      this.noise(chase?.16:.08,(chase?.028:.014)*falloff,430);
    }else if(type==="smiler"){
      if(chase){this.tone(52,.24,"sine",.022*falloff);this.tone(1700,.035,"square",.012*falloff)}
      else this.tone(980,.045,"sine",.008*falloff);
    }else if(type==="skinstealer"){
      play("skinstealer_sigh",chase?.17:.105,.76+Math.random()*.2,.48,.18);
      this.noise(chase?.22:.11,(chase?.03:.014)*falloff,260);this.tone(118,.18,"triangle",.018*falloff);
    }else if(type==="bacteria"){
      play("entity_growl",chase?.25:.16,.56+Math.random()*.2,.56,.22);
      this.noise(.2,.018*falloff,700);
    }else if(type==="cameraman"){
      if([1,2,3].some(i=>this.buffers.has("cameraman_alert_"+i)))return;
      const base=state==="chase"?680:520;
      this.tone(base*.62,1.05,"triangle",.022*falloff);
      this.tone(base*.94,.82,"sawtooth",.014*falloff);
      this.noise(.96,.018*falloff,760,pan);
    }else if(type==="deathmoth"){
      play("deathmoth_wings",chase?.13:.075,.9+Math.random()*.22,.24,.045);
      this.noise(.13,.02*falloff,1800+Math.random()*900);this.tone(170+Math.random()*70,.08,"triangle",.012*falloff);
    }else if(type==="crawler"){
      this.noise(.12,.027*falloff,2450+Math.random()*700,pan);
      this.noise(.08,.016*falloff,1500+Math.random()*500,-pan*.8);
      this.tone(58+Math.random()*25,.12,"triangle",.012*falloff);
    }else if(type==="clump"){
      play("steam_hiss",.065,.55+Math.random()*.15,.4,.12);
      this.tone(48,.2,"sawtooth",.018*falloff);this.noise(.12,.025*falloff,190);
    }else if(type==="wretch"){
      play("wretch_howl",chase?.22:.13,.82+Math.random()*.2,.5,.2);
      this.tone(64,.3,"sawtooth",.024*falloff);if(chase)this.noise(.22,.025*falloff,360);
    }else if(type==="duller"){
      this.noise(.55,.008*falloff,230+Math.random()*120,pan);
      this.tone(42+Math.random()*18,.32,"sine",.012*falloff);
      if(chase)this.noise(.18,.012*falloff,420,pan);
    }else if(type==="faceling"){
      this.noise(.2,.0045*falloff,980+Math.random()*350,pan);
      if(chase)this.tone(210+Math.random()*65,.08,"sine",.004*falloff);
    }else if(type==="partygoer"){
      play("partygoer_laugh",chase?.21:.14,.88+Math.random()*.18,.48,.16);
      this.tone(440,.09,"square",.018*falloff);this.tone(330,.12,"triangle",.012*falloff);
    }else if(type==="deathrat"||type==="tiny"){
      this.noise(.07,.016*falloff,1850+Math.random()*650,pan);
      this.noise(.045,.009*falloff,2850+Math.random()*500,-pan*.7);
      this.tone(145+Math.random()*55,.045,"triangle",.006*falloff);
    }else if(type==="leviathan"){
      play("entity_growl",.28,.42+Math.random()*.12,.7,.28);
      this.tone(36,.42,"sine",.035*falloff);this.noise(.3,.028*falloff,90);
    }else{
      this.noise(.08,.012*falloff,800);
    }
  }
  pickup(){this.tone(523,.09,"sine",.04);this.tone(659,.12,"sine",.032)}
  intercom(){
    this.tone(1320,.055,"square",.012);
    setTimeout(()=>this.tone(880,.075,"square",.008),90);
    this.noise(.7,.022,1550);
    this.tone(196,.55,"sine",.008);
  }
  scare(){
    this.playBuffer("ambient_horror",{gain:.24,rate:.92+Math.random()*.16,pan:(Math.random()-.5)*.24,send:.5,delay:.2});
    this.noise(.45,.08,250);this.tone(43,.5,"sawtooth",.055);this.tone(89,.28,"triangle",.028);
  }
  lightsOut(){
    if(this.humGain)this.humGain.gain.setTargetAtTime(.00001,this.ctx.currentTime,.09);
  }
  ambientSting(gain=.1){
    this.playBuffer("ambient_horror",{gain,rate:.94+Math.random()*.1,pan:(Math.random()-.5)*.5,send:.52,delay:.18});
  }
  hurt(){this.noise(.16,.065,380);this.tone(71,.12,"square",.032)}
  exit(){this.tone(392,.12,"sine",.045);setTimeout(()=>this.tone(523,.16,"sine",.04),90);setTimeout(()=>this.tone(659,.22,"sine",.035),190)}
  distantKnock(angle=0){
    const pan=Math.sin(angle);
    this.tone(72,.08,"square",.022);setTimeout(()=>this.tone(55,.055,"square",.018),130+Math.random()*90);
    setTimeout(()=>this.tone(72,.08,"square",.018),310+Math.random()*110);
    if(Math.random()<.16)this.playBuffer("ambient_horror",{gain:.018,rate:.68,pan,send:.6,delay:.35});
    if(Math.random()<.22)this.playBuffer("door_creak",{gain:.028,rate:.72+Math.random()*.25,pan,send:.55,delay:.24});
  }
  update(dt,moving,running,fear=0,proximity=0,lightState="ON",distance=0,levelId=this.levelId,zoneId="normal"){
    if(!this.ready)return;
    if(String(levelId)!==this.levelId)this.setLevel(levelId);
    if(zoneId!==this.zoneId)this.setZone(zoneId);
    this.levelAmbienceTimer-=dt;
    if(this.levelId==="0"&&this.zoneId==="blackout"){
      this.blackoutEventTimer-=dt;
      if(this.blackoutEventTimer<=0){
        const pan=(Math.random()<.5?-1:1)*(.22+Math.random()*.72);
        if(Math.random()<.62)this.wallScratch(pan,.55+Math.random()*.5);
        else this.blackoutMurmur(pan);
        this.blackoutEventTimer=19+Math.random()*35;
      }
    }
    if(this.levelId==="3"&&this.levelAmbienceTimer<=0){
      this.playBuffer("transformer_hum",{gain:.065+Math.random()*.035,rate:.88+Math.random()*.18,pan:(Math.random()-.5)*.42,send:.34,delay:.12});
      this.levelAmbienceTimer=24+Math.random()*32;
    }else if(this.levelId==="2"&&this.levelAmbienceTimer<=0){
      this.playBuffer("steam_hiss",{gain:.045+Math.random()*.025,rate:.8+Math.random()*.28,pan:(Math.random()-.5)*.7,send:.42,delay:.12});
      this.levelAmbienceTimer=26+Math.random()*36;
    }
    if(moving){
      this.stepDistance+=Math.max(0,distance);
      const cadence=running?1.03:.71;
      while(this.stepDistance>=cadence){
        this.stepDistance-=cadence;
        this.step(running?1:.78);
      }
    }else{
      this.stepDistance=Math.min(this.stepDistance,.45);
    }

    this.ambientTimer-=dt;this.buzzTimer-=dt;
    const p=clamp(proximity);

    if(this.ambientTimer<=0){
      const pan=(Math.random()-.5)*.9;
      switch(this.levelId){
        case "0":
          if(this.zoneId!=="blackout"&&Math.random()<.42)this.blackoutMurmur(pan);
          this.ambientTimer=64+Math.random()*72;
          break;
        case "1":
          if(Math.random()<.68)this.playBuffer("electric_buzz",{gain:.025+Math.random()*.02,rate:.72+Math.random()*.55,pan,send:.22,delay:.07});
          else this.playBuffer("industrial_switch",{gain:.018,rate:.75+Math.random()*.3,pan,send:.12,delay:.04});
          this.ambientTimer=42+Math.random()*52;
          break;
        case "2":
          this.playBuffer("steam_hiss",{gain:.035+Math.random()*.025,rate:.78+Math.random()*.35,pan,send:.38,delay:.12});
          this.ambientTimer=34+Math.random()*42;
          break;
        case "3":
          this.playBuffer("transformer_hum",{gain:.055+Math.random()*.035,rate:.82+Math.random()*.25,pan,send:.3,delay:.1});
          this.ambientTimer=32+Math.random()*46;
          break;
        case "4":
          if(Math.random()<.64)this.playBuffer("door_creak",{gain:.025+Math.random()*.02,rate:.72+Math.random()*.32,pan,send:.42,delay:.2});
          else this.noise(.38,.0035,370,pan);
          this.ambientTimer=54+Math.random()*62;
          break;
        case "5":
          if(Math.random()<.6)this.playBuffer("door_creak",{gain:.032+Math.random()*.025,rate:.58+Math.random()*.34,pan,send:.52,delay:.24});
          else this.ambientSting(.016+Math.random()*.022);
          this.ambientTimer=44+Math.random()*72;
          break;
        case "6":
          // Lights Out remains intentionally quiet.
          this.ambientTimer=125+Math.random()*145;
          break;
        case "7":
          this.ambientTimer=100+Math.random()*130;
          break;
        case "8":
          if(Math.random()<.55)this.playBuffer("steam_hiss",{gain:.025+Math.random()*.018,rate:.52+Math.random()*.24,pan,send:.5,delay:.24});
          else this.noise(.46,.004,260,pan);
          this.ambientTimer=42+Math.random()*58;
          break;
        case "9":
          if(Math.random()<.35)this.playBuffer("field_wind",{gain:.018+Math.random()*.012,rate:.62+Math.random()*.2,pan,send:.28,delay:.1});
          else this.playBuffer("door_creak",{gain:.018,rate:.62+Math.random()*.25,pan,send:.36,delay:.18});
          this.ambientTimer=62+Math.random()*75;
          break;
        case "10":
          this.ambientTimer=92+Math.random()*120;
          break;
        case "37":
          this.ambientTimer=95+Math.random()*110;
          break;
        default:
          this.ambientSting(.018+Math.random()*.025);
          this.ambientTimer=70+Math.random()*95;
      }
    }

    // The ballast buzz becomes audible only in built environments with fixtures.
    if(this.buzzTimer<=0&&lightState==="ON"&&this.levelId!=="0"&&!(["6","7","9","10"].includes(this.levelId))){
      if(p>.03){
        const gain=.035+p*.17;
        this.playBuffer("electric_buzz",{
          gain,
          rate:.9+Math.random()*.16,
          pan:(Math.random()-.5)*.5,
          send:.38+p*.2,
          delay:.08
        });
        this.buzzTimer=14+(1-p)*20+Math.random()*11;
      }else{
        this.buzzTimer=12+Math.random()*18;
      }
    }

    let target=this.levelId==="0"?.003+p*.022+fear*.001:.008+p*.078+fear*.004;
    if(this.levelId==="6")target=.000015;
    else if(this.levelId==="7")target*=.22;
    else if(this.levelId==="10")target*=.16;
    if(this.zoneId==="blackout"||lightState==="BLACKOUT")target=.00001;
    else if(lightState==="FLICKER")target*=.9;
    if(this.humGain)this.humGain.gain.setTargetAtTime(target,this.ctx.currentTime,.11);
  }
}
