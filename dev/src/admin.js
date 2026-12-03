import { LEVELS } from "./levels.js";

const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));

export class BackroomsAdmin{
  constructor(game){
    this.game=game;
    this.opened=false;
    this.ready=false;
    this.busy=false;
    this.teleportRevision="manila-queue3";
    this.lastManilaTeleportCall=null;
    this.teleportInFlight=null;
    this.opener=null;
  }
  activate(){
    if(this.ready)return;
    if(!this.game.admin.enabled||!this.game.mounted||!this.game.running||this.game.introActive)return;
    this.build();
    this.bind();
    this.opener=document.getElementById("admin-open");
    if(!this.opener){
      this.opener=document.createElement("button");
      this.opener.id="admin-open";
      this.opener.type="button";
      this.opener.textContent="ADMIN";
      this.opener.setAttribute("aria-label","Open admin panel");
      document.body.appendChild(this.opener);
    }
    this.opener.type="button";
    this.opener.setAttribute("aria-label","Open admin panel");
    this.opener.setAttribute("aria-expanded","false");
    this.opener.hidden=false;
    // Use the native button click path. This is the most reliable activation
    // path across iOS Safari/WebKit versions and avoids pointerType quirks.
    this.opener.addEventListener("click",event=>{
      event.preventDefault();
      event.stopPropagation();
      if(!this.game.running||this.game.introActive)return;
      this.opened?this.close():this.open();
    });
    this.ready=true;
    this.opener.hidden=false;
  }

  build(){
    const root=document.createElement("section");
    root.id="admin-panel";
    root.className="admin-overlay hidden";
    root.innerHTML=`
      <div class="admin-window">
        <div class="admin-top">
          <div>
            <span class="admin-kicker">DEV BUILD</span>
            <h2>ADMIN</h2>
          </div>
          <div class="admin-meta">
            <span>CAM 01</span>
            <span id="admin-runtime">00:00</span>
            <button id="admin-close" class="admin-x" type="button" aria-label="Close admin panel">×</button>
          </div>
        </div>

        <div class="admin-body">
          <aside class="admin-nav">
            <button class="admin-nav-button active" data-admin-tab="world">WORLD</button>
            <button class="admin-nav-button" data-admin-tab="player">PLAYER</button>
            <button class="admin-nav-button" data-admin-tab="events">EVENTS</button>
            <button class="admin-nav-button" data-admin-tab="debug">DEBUG</button>
          </aside>

          <main class="admin-content">
            <section class="admin-tab active" data-admin-panel="world">
              <div class="admin-section-head">
                <div>
                  <span>WORLD</span>
                  <strong>LEVEL TELEPORT</strong>
                </div>
                <small>Instant reload</small>
              </div>
              <div id="admin-levels" class="admin-levels"></div>

              <div class="admin-section-head second">
                <div>
                  <span>POSITION</span>
                  <strong>TELEPORT</strong>
                </div>
              </div>
              <div class="admin-form">
                <label>X<input id="admin-x" type="number" step="0.5" value="0"></label>
                <label>Y<input id="admin-y" type="number" step="0.1" value="1.72"></label>
                <label>Z<input id="admin-z" type="number" step="0.5" value="0"></label>
                <button id="admin-teleport" class="admin-action" type="button">TELEPORT</button>
              </div>
            </section>

            <section class="admin-tab" data-admin-panel="player">
              <div class="admin-section-head">
                <div>
                  <span>PLAYER</span>
                  <strong>STATE</strong>
                </div>
              </div>
              <div class="admin-toggle-grid">
                <button id="admin-god" class="admin-toggle" type="button"><b>GOD MODE</b><span>INVULNERABLE</span><i>OFF</i></button>
                <button id="admin-noclip" class="admin-toggle" type="button"><b>NOCLIP</b><span>IGNORE WALL COLLISION</span><i>OFF</i></button>
              </div>
              <div class="admin-action-grid">
                <button data-admin-action="heal">FULL HEALTH</button>
                <button data-admin-action="stamina">FULL STAMINA</button>
                <button data-admin-action="sanity">FULL SANITY</button>
                <button data-admin-action="battery">FULL BATTERY</button>
                <button data-admin-action="despawn-entities">DESPAWN ENTITIES</button>
              </div>
            </section>

            <section class="admin-tab" data-admin-panel="events">
              <div class="admin-section-head">
                <div>
                  <span>LIGHTING</span>
                  <strong>FORCE EVENT</strong>
                </div>
              </div>
              <div class="admin-action-grid three">
                <button data-admin-event="on">LIGHTS ON</button>
                <button data-admin-event="flicker">FLICKER</button>
                <button data-admin-event="blackout">BLACKOUT</button>
              </div>

              <div class="admin-section-head second">
                <div>
                  <span>GAME</span>
                  <strong>TEST ACTIONS</strong>
                </div>
              </div>
              <div class="admin-action-grid">
                <button data-admin-event="exit">FORCE EXIT</button>
                <button data-admin-event="fear">TRIGGER FEAR</button>
                <button data-admin-event="heal">RESET PLAYER</button>
                <button data-admin-event="reload">RELOAD WORLD</button>
              </div>

              <div class="admin-section-head second">
                <div>
                  <span>ENTITIES</span>
                  <strong>SUMMON ENTITY</strong>
                </div>
                <small>DEV ONLY</small>
              </div>
              <div class="admin-action-grid">
                <button data-admin-entity="bacteria">BACTERIA</button>
                <button data-admin-entity="cameraman">CAMERAMAN</button>
                <button data-admin-entity="hound">HOUND</button>
                <button data-admin-entity="skinstealer">SKIN-STEALER</button>
                <button data-admin-entity="smiler">SMILER</button>
                <button data-admin-entity="faceling">FACELING</button>
                <button data-admin-entity="deathmoth">DEATHMOTH</button>
                <button data-admin-entity="crawler">CRAWLER</button>
                <button data-admin-entity="wretch">WRETCH</button>
                <button data-admin-entity="clump">CLUMP</button>
                <button data-admin-entity="duller">DULLER</button>
                <button data-admin-entity="partygoer">PARTYGOER</button>
                <button data-admin-entity="deathrat">DEATH RAT</button>
              </div>

              <div class="admin-section-head second">
                <div>
                  <span>LEVEL 0</span>
                  <strong>ZONE TEST</strong>
                </div>
                <small>VISUAL / GAMEPLAY</small>
              </div>
              <div class="admin-action-grid three">
                <button data-admin-zone="blackout">BLACKOUT</button>
                <button data-admin-zone="red">RED ZONE</button>
                <button data-admin-zone="clear">CLEAR ZONE</button>
                <button data-admin-zone="manila">MANILA ROOM</button>
              </div>
            </section>

            <section class="admin-tab" data-admin-panel="debug">
              <div class="admin-section-head">
                <div>
                  <span>RUNTIME</span>
                  <strong>DEBUG INFO</strong>
                </div>
              </div>
              <div id="admin-stats" class="admin-stats"></div>
              <div class="admin-action-grid">
                <button data-admin-action="reseed">NEW SEED</button>
                <button data-admin-action="clear-cache">RELOAD PAGE</button>
              </div>
            </section>
          </main>
        </div>

        <div class="admin-bottom">
          <span>ADMIN MODE</span>
          <span>QUERY FLAG: admin=1</span>
          <button id="admin-game" type="button">BACK TO GAME</button>
        </div>
      </div>
    `;
    document.body.appendChild(root);
    this.root=root;
    this.levels=root.querySelector("#admin-levels");
    this.stats=root.querySelector("#admin-stats");
    for(const [id,level] of Object.entries(LEVELS)){
      const button=document.createElement("button");
      button.className="admin-level";
      button.type="button";
      button.dataset.level=id;
      button.innerHTML=`<span>${esc(level.number)}</span><b>${esc(level.name)}</b><i>LOAD</i>`;
      this.levels.appendChild(button);
    }
  }

  bind(){
    window.addEventListener("keydown",event=>{
      const code=event.code;
      const key=event.key;
      const toggle=code==="Minus"||code==="Equal"||code==="NumpadSubtract"||code==="NumpadAdd"||code==="Backquote"||key==="-"||key==="=";
      if(this.ready&&this.game.admin.enabled&&toggle&&!event.repeat){
        event.preventDefault();
        event.stopPropagation();
        this.opened?this.close():this.open();
      }
    },true);
    this.root.querySelector("#admin-close")?.addEventListener("click",()=>this.close());
    this.root.querySelector("#admin-game")?.addEventListener("click",()=>this.close());

    this.root.querySelectorAll("[data-admin-tab]").forEach(button=>{
      button.addEventListener("click",()=>{
        const tab=button.dataset.adminTab;
        this.root.querySelectorAll("[data-admin-tab]").forEach(x=>x.classList.toggle("active",x===button));
        this.root.querySelectorAll("[data-admin-panel]").forEach(x=>x.classList.toggle("active",x.dataset.adminPanel===tab));
      });
    });

    this.root.querySelectorAll(".admin-level").forEach(button=>{
      button.addEventListener("click",()=>this.teleportLevel(button.dataset.level));
    });

    this.root.querySelector("#admin-teleport")?.addEventListener("click",()=>{
      const x=Number(this.root.querySelector("#admin-x")?.value||0);
      const y=Number(this.root.querySelector("#admin-y")?.value||this.game.player.eyeY);
      const z=Number(this.root.querySelector("#admin-z")?.value||0);
      this.game.player.position.set(x,y,z);
      this.game.world.ensureAroundBudgeted(x,z,2);
      this.game.syncPageTitle?.();
      this.game.toast("TELEPORTED",1);
    });

    this.root.querySelector("#admin-god")?.addEventListener("click",()=>{
      this.game.admin.god=!this.game.admin.god;
      this.sync();
    });
    this.root.querySelector("#admin-noclip")?.addEventListener("click",()=>{
      this.game.admin.noclip=!this.game.admin.noclip;
      this.sync();
    });

    this.root.querySelectorAll("[data-admin-action]").forEach(button=>{
      button.addEventListener("click",()=>this.action(button.dataset.adminAction));
    });
    this.root.querySelectorAll("[data-admin-event]").forEach(button=>{
      button.addEventListener("click",()=>this.event(button.dataset.adminEvent));
    });
    this.root.querySelectorAll("[data-admin-entity]").forEach(button=>{
      button.addEventListener("click",()=>this.game.entityManager.summon(button.dataset.adminEntity));
    });
    this.root.querySelectorAll("[data-admin-zone]").forEach(button=>{
      button.addEventListener("click",()=>this.zone(button.dataset.adminZone));
    });
  }

  async teleportLevel(id,options={}){
    const level=LEVELS[String(id)];
    if(!level){
      this.lastTeleportResult={id:String(id),status:"error",error:"Unknown level"};
      return false;
    }

    // Serialize requests rather than silently dropping a second admin click.
    while(this.busy){
      const pending=this.teleportInFlight;
      if(pending)await pending;
      else await Promise.resolve();
    }
    this.busy=true;
    let releaseFlight;
    const flight=new Promise(resolve=>{releaseFlight=resolve});
    this.teleportInFlight=flight;
    this.lastTeleportResult={id:String(id),status:"running",error:null};

    const wasPaused=this.game.paused;
    const manilaRoom=String(id)==="0"&&options.manilaRoom===true;
    const roomSpec=manilaRoom?{cx:0,cz:0,cellX:2,cellZ:2,entrySide:"north"}:null;
    if(this.root)this.root.style.pointerEvents="none";
    try{
      // Admin world teleports are recovery controls: clear active death and
      // intro states before running the canonical level transition.
      this.game.dead=false;
      this.game.deathSequenceActive=false;
      this.game.deathSequenceTime=0;
      this.game.running=true;
      this.game.introActive=false;
      this.game.introPlaying=false;
      this.game.paused=true;
      document.getElementById("pause")?.classList.add("hidden");
      document.getElementById("death")?.classList.add("hidden");
      document.getElementById("ending")?.classList.add("hidden");

      let x=0,z=0;
      if(String(id)==="1"){x=20;z=20}
      if(manilaRoom){
        const targetWorldSize=level.cellSize*(level.gridSize||16);
        x=(roomSpec.cx*targetWorldSize-targetWorldSize/2)+(roomSpec.cellX+.5)*level.cellSize;
        z=(roomSpec.cz*targetWorldSize-targetWorldSize/2)+(roomSpec.cellZ+.5)*level.cellSize-2.55;
      }
      this.game.player.position.set(x,this.game.player.eyeY,z);
      const worldLoad=this.game.setLevel(String(id),{manilaRoom:roomSpec,deferChunkStreaming:true});
      if(worldLoad&&typeof worldLoad.then==="function")await worldLoad;
      this.game.entityManager.clear();
      this.game.player.reset();
      this.game.player.position.set(x,this.game.player.eyeY,z);
      this.game.camera.position.copy(this.game.player.position);
      await this.game.world.ensureAroundAsync(x,z);

      if(manilaRoom){
        const chunk=this.game.world.chunkAt(x,z);
        if(!chunk?.manilaRoom)throw new Error("Manila Room chunk did not generate: "+JSON.stringify({
          level:this.game.level.id,
          force:this.game.world.forceLevel0ManilaRoom,
          chunk:chunk?{cx:chunk.cx,cz:chunk.cz,zone:chunk.zone,region:chunk.level0Region}:null,
          keys:[...this.game.world.chunks.keys()]
        }));
        const resolved=this.game.world.collision({x,y:0,z},.46);
        const collisionOffset=Math.hypot(resolved.x-x,resolved.z-z);
        if(collisionOffset>.12)throw new Error("Manila Room spawn blocked by maze collision ("+collisionOffset.toFixed(2)+" m)");
      }

      this.game.running=true;
      this.game.dead=false;
      this.game.deathSequenceActive=false;
      this.game.deathSequenceTime=0;
      this.game.paused=wasPaused;
      this.game.introActive=false;
      this.game.introPlaying=false;
      this.game.syncPageTitle?.();
      document.getElementById("hud")?.classList.remove("hidden");
      document.getElementById("mobile-controls")?.classList.toggle("hidden",matchMedia("(pointer:fine)").matches);
      const n=document.getElementById("level-number");if(n)n.textContent=level.number;
      const name=document.getElementById("level-name");if(name)name.textContent=level.name;
      const obj=document.getElementById("objective");if(obj)obj.textContent=level.objective;
      const rec=document.getElementById("recording-level");if(rec)rec.textContent=level.number;
      const pause=document.getElementById("pause-level");if(pause)pause.textContent=level.number;
      this.game.toast(manilaRoom?"MANILA ROOM LOADED":"LOADED "+level.number,1.4);
      this.sync();
      this.lastTeleportResult={id:String(id),status:"success",error:null,manilaRoom};
      return true;
    }catch(error){
      const message=error instanceof Error?error.message:String(error);
      this.lastTeleportResult={id:String(id),status:"error",error:message,manilaRoom};
      console.error("[Backrooms] Admin teleport failed:",error);
      this.game.running=true;
      this.game.dead=false;
      this.game.deathSequenceActive=false;
      this.game.deathSequenceTime=0;
      this.game.paused=wasPaused;
      this.game.introActive=false;
      this.game.introPlaying=false;
      this.game.syncPageTitle?.();
      this.game.toast("ADMIN TELEPORT FAILED",2);
      return false;
    }finally{
      this.busy=false;
      if(this.teleportInFlight===flight)this.teleportInFlight=null;
      releaseFlight();
      if(this.root)this.root.style.pointerEvents="";
    }
  }

  async teleportManilaRoom(){
    this.lastManilaTeleportCall={
      revision:this.teleportRevision,
      busyAtRequest:this.busy,
      inFlightAtRequest:!!this.teleportInFlight
    };
    const result=await this.teleportLevel("0",{manilaRoom:true});
    this.lastManilaTeleportCall.result=result;
    this.lastManilaTeleportCall.teleportResult=this.lastTeleportResult||null;
    return result;
  }

  action(kind){
    if(!this.ready||!this.game.running||this.game.introActive)return;
    const p=this.game.player;
    if(kind==="heal")p.health=100;
    if(kind==="stamina")p.stamina=100;
    if(kind==="sanity")p.sanity=100;
    if(kind==="battery")p.flashBattery=100;
    if(kind==="despawn-entities")this.game.entityManager.clear();
    if(kind==="reseed"){
      this.game.seed=(Math.random()*2147483647)|0;
      localStorage.setItem("br.seed",String(this.game.seed));
      this.game.restart();
    }
    if(kind==="clear-cache")location.reload();
    this.game.toast(kind.replace("-", " ").toUpperCase(),1);
  }

  zone(kind){
    if(!this.ready||!this.game.running||this.game.introActive)return;
    if(kind==="manila"){this.teleportManilaRoom();return}
    if(this.game.level.id!=="0"){this.game.toast("LEVEL 0 ONLY",1.2);return}
    const cx=Math.floor((this.game.player.position.x+this.game.world.size/2)/this.game.world.size);
    const cz=Math.floor((this.game.player.position.z+this.game.world.size/2)/this.game.world.size);
    if(kind==="blackout"){
      this.game.world.forceLevel0Zone={type:"blackout",cx,cz};
      this.game.lightState="ON";
      this.game.lightEventTimer=20;
      this.game.world.configure();
      this.game.world.ensureAround(this.game.player.position.x,this.game.player.position.z);
      this.game.entityManager.clear();
      this.game.audio.lightsOut();
      this.game.triggerFear(.48);
      this.game.toast("BLACKOUT ZONE LOADED",1.3);
    }else if(kind==="red"){
      this.game.world.forceLevel0Zone={type:"red",cx,cz};
      this.game.lightState="ON";
      this.game.lightEventTimer=20;
      this.game.world.configure();
      this.game.world.ensureAround(this.game.player.position.x,this.game.player.position.z);
      this.game.entityManager.clear();
      this.game.toast("RED ZONE LOADED",1.3);
    }else{
      this.game.world.forceLevel0Zone=null;
      this.game.lightState="ON";
      this.game.lightEventTimer=20;
      this.game.world.configure();
      this.game.world.ensureAround(this.game.player.position.x,this.game.player.position.z);
      this.game.entityManager.clear();
      this.game.toast("ZONE CLEARED",1.3);
    }
  }

  event(kind){
    if(!this.ready||!this.game.running||this.game.introActive)return;
    if(kind==="on"){this.game.lightState="ON";this.game.lightEventTimer=60}
    if(kind==="flicker"){this.game.lightState="FLICKER";this.game.lightEventTimer=2.5}
    if(kind==="blackout"){this.game.lightState="BLACKOUT";this.game.lightEventTimer=5}
    if(kind==="fear")this.game.triggerFear(.9);
    if(kind==="heal"){this.game.player.reset();this.game.running=true;this.game.paused=false}
    if(kind==="reload"){
      const id=this.game.levelId;
      this.teleportLevel(id);
      return;
    }
    if(kind==="exit")this.game.reachExit();
    this.game.toast(kind.toUpperCase(),1);
  }

  sync(){
    const god=this.root.querySelector("#admin-god");
    const noclip=this.root.querySelector("#admin-noclip");
    if(god){god.classList.toggle("on",!!this.game.admin.god);god.querySelector("i").textContent=this.game.admin.god?"ON":"OFF"}
    if(noclip){noclip.classList.toggle("on",!!this.game.admin.noclip);noclip.querySelector("i").textContent=this.game.admin.noclip?"ON":"OFF"}
  }

  update(){
    if(!this.ready||!this.root||!this.game.running||this.game.introActive)return;
    const p=this.game.player;
    const c=this.game.world.chunkAt(p.position.x,p.position.z);
    this.root.querySelector("#admin-runtime").textContent=new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false});
    if(this.stats)this.stats.innerHTML=[
      ["LEVEL",this.game.level.number],
      ["CHUNK",c?`${c.cx} : ${c.cz}`:"-- : --"],
      ["POSITION",`${p.position.x.toFixed(1)} / ${p.position.y.toFixed(1)} / ${p.position.z.toFixed(1)}`],
      ["BATTERY",`${Math.round(p.flashBattery)}%`],
      ["HEALTH",`${Math.round(p.health)}%`],
      ["LIGHT STATE",this.game.lightState],
      ["CHUNKS",this.game.world.chunks.size],
      ["QUALITY",this.game.quality.mode.toUpperCase()]
    ].map(([k,v])=>`<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("");
    this.sync();
  }

  open(){
    if(!this.game.admin.enabled)return;
    this.opened=true;
    this.root.classList.remove("hidden");
    this.update();
    document.exitPointerLock?.();
    if(this.opener){
      this.opener.hidden=true;
      this.opener.setAttribute("aria-expanded","true");
    }
  }

  close(){
    this.opened=false;
    this.root.classList.add("hidden");
    if(this.opener){
      this.opener.hidden=!this.game.admin.enabled;
      this.opener.setAttribute("aria-expanded","false");
    }
  }
}
