# Entity model pack

The runtime loads committed GLB entity assets from this directory. The deployment bootstrap can populate missing files once, then commits the binaries back into this repository so the browser never needs Sketchfab or another model repository at runtime.

Current researched CC BY 4.0 model sources:

- `smiler.glb` - 🇧🇷 Fog 🇧🇷
  https://sketchfab.com/3d-models/smiler-entity3-backrooms-994d17d347da4806968bb8ed9af5dedd
- `hound.glb` - 🇧🇷 Fog 🇧🇷
  https://sketchfab.com/3d-models/hound-backrooms-b835cbb0440942a0856da6cefd365d38
- `skinstealer.glb` - Speed12 / RocketOfficial
  https://sketchfab.com/3d-models/skin-stealer-the-backrooms-blender-302-c0db7c843ce44bb0a86a0b3a7d7884e1
- `duller.glb` - Hunter198511
  https://sketchfab.com/3d-models/backrooms-entity-6-duller-84d9383ca8dc4bdbbeba87dae49ccecb
- `deathmoth.glb` - Bittergiggle Playz [OFFICIAL]
  https://sketchfab.com/3d-models/deathmoth-backrooms-6101e3e3991545d6a8cce026fb2a51b2
- `faceling.glb` - TacoModels / original model by AlanH1213
  https://sketchfab.com/3d-models/backrooms-faceling-ps1psx-style-76ff872b6d12402ba6d363c6d16f64c7
- `partygoer.glb` - bigdowsey
  https://sketchfab.com/3d-models/the-partygoer-backrooms-entity-0593ef4788b146e4b2f820b10245a948
- `bacteria-animation-pack.glb` - primary Bacteria runtime model with 16 KinemIQ animation clips merged onto one shared rig.
  The model and animation exports were supplied through the KinemIQ workflow. The export did not include upstream source/license metadata, so provenance is intentionally not guessed.
  The merged GLB contains 55 nodes, 20 skinned meshes/skins, and 16 named animation clips. See bacteria-animation-pack.json for clip names, durations and loop/one-shot metadata.
- `bacteria-kinemiq-source-exports.zip` - audited original individual GLB exports, KinemIQ project metadata and source manifest. Retained for re-export and per-clip inspection.

- `bacteria-roof-v2.glb` - legacy fallback model by Unschooling with Fin (CC BY 4.0)
  https://sketchfab.com/3d-models/accurate-backrooms-bacteria-v2-with-animations-c067bae794c14fc1969fe22605cdd837
  The committed source GLB identifies itself as “Accurate Backrooms Bacteria v2 with Animations” and includes five animation clips. The committed runtime copy is Meshopt-compressed from 11.73 MB to about 2.73 MB; retain the original source file when reprocessing it.

The Sketchfab source pages listed above show Creative Commons Attribution licensing. The KinemIQ model/export did not include separate source or license metadata; do not infer a license for it.

The bootstrap script accepts one-time direct `.glb` URLs through the `directUrl` fields or matching Actions secrets. It can also resolve Sketchfab downloads with the `SKETCHFAB_ACCESS_TOKEN` Actions secret. Sketchfab's official download API requires authenticated access, and its returned archive links are temporary. After the GLB is committed here, none of that is needed for the game or ordinary deployment.

The runtime remains self-contained. Missing model files fall back safely until their one-time sources are configured.

- The KinemIQ Bacteria_Chase_Idle source clip is retained for review but not selected automatically: its exported hips transform starts about 3.8 units off-origin and with a strongly tilted initial pose. A stationary chase pause uses Bacteria_Idle; Bacteria_Stalking is reserved for the actual stalk state.
- The merged runtime pack keeps locomotion/stance root motion in place because game AI moves the entity. Run Start/Loop/End share exact pose boundaries; Run End eases into Idle. Attack Lunge retains its relative lunge; Jumpscare has a bounded forward root displacement. Crouch End and Crawl End now blend their final 42% into the Idle standing pose, while the original source exports remain preserved in the ZIP.
