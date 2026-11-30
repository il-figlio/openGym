// Locally generated triangle meshes. Pose points use x right, y up, z forward.
import { STUDIO_GEAR, STUDIO_SLOTS } from '../studio-rewards.js'

const forms=[
  {id:'explorer',name:'Orbital Explorer',accent:'#f27745',type:'Flight engineer'},
  {id:'warden',name:'Grove Warden',accent:'#9cdb76',type:'Forest guardian'},
  {id:'paladin',name:'Helio Paladin',accent:'#ffb44f',type:'Solar knight'},
  {id:'tidal',name:'Tidal Automaton',accent:'#71e8ef',type:'Abyssal machine'},
  {id:'revenant',name:'Obsidian Revenant',accent:'#d59fff',type:'Arcane sentinel'}
];
const sockets = Object.fromEntries(Object.keys(STUDIO_SLOTS).map(slot => [slot,
  STUDIO_GEAR.filter(item => item.slot === slot).map(item => [item.name, item.legacyAt ?? (item.price ? Infinity : 0)]),
]))
const slotIndex = { head: 1, shoulders: 2, wrists: 3, back: 4 }
const VERTEX_FLOATS = 12 // position, normal, color, emission, polish, gear slot
const TRIANGLE_FLOATS = 3 * VERTEX_FLOATS
const finish = (color, polish, emission = 0) => ({ color, polish, emission })
const gearMaterials = {
  visorFrame: finish('#574461', .82), visorBevel: finish('#9576ab', .82),
  glass: finish('#422f52', .96), amethyst: finish('#d482ff', .56, 1),
  bracer: finish('#533f32', .15), bronze: finish('#ba9463', .78),
  fern: finish('#81e77e', .36, .8), fernTip: finish('#c5ffc0', .4, .94),
  iron: finish('#35303a', .68), copper: finish('#ad4b3a', .75),
  copperEdge: finish('#df7958', .82), ember: finish('#ffae55', .42, 1),
  slate: finish('#394754', .48), fog: finish('#c2c8c4', .47),
  receiver: finish('#6ce3ff', .4, 1), silver: finish('#b9c4cf', .78),
  flightBlue: finish('#496b86', .68), iceCloth: finish('#91bace', .13),
  glacier: finish('#d9f5ff', .34, .63), wood: finish('#71533d', .22),
  canopy: finish('#4f7751', .34), moss: finish('#88ae66', .24),
  brass: finish('#c48e46', .76), sun: finish('#ffd47b', .48, .83),
  ocean: finish('#214c5e', .72), lagoon: finish('#59dacf', .48, .93),
  veil: finish('#4b3b63', .47), violetEdge: finish('#ac87cf', .58),
  rubber: finish('#4b5057', .15), utility: finish('#a08970', .26),
  canvas: finish('#9e654e', .13), stitching: finish('#f0ccaa', .12),
}
const headFit = {
  explorer:[.173,.171],warden:[.146,.148],paladin:[.158,.157],
  tidal:[.183,.207],revenant:[.189,.178],
}
// Explorer already has a molded tank. The other rigs hold these compact packs
// closer to the spine, over the backplate or cloak rather than over the tank depth.
const backSetback = { explorer:0,warden:.071,paladin:.082,tidal:.083,revenant:.078 }
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,k)=>a.map(v=>v*k);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>mul(a,1/(Math.hypot(...a)||1));
const mix=(a,b,t)=>add(mul(a,1-t),mul(b,t));
const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const colorCache=new Map();
function rgb(hex){
  if(!colorCache.has(hex)){
    let s=String(hex).replace('#','');if(s.length===3)s=s.split('').map(x=>x+x).join('');
    const n=parseInt(s,16);colorCache.set(hex,[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]);
  }
  return colorCache.get(hex);
}
const defaultPose=()=>{
  const hip=[0,.86,0],shoulder=[0,1.39,0],head=[0,1.64,0];
  return {hip,shoulder,head,arms:[-1,1].map(s=>({shoulder:[s*.255,1.39,0],elbow:[s*.36,1.09,.005],hand:[s*.38,.84,.085]})),
    legs:[-1,1].map(s=>({hip:[s*.127,.86,0],knee:[s*.15,.49,.042],ankle:[s*.16,.12,0],toe:[s*.16,.065,.15]}))};
};
function basisY(axis,hint=[1,0,0]){
  const y=norm(axis);
  if(Math.abs(dot(y,hint))>.95)hint=[0,0,1];
  const z=norm(cross(hint,y)),x=norm(cross(y,z));
  return {x,y,z};
}
function makeModel(opts){
  const pose=opts.pose||defaultPose(), verts=[];
  let currentSlot = 0
  const form=forms.find(item=>item.id===opts.form)||forms[0];
  const explorer=form.id==='explorer',warden=form.id==='warden';
  const accent=opts.accent||form.accent;
  const equipped=opts.gear||{wrists:opts.wraps?'Gold wrist wraps':'None',shoulders:opts.accessory};
  const gear=opts.gearOnly ? {[opts.gearOnly]:equipped[opts.gearOnly]} : equipped;
  const unit=Number(opts.size)||1;
  const {hip,shoulder,head,arms,legs}=pose;
  const shoulders=norm(sub(arms[1].shoulder,arms[0].shoulder));
  const torso=basisY(sub(shoulder,hip),shoulders);
  const point=(origin,b,x,y,z)=>add(origin,add(mul(b.x,x*unit),add(mul(b.y,y*unit),mul(b.z,z*unit))));
  const at=(x,y,z)=>point(shoulder,torso,x,y,z);
  const hat=(x,y,z)=>point(head,torso,x,y,z);
  function tri(a,b,c,color,glow=0){
    const n=norm(cross(sub(b,a),sub(c,a))),col=rgb(color.color ?? color);
    for(const p of [a,b,c])verts.push(...p,...n,...col,color.emission ?? glow,color.polish ?? 0,currentSlot);
  }
  // Levels are [height, half width, half depth, optional depth offset].
  function rings(origin,b,levels,sides,color,glow=0,offset=0,capped=true){
    let last;
    for(const [y,rx,rz,cz=0] of levels){
      const row=[];
      for(let i=0;i<sides;i++){const th=2*Math.PI*i/sides+offset;row.push(point(origin,b,rx*Math.sin(th),y,cz+rz*Math.cos(th)))}
      if(last)for(let i=0;i<sides;i++){
        const j=(i+1)%sides;tri(last[i],last[j],row[i],color,glow);tri(row[i],last[j],row[j],color,glow);
      }
      if(!last&&capped)for(let i=1;i<sides-1;i++)tri(row[0],row[i+1],row[i],color,glow);
      last=row;
    }
    if(capped)for(let i=1;i<sides-1;i++)tri(last[0],last[i],last[i+1],color,glow);
  }
  function gem(center,rx,ry,rz,color,b=torso,glow=0){
    rings(center,b,[[-ry,.03*rx,.03*rz],[-ry*.44,rx*.87,rz*.87],[0,rx,rz],[ry*.52,rx*.84,rz*.84],[ry,.05*rx,.05*rz]],8,color,glow,Math.PI/8);
  }
  function tube(a,b,r0,r1,color,sides=8){
    const length=Math.hypot(...sub(b,a))/unit;
    if(length<.0001)return;
    rings(a,basisY(sub(b,a)),[[0,r0,r0],[length,r1,r1]],sides,color);
  }
  function shell(a,b,profile,color,capped=true){
    const length=Math.hypot(...sub(b,a))/unit;
    rings(a,basisY(sub(b,a),shoulders),profile.map(([t,rx,rz])=>[length*t,rx,rz]),8,color,0,Math.PI/8,capped);
  }
  function plate(coords,color,glow=0){for(let i=1;i<coords.length-1;i++)tri(coords[0],coords[i],coords[i+1],color,glow)}
  function raisedPlate(project, outline, depth, face, edge) {
    const outer = outline.map(vertex => project(...vertex))
    const inner = outline.map(([x,y,z]) => project(x,y,z+depth))
    plate(outer,face)
    for (let i=0;i<outer.length;i++) {
      const j = (i+1)%outer.length
      plate([outer[i],outer[j],inner[j],inner[i]],edge)
    }
  }
  function leaf(a,b,width,col,ref=torso.z){
    const line=sub(b,a),middle=mix(a,b,.43);
    let side=norm(cross(line,ref));if(Math.hypot(...side)<.1)side=torso.x;
    const edge=mul(side,width*unit),ridge=add(middle,mul(ref,width*.32*unit));
    const l=sub(middle,edge),r=add(middle,edge);
    tri(a,r,ridge,col);tri(r,b,ridge,col);tri(b,l,ridge,col);tri(l,a,ridge,col);
  }
  const outfits={Alpine:['#224f45','#9ac5ad','#557d6c'],Clay:['#673e36','#d8a285','#926451'],Midnight:['#333251','#ae9fd1','#635d85'],Summit:['#3f484b','#e4d4a1','#8d856a']};
  const baseColors={
    explorer:['#253944','#d4dcd6','#9aacae'],warden:['#413b3e','#a88b62','#61574d'],
    paladin:['#66392c','#f5cc75','#bc873c'],tidal:['#123746','#91d7cf','#297888'],
    revenant:['#201d34','#b4a6cd','#4a4563']
  };
  const [dark,trim,armor]=outfits[opts.outfit]||baseColors[form.id];
  const ink=explorer?'#132430':'#39413b';
  const energy = finish(accent, .3, .85)
  const alloy = finish(trim, .68)
  const m = gearMaterials
  function addArmGear(sh,e,w,s){
    currentSlot = slotIndex.wrists
    if(gear.wrists==='Gold wrist wraps'){
      shell(e,w,[[.71,.066,.066],[.91,.062,.062]],'#e7b853',false);
      shell(e,w,[[.75,.068,.068],[.79,.067,.067]],m.bronze,false);
    }
    if(gear.wrists==='Pulse cuffs'){
      shell(e,w,[[.69,.073,.075],[.91,.060,.062]],'#252939',false);
      shell(e,w,[[.75,.073,.076],[.79,.071,.073]],energy,false);
    }
    if (gear.wrists === 'Ion bracers') {
      shell(e, w, [[.44,.074,.073],[.5,.093,.092],[.72,.09,.089],[.92,.073,.072],[.96,.063,.064]], m.bracer, false)
      shell(e, w, [[.44,.077,.076],[.48,.094,.092],[.52,.095,.093]], m.bronze, false)
      shell(e, w, [[.89,.077,.076],[.92,.078,.076],[.96,.065,.066]], m.bronze, false)
      shell(e, w, [[.59,.094,.093],[.627,.094,.093]], m.fern, false)
      shell(e, w, [[.777,.087,.085],[.814,.085,.083]], m.fern, false)
      // A raised leaf-shaped contact bridges the two luminous coils on the outer wrist.
      const frame = basisY(sub(w,e),shoulders)
      const mark = (t,x,z) => point(mix(e,w,t), frame, s*x, 0, -z)
      const top = mark(.49,.059,.078), bottom = mark(.91,.034,.073)
      const left = mark(.67,.033,.095), right = mark(.66,.078,.059), ridge = mark(.66,.061,.09)
      plate([top,left,bottom,right], m.bronze)
      tri(top,left,ridge,m.fern)
      tri(ridge,left,bottom,m.fernTip)
      tri(top,ridge,right,m.bracer)
      tri(ridge,bottom,right,m.fern)
    }
    if (gear.wrists === 'Glacier wraps') {
      shell(e,w,[[.59,.068,.068],[.65,.073,.072],[.87,.065,.067],[.93,.056,.057]],m.iceCloth,false)
      const frame = basisY(sub(w,e),shoulders)
      const wrap = (x,t,z) => point(mix(e,w,t),frame,s*x,0,-z)
      raisedPlate(wrap,[[-.047,.63,.061],[.035,.68,.074],[.056,.81,.063],[-.034,.776,.065]],-.012,m.fog,m.flightBlue)
      for (const stagger of [0,.038,.076]) {
        tube(wrap(-.034,.665+stagger,.071),wrap(.042,.731+stagger,.075),.003,.003,m.glacier,5)
      }
    }
    if (gear.wrists === 'Eclipse clasps') {
      shell(e,w,[[.68,.074,.072],[.73,.077,.078],[.88,.064,.065],[.92,.061,.061]],m.iron,false)
      const frame = basisY(sub(w,e),shoulders)
      const buckle = (x,t,z) => point(mix(e,w,t),frame,s*x,0,-z)
      raisedPlate(buckle,[[-.051,.71,.063],[.021,.67,.075],[.068,.75,.071],[.039,.89,.087],[-.041,.88,.081]],-.024,m.veil,m.violetEdge)
      gem(buckle(.014,.78,.106),.030,.031,.011,m.amethyst,frame)
      tube(buckle(-.039,.76,.087),buckle(-.037,.84,.092),.004,.004,m.silver,5)
    }
    if (gear.wrists === 'Tempo wraps') {
      shell(e,w,[[.56,.072,.073],[.63,.077,.077],[.88,.064,.066],[.94,.060,.059]],m.canvas,false)
      shell(e,w,[[.59,.074,.075],[.62,.078,.078]],m.stitching,false)
      shell(e,w,[[.875,.066,.067],[.90,.066,.066]],m.stitching,false)
      const frame = basisY(sub(w,e),shoulders)
      const strap = (x,t,z) => point(mix(e,w,t),frame,s*x,0,-z)
      raisedPlate(strap,[[-.052,.68,.068],[.049,.68,.068],[.046,.82,.068],[-.051,.82,.069]],-.020,m.rubber,m.iron)
      for (const x of [-.026,0,.026]) {
        tube(strap(x,.712,.075),strap(x,.786,.074),.004,.004,m.stitching,5)
      }
    }
    currentSlot = slotIndex.shoulders
    if(gear.shoulders==='Field shields'){
      shell(sh,e,[[0,.097,.097],[.12,.128,.128],[.31,.125,.119],[.43,.094,.093]],alloy);
    }
    if (gear.shoulders === 'Ember mantles') {
      const frame = basisY(sub(sh,e),shoulders)
      rings(sh,frame,[[-.148,.085,.077],[-.117,.124,.111],[-.065,.134,.122],[-.02,.129,.117],[.026,.101,.093]],8,m.iron)
      // The copper shell drops to a point over the upper arm, exposing a dark skirt.
      const tier = (angle,level) => {
        const scallop = -.032 * Math.abs(Math.sin(angle))
        const [height,rx,rz,drape] = level
        return point(sh,frame,rx*Math.sin(angle),height+drape*scallop,rz*Math.cos(angle))
      }
      const levels = [[-.074,.143,.13,1],[-.063,.149,.137,1],[-.046,.151,.138,.88],
        [.002,.143,.128,.5],[.033,.112,.097,.2],[.052,.062,.052,0],[.056,0,0,0]]
      const materials = [m.ember,m.copperEdge,m.copper,m.copper,m.copperEdge,m.copper]
      for (let i=0;i<8;i++) {
        const a=2*Math.PI*i/8, b=2*Math.PI*(i+1)/8
        for (let j=0;j<materials.length;j++) {
          const p=tier(a,levels[j]),q=tier(b,levels[j]),r=tier(b,levels[j+1])
          tri(p,q,r,materials[j])
          if(j<materials.length-1) tri(p,r,tier(a,levels[j+1]),materials[j])
        }
      }
    }
    if(gear.shoulders==='Prism pauldrons'){
      const y=norm(sub(sh,e));
      const frontHint=Math.abs(dot(y,torso.z))<.94?torso.z:torso.y;
      const x=norm(cross(y,frontHint)),frame={x,y,z:norm(cross(x,y))};
      const crest=(out,height,depth)=>point(sh,frame,s*out,height,depth);
      const makeFin=(root,tip,width,span)=>{
        const ring=[crest(root[0]-width,root[1],root[2]),crest(root[0],root[1],root[2]+span),
          crest(root[0]+width,root[1],root[2]),crest(root[0],root[1],root[2]-span)];
        const end=crest(...tip);
        const tones=explorer?['#58d4ed','#b4f9ff','#38a8ca','#607bd6']:['#a7fbe1','#d1ffe0','#769ee9','#a08ae4'];
        for(let k=0;k<4;k++)tri(ring[k],ring[(k+1)%4],end,finish(tones[k],.65,.52));
      };
      if(!warden){
        rings(crest(.02,0,0),frame,[[-.11,.098,.104],[-.075,.142,.118],[.005,.145,.125],[.042,.098,.093]],8,'#324c65');
        rings(crest(.02,0,0),frame,[[-.076,.144,.119],[-.058,.148,.120]],8,finish('#69cbdc',.42,.78));
        makeFin([.092,.006,.053],[.198,.113,.035],.046,.041);
        makeFin([.078,.019,-.029],[.167,.151,-.08],.049,.045);
      }else{
        gem(crest(.01,-.022,0),.126,.096,.117,'#516563',frame);
        makeFin([.06,-.018,.069],[.13,.094,.135],.05,.038);
        makeFin([.064,.010,.01],[.17,.144,.022],.057,.052);
        makeFin([.05,.005,-.065],[.12,.124,-.14],.045,.043);
      }
    }
    if (gear.shoulders === 'Flight shells') {
      const frame = basisY(sub(sh,e),shoulders)
      const casing = (x,y,z) => point(sh,frame,s*x,y,z)
      rings(casing(.012,-.005,0),frame,[[-.13,.083,.086],[-.08,.129,.116],[.025,.138,.118],[.045,.101,.094]],8,m.flightBlue)
      raisedPlate(casing,[[.047,.04,.102],[.126,.029,.082],[.146,-.035,.087],[.101,-.113,.105],[.029,-.094,.12]],-.035,m.fog,m.slate)
      raisedPlate(casing,[[.048,.021,.116],[.106,.010,.103],[.128,-.021,.106],[.069,-.037,.123]],-.008,m.glacier,m.flightBlue)
    }
    if (gear.shoulders === 'Veil guards') {
      const frame = basisY(sub(sh,e),shoulders)
      const tile = (x,y,z) => point(sh,frame,s*x,y,z)
      rings(tile(.027,-.013,0),frame,[[-.151,.08,.067],[-.104,.122,.104],[-.029,.134,.112],[.039,.114,.095],[.059,.066,.067]],8,m.veil)
      for (const shift of [0,.041]) {
        raisedPlate(tile,[[.027,.026-shift,.105],[.118,.016-shift,.108],
          [.145,-.017-shift,.107],[.105,-.079-shift,.132],[.045,-.059-shift,.139]],-.031,m.visorFrame,m.violetEdge)
      }
      gem(tile(.101,-.026,.145),.020,.030,.012,m.amethyst,frame)
    }
    if (gear.shoulders === 'Spotter pads') {
      const frame = basisY(sub(sh,e),shoulders)
      const pad = (x,y,z) => point(sh,frame,s*x,y,z)
      rings(pad(.013,-.01,0),frame,[[-.12,.081,.087],[-.08,.115,.117],[.02,.126,.119],[.05,.095,.098]],8,m.rubber)
      raisedPlate(pad,[[-.024,.026,.104],[.073,.035,.109],[.104,.007,.115],
        [.093,-.083,.114],[.056,-.112,.101],[-.027,-.091,.113]],-.037,m.utility,m.rubber)
      for (const y of [-.076,-.038,.001]) {
        tube(pad(-.014,y,.124),pad(.084,y,.124),.008,.008,m.rubber,6)
      }
    }
    currentSlot = 0
  }
  function addHeadAndBackGear(){
    currentSlot = slotIndex.head
    if(gear.head==='Beacon crown'){
      tube(hat(.145,.044,-.047),hat(.165,.302,-.042),.022,.009,alloy);
      gem(hat(.165,.302,-.042),.035,.046,.033,energy);
    }
    if(gear.head==='Halo arc'){
      for(let i=0;i<10;i++){
        const arc=j=>hat(.202*Math.cos(j*Math.PI/10),.18+.17*Math.sin(j*Math.PI/10),-.08);
        tube(arc(i),arc(i+1),.011,.011,energy);
      }
    }
    if (gear.head === 'Rift visor') {
      // The wrap follows each helmet's temple width and clears the native eye sockets.
      const [width,depth] = headFit[form.id]
      // Each station carries the top and bottom of a continuous, folded lens.
      const stations = [[0,.052,-.015,.020],[.36,.068,-.037,.014],
        [.73,.092,-.008,-.005],[1,.084,.032,-.080]]
      for (const s of [-1, 1]) {
        const edge = ([x,top,bottom,z],atTop,y=0,dz=0) =>
          hat(s*width*x,(atTop?top:bottom)+y,depth+z+dz)
        for (let i=0;i<stations.length-1;i++) {
          const a=stations[i], b=stations[i+1]
          plate([edge(a,true,-.018),edge(b,true,-.018),edge(b,false,0,-.006),edge(a,false,0,-.006)],m.glass)
          plate([edge(a,true,.005),edge(b,true,.005),edge(b,true,-.018,.004),edge(a,true,-.018,.004)],m.visorFrame)
          plate([edge(a,true,.012,-.012),edge(b,true,.012,-.012),edge(b,true,.005),edge(a,true,.005)],m.visorBevel)
        }
        const prism = (x,dy) => {
          const i = x<.36 ? 0 : 1, a=stations[i], b=stations[i+1]
          return edge(mix(a,b,(x-a[0])/(b[0]-a[0])),true,dy,.009)
        }
        plate([prism(.055,-.015),prism(.37,-.001),prism(.705,-.005),prism(.37,-.022)],m.amethyst)
        const temple = edge(stations[3],true,-.011,-.005)
        tube(temple,hat(s*(width+.001),.074,-.011),.017,.012,m.visorFrame)
        tube(hat(s*(width+.001),.074,-.011),hat(s*(width-.026),.042,-.067),.012,.006,m.visorFrame)
      }
    }
    if (gear.head === 'Fern circlet') {
      const [width,depth] = headFit[form.id]
      const rim = (angle,y) => hat(width*Math.sin(angle),y,depth*Math.cos(angle))
      for (const s of [-1,1]) {
        for (let i=0;i<5;i++) {
          const angle = i*.32
          const root = rim(s*angle,.096+.007*i)
          const next = rim(s*(angle+.32),.103+.007*i)
          tube(root,next,.012,.012,m.bronze,6)
          if (i<4) {
            leaf(root,rim(s*(angle+.29),.16+.012*i),.025,i%2 ? m.canopy : m.moss)
            tube(root,rim(s*(angle+.21),.147+.010*i),.003,.002,m.fern,5)
          }
        }
        gem(rim(s*.43,.107),.016,.020,.012,m.fern)
      }
      gem(hat(0,.107,depth+.013),.028,.037,.017,m.fernTip)
    }
    if (gear.head === 'Suncrest') {
      const [width,depth] = headFit[form.id]
      const goldEdge = depth+.025
      const mount = [[-width*.91,.094,depth-.067],[-width*.59,.134,depth-.027],
        [0,.174,goldEdge],[width*.59,.134,depth-.027],[width*.91,.094,depth-.067]]
      for (let i=1;i<mount.length;i++) tube(hat(...mount[i-1]),hat(...mount[i]),.018,.018,m.brass,7)
      for (const i of [-3,-2,-1,0,1,2,3]) {
        const x = i*.034, height = .213-Math.abs(i)*.014
        const base = hat(x,height-.048,goldEdge-Math.abs(i)*.012)
        const tip = hat(x*1.45,height+.087-Math.abs(i)*.012,goldEdge-Math.abs(i)*.016)
        leaf(base,tip,i===0 ? .025 : .017,i%2 ? m.brass : m.sun)
      }
      gem(hat(0,.173,goldEdge+.016),.031,.034,.016,m.ember)
    }
    if (gear.head === 'Abyss lens') {
      const [width,depth] = headFit[form.id]
      const axis = { x:torso.x,y:torso.z,z:mul(torso.y,-1) }
      const center = hat(0,.032,depth-.005)
      for (const s of [-1,1]) {
        raisedPlate(hat,[[s*.036,.069,depth+.012],[s*width*.84,.075,depth-.024],
          [s*width,.034,depth-.057],[s*width*.68,-.024,depth-.013],[s*.035,-.019,depth+.014]],-.018,m.ocean,m.slate)
        tube(hat(s*.075,.046,depth+.029),hat(s*width*.84,.047,depth-.025),.005,.004,m.lagoon,6)
      }
      rings(center,axis,[[0,.067,.065],[.024,.073,.071],[.046,.059,.059]],10,m.ocean)
      rings(center,axis,[[.043,.059,.059],[.051,.050,.050]],10,m.lagoon)
      gem(hat(0,.032,depth+.056),.041,.041,.012,m.glass,torso,.5)
      gem(hat(-.014,.049,depth+.067),.012,.012,.005,m.glacier)
    }
    currentSlot = slotIndex.back
    const back = (x,y,z) => at(x,y,z+backSetback[form.id])
    // Back gear is shallow enough to follow floor and bench poses.
    if(gear.back==='Signal pack'){
      rings(at(0,-.14,-.252),torso,[[-.148,.085,.032],[-.117,.122,.052],[.116,.122,.052],[.147,.085,.033]],8,m.slate)
      // Two mirrored, notched impact shells leave the receiver visible between them.
      const columns = [[-.125,.043,.095,-.299],[-.102,.016,.138,-.326],[-.07,.014,.14,-.333],
        [-.048,.014,.104,-.333],[.048,.014,.104,-.333],[.07,.014,.14,-.333],
        [.102,.016,.138,-.326],[.125,.043,.095,-.299]]
      for (const side of [-1,1]) {
        const profile = ([x,lo,hi,z]) => [
          at(x,-.14+side*lo,-.265), at(x,-.14+side*(lo+.013),z),
          at(x,-.14+side*(hi-.02),z), at(x,-.14+side*hi,-.292), at(x,-.14+side*hi,-.265),
        ]
        const strips = columns.map(profile)
        for (let i=0;i<strips.length-1;i++) {
          const a=strips[i],b=strips[i+1]
          for(let j=0;j<a.length-1;j++) plate([a[j],b[j],b[j+1],a[j+1]],m.fog)
        }
        plate(strips[0],m.fog)
        plate(strips[strips.length-1],m.fog)
      }
      tube(at(-.08,-.14,-.31),at(.08,-.14,-.31),.012,.012,m.slate)
      tube(at(-.068,-.14,-.317),at(.068,-.14,-.317),.0065,.0065,m.receiver)
    }
    if(gear.back==='Comet vanes'){
      for(const side of [-1,1])leaf(at(side*.076,.025,-.236),at(side*.21,-.29,-.284),.067,energy,mul(torso.z,-1));
    }
    if (gear.back === 'Lunar fins') {
      for (const side of [-1, 1]) {
        const root = at(side*.07,.01,-.269), tip = at(side*.218,-.266,-.271)
        leaf(root, tip, .074, m.silver, mul(torso.z,-1))
        leaf(at(side*.08,-.033,-.28), at(side*.198,-.257,-.281), .029, finish('#917bd5',.44,.65), mul(torso.z,-1))
      }
    }
    if (gear.back === 'Barkplate') {
      const bark = [[0,.013,-.254],[.135,-.043,-.264],[.149,-.137,-.264],
        [.081,-.267,-.279],[0,-.31,-.279],[-.081,-.267,-.279],[-.149,-.137,-.264],[-.135,-.043,-.264]]
      raisedPlate(back,bark,.054,m.wood,m.bracer)
      for (const s of [-1,1]) {
        leaf(back(s*.009,-.109,-.278),back(s*.122,-.075,-.273),.056,m.canopy,mul(torso.z,-1))
        leaf(back(s*.016,-.21,-.284),back(s*.105,-.163,-.275),.047,m.moss,mul(torso.z,-1))
        tube(back(s*.02,-.047,-.276),back(s*.012,-.258,-.29),.006,.004,m.bronze,5)
      }
      gem(back(0,-.146,-.30),.028,.063,.013,m.fern)
    }
    if (gear.back === 'Solar collar') {
      const axis = { x:torso.x,y:mul(torso.z,-1),z:torso.y }
      const center = back(0,-.098,-.231)
      rings(center,axis,[[0,.106,.099],[.030,.105,.099],[.048,.091,.086]],12,m.brass)
      rings(center,axis,[[.047,.084,.080],[.055,.070,.066]],12,m.rubber)
      for (let i=0;i<10;i++) {
        const angle = i*Math.PI/5
        const start = back(.065*Math.sin(angle),-.098+.065*Math.cos(angle),-.295)
        const end = back(.094*Math.sin(angle),-.098+.094*Math.cos(angle),-.283)
        leaf(start,end,.012,m.sun,mul(torso.z,-1))
      }
      gem(back(0,-.098,-.304),.041,.041,.013,m.ember)
    }
    if (gear.back === 'Training pack') {
      const top = [[-.068,-.025,-.277],[.068,-.025,-.277],[.093,-.058,-.29],
        [.093,-.25,-.296],[.058,-.291,-.285],[-.058,-.291,-.285],[-.093,-.25,-.296],[-.093,-.058,-.29]]
      raisedPlate(back,top,.066,m.rubber,m.utility)
      raisedPlate(back,[[-.065,-.122,-.304],[.065,-.122,-.304],[.072,-.236,-.306],
        [.051,-.256,-.304],[-.051,-.256,-.304],[-.072,-.236,-.306]],.018,m.canvas,m.utility)
      for (const s of [-1,1]) {
        tube(back(s*.048,-.053,-.289),back(s*.058,-.256,-.314),.012,.009,m.slate,6)
        gem(back(s*.052,-.122,-.313),.015,.020,.009,m.bronze)
      }
      tube(back(-.04,-.026,-.27),back(-.03,.003,-.27),.011,.011,m.rubber,6)
      tube(back(-.03,.003,-.27),back(.03,.003,-.27),.011,.011,m.rubber,6)
      tube(back(.03,.003,-.27),back(.04,-.026,-.27),.011,.011,m.rubber,6)
    }
    currentSlot = 0
  }
  if(opts.gearOnly){
    arms.forEach(({shoulder:sh,elbow:e,hand:w},i)=>addArmGear(sh,e,w,i?1:-1));
    addHeadAndBackGear();
    return new Float32Array(verts);
  }
  // Waist, spine, shoulder yoke. Moving extremities share the same local rig.
  shell(hip,shoulder,[[0,.16,.105],[.16,.178,.12],[.36,.146,.105],[.76,.218,.13],[1,.235,.113]],dark);
  tube(shoulder,head,.074,.067,dark);
  for(let i=0;i<2;i++){
    const s=i?1:-1,{hip:h,knee:k,ankle:a,toe}=legs[i];
    const {shoulder:sh,elbow:e,hand:w}=arms[i];
    shell(h,k,[[0,.099,.091],[.17,.113,.10],[.75,.09,.082],[1,.067,.063]],dark);
    shell(k,a,[[0,.072,.069],[.27,.088,.082],[.87,.059,.056],[1,.058,.053]],armor);
    shell(sh,e,[[0,.084,.084],[.25,.088,.085],[.8,.061,.059],[1,.057,.052]],dark);
    shell(e,w,[[0,.064,.064],[.23,.074,.071],[.92,.048,.048],[1,.046,.045]],armor);
    gem(k,.078,.081,.076,warden?'#75604e':trim);
    gem(w,.061,.074,.055,dark);
    const forward=norm(sub(toe,a)),bootRight=norm(cross(torso.y,forward));
    const boot={x:bootRight,y:norm(cross(forward,bootRight)),z:forward};
    rings(mix(a,toe,.49),boot,[[-.034,.077,.119],[.004,.079,.127],[.051,.061,.100],[.073,.045,.048,-.034]],8,ink,0,Math.PI/8);
    addArmGear(sh,e,w,s);
    if(explorer){
      shell(h,k,[[.18,.112,.107],[.27,.119,.111],[.62,.099,.095],[.72,.09,.087]],trim);
      shell(k,a,[[.24,.091,.090],[.37,.089,.088]],accent);
      shell(sh,e,[[.0,.091,.093],[.12,.115,.105],[.32,.11,.103],[.43,.082,.079]],trim);
      shell(e,w,[[.18,.079,.078],[.36,.079,.075]],accent);
      const tank=at(s*.15,-.13,-.166);
      rings(tank,torso,[[-.19,.054,.057],[-.163,.069,.074],[.124,.069,.074],[.158,.049,.052]],10,'#617783');
      rings(tank,torso,[[-.07,.072,.078],[-.043,.072,.078]],10,accent);
      // Hard-surface diagonal plates frame a luminous chest core.
      plate([at(s*.015,-.006,.15),at(s*.161,.021,.106),at(s*.234,-.066,.079),at(s*.128,-.176,.119),at(s*.025,-.158,.152)],trim);
      plate([at(s*.03,-.04,.154),at(s*.147,-.026,.117),at(s*.123,-.052,.127),at(s*.032,-.074,.156)],accent);
      gem(hat(s*.143,0,0),.026,.075,.068,armor);
      for(const y of [-.035,-.012,.011])tube(hat(s*.161,y,-.03),hat(s*.161,y,.021),.006,.006,ink);
      // Offset radio receiver and a fabric shoulder tag distinguish front from rear.
      if(s===1){
        tube(at(.166,.035,-.14),at(.175,.15,-.14),.011,.007,ink);
        tube(at(.175,.14,-.14),at(.176,.16,-.14),.009,.009,accent);
      }
      const thigh=add(mix(h,k,.4),mul(torso.z,.098*unit));
      gem(thigh,.032,.047,.010,armor);
    }else if(warden){
      // Bark wraps, fluted shin guards and a double-layered leaf mantle.
      for(const f of [.24,.47,.68])shell(k,a,[[f,.085-f*.033,.087-f*.038],[f+.045,.087-f*.033,.089-f*.038]],'#987a58');
      for(const f of [.26,.56])shell(e,w,[[f,.077-f*.02,.078-f*.02],[f+.059,.077-f*.02,.078-f*.02]],'#b18b59');
      for(const [x,y,z,len,width,col] of [
        [.10,.008,.10,.26,.069,'#507355'],[.17,.015,.055,.23,.075,'#71946b'],
        [.22,.027,.008,.21,.068,'#42624f'],[.17,.016,-.072,.26,.08,'#648268'],
        [.07,.006,-.105,.29,.068,'#3b5a49']
      ]){
        leaf(at(s*x,y,z),at(s*(x+.085),y-len,z+.036),width,col,z<0?mul(torso.z,-1):torso.z);
      }
      // A long split cloak remains close to the back and clear of the elbows.
      leaf(at(s*.12,-.008,-.099),at(s*.216,-.658,-.172),.13,'#3f5f4d',mul(torso.z,-1));
      leaf(at(s*.055,.002,-.114),at(s*.112,-.605,-.197),.091,'#516f55',mul(torso.z,-1));
      for(const [y,x] of [[-.25,.11],[-.32,.09],[-.385,.07]]){
        leaf(at(s*x,y+.035,.094),at(s*.019,y-.025,.126),.021,'#8b7451');
      }
      const tip=point(h,torso,s*.038,-.23,.070);
      leaf(point(h,torso,0,.04,.084),tip,.078,'#5d7660');
      // Crown branches taper to a point, with a second fork angled forward.
      const branch=[[.102,.09,-.014],[.172,.19,-.045],[.215,.267,-.071],[.207,.346,-.057]];
      const p=branch.map(([x,y,z])=>hat(s*x,y,z));
      tube(p[0],p[1],.032,.022,'#a38360');tube(p[1],p[2],.022,.015,'#bd9a6d');tube(p[2],p[3],.015,.001,'#d4b78c');
      tube(p[1],hat(s*.144,.276,.012),.017,.002,'#bf9c70');
      tube(mix(p[1],p[2],.67),hat(s*.27,.274,-.045),.012,.001,'#cfb087');
      leaf(hat(s*.113,.072,0),hat(s*.214,.135,.022),.032,accent);
    }else{
      shell(h,k,[[.12,.117,.108],[.28,.123,.112],[.55,.111,.098],[.67,.094,.089]],armor);
      shell(k,a,[[.20,.093,.093],[.32,.092,.09]],trim);
      shell(sh,e,[[.04,.104,.101],[.24,.112,.105],[.44,.083,.079]],armor);
      if(form.id==='paladin'){
        leaf(at(s*.068,-.01,.124),at(s*.235,-.07,.105),.068,trim);
        leaf(at(s*.136,-.022,-.104),at(s*.177,-.53,-.186),.112,'#8e433f',mul(torso.z,-1));
      }
      if(form.id==='tidal'){
        leaf(hat(s*.128,.004,-.017),hat(s*.247,.094,-.081),.065,armor);
        tube(at(s*.156,-.33,.071),at(s*.20,-.067,.093),.018,.025,accent);
      }
      if(form.id==='revenant'){
        leaf(at(s*.104,.061,.055),at(s*.291,-.10,.035),.067,trim);
        leaf(at(s*.137,.041,-.113),at(s*.219,-.53,-.18),.114,armor,mul(torso.z,-1));
      }
    }
  }
  if(explorer){
    rings(at(0,-.415,0),torso,[[-.023,.168,.118],[.026,.168,.116]],10,armor);
    gem(at(0,-.413,.114),.042,.031,.016,accent);
    rings(at(0,-.155,-.165),torso,[[-.17,.115,.082],[-.116,.148,.096],[.11,.15,.106],[.143,.113,.081]],8,ink);
    for(let i=0;i<3;i++)tube(at(-.09,-.23+.044*i,-.255),at(.09,-.23+.044*i,-.255),.012,.012,armor);
    rings(head,torso,[[-.125,.082,.079],[-.094,.123,.115],[-.036,.148,.141],[.064,.151,.139],[.127,.124,.121],[.155,.077,.08]],12,trim);
    // A curved visor spans the forward arc; highlights hug the glass.
    function visor(low,high,color,rx,rz,glow){
      const edge=(angle,y)=>hat(rx*Math.sin(angle),y-.017*(1-Math.cos(angle)),rz*Math.cos(angle)+.008);
      for(let i=0;i<10;i++){
        const a=-1.28+i*.256,b=a+.256;
        plate([edge(a,low),edge(b,low),edge(b,high),edge(a,high)],color,glow);
      }
    }
    visor(-.047,.073,'#182c3c',.154,.15,.1);
    visor(-.029,-.018,'#57c6cb',.156,.152,.7);
    plate([hat(-.068,.042,.15),hat(-.015,.045,.16),hat(-.025,.055,.157),hat(-.062,.054,.151)],'#a3e1de',.5);
    for(const y of [-.202,-.243,-.281]){
      tube(at(-.066,y,.133),at(.066,y,.133),.008,.008,armor);
      tube(at(-.055,y+.004,.141),at(-.028,y+.004,.141),.003,.003,accent);
    }
    rings(at(0,.026,0),torso,[[-.012,.112,.096],[.023,.102,.092]],10,armor);
    gem(at(0,-.1,.149),.030,.033,.012,accent,torso,.45);
  }else if(warden){
    // Individual skirt panels retain shape through deep squats and lunges.
    for(let i=0;i<10;i++){
      const a=i*Math.PI/5,sd=Math.sin(a),cd=Math.cos(a);
      const normal=add(mul(torso.x,sd),mul(torso.z,cd));
      leaf(point(hip,torso,sd*.153,.05,cd*.107),point(hip,torso,sd*.206,-.24-(i%3)*.022,cd*.164),.067,i%2?'#506b50':'#677d57',normal);
    }
    rings(hip,torso,[[.01,.165,.12],[.06,.16,.119]],10,'#7c6551');
    gem(at(0,-.127,.128),.043,.075,.032,accent,torso,.55);
    rings(head,torso,[[-.141,.053,.053,.031],[-.08,.094,.088,.013],[.004,.119,.111],[.092,.122,.109],[.135,.088,.085]],8,'#514937',0,Math.PI/8);
    for(const s of [-1,1]){
      plate([hat(0,.105,.111),hat(s*.114,.082,.066),hat(s*.104,-.012,.086),hat(s*.061,-.083,.087),hat(0,-.14,.064),hat(0,-.015,.139)],s===1?'#ae926e':'#977b59');
      plate([hat(s*.018,.012,.14),hat(s*.1,.043,.093),hat(s*.073,.008,.112),hat(s*.026,-.006,.139)],accent,.85);
      leaf(hat(s*.026,.083,.084),hat(s*.142,.167,.018),.043,'#507854');
    }
    leaf(hat(0,.02,.137),hat(0,.176,.061),.031,'#78916b');
  }
  if(form.id==='paladin'){
    rings(head,torso,[[-.13,.087,.08],[-.083,.13,.122],[.055,.133,.128],[.14,.09,.095],[.16,.041,.061]],8,trim);
    plate([hat(-.119,.044,.108),hat(.119,.044,.108),hat(.081,-.024,.131),hat(0,-.102,.153),hat(-.081,-.024,.131)],'#402e37');
    tube(hat(-.088,.014,.143),hat(.088,.014,.143),.009,.009,accent);
    leaf(hat(0,.128,.071),hat(0,.345,-.126),.096,'#e46b45',torso.x);
    gem(at(0,-.145,.145),.070,.071,.024,accent,torso,.38);
    rings(hip,torso,[[0,.171,.129],[.052,.172,.131]],8,trim);
  }
  if(form.id==='tidal'){
    rings(head,torso,[[-.123,.097,.10],[-.062,.151,.142],[.065,.168,.145],[.155,.126,.122],[.206,.075,.071]],10,trim);
    gem(hat(0,.009,.121),.122,.090,.066,'#18313f');
    for(const x of [-.052,.052])gem(hat(x,.028,.179),.029,.029,.018,accent,torso,.75);
    rings(at(0,-.15,.116),torso,[[-.12,.108,.019],[.098,.11,.034],[.128,.05,.022]],8,armor);
    for(const y of [-.07,-.12,-.17,-.22])tube(at(-.073,y,.152),at(.073,y,.152),.012,.012,accent);
  }
  if(form.id==='revenant'){
    rings(head,torso,[[-.141,.119,.102],[-.072,.177,.124],[.093,.154,.13],[.177,.115,.109],[.259,.032,.051,-.042]],8,armor);
    plate([hat(-.11,.099,.122),hat(.11,.099,.122),hat(.102,-.065,.128),hat(0,-.128,.155),hat(-.102,-.065,.128)],'#201a32');
    for(const side of [-1,1])plate([hat(side*.016,.033,.15),hat(side*.087,.059,.147),hat(side*.07,.016,.152)],accent,.65);
    gem(at(0,-.144,.139),.059,.099,.032,accent,torso,.66);
    for(const side of [-1,1])leaf(at(side*.098,-.104,.126),at(side*.065,-.347,.101),.036,trim);
  }
  addHeadAndBackGear();
  for(const prop of opts.props||[]){
    const radius=prop.radius/unit;
    if(Math.hypot(...sub(prop.b,prop.a))<.0001)gem(prop.a,radius,radius,radius,prop.color);
    else tube(prop.a,prop.b,radius,radius,prop.color,12);
  }
  return new Float32Array(verts);
}
const vertex=`precision highp float;
attribute vec3 pos,normal,color,surface;
uniform vec3 target,right,up,front,halfVector;
uniform vec2 scale,focus;
varying lowp vec3 ink;
void main(){
  vec3 d=pos-target;
  gl_Position=vec4(dot(d,right)*scale.x,dot(d,up)*scale.y,-dot(d,front)*0.05,1.);
  float gear=step(.5,surface.z);
  // Open lens, leaf and armor panels receive light on both visible sides.
  vec3 n=gear>.5 && dot(normal,front)<0. ? -normal : normal;
  float lit=max(0.,dot(n,normalize(vec3(-.48,.76,.64))));
  float facing=clamp(abs(dot(n,front)),0.,1.);
  float rim=pow(1.-facing,3.);
  float spec=surface.y*(1.-.65*surface.x)*pow(max(0.,dot(n,halfVector)),18.);
  float pulse=gear*(1.-step(.5,abs(focus.x-surface.z)))*focus.y;
  float power=mix(.59+.46*lit+gear*.13*facing+(1.-gear)*surface.x*.38,1.16,gear*surface.x);
  ink=color*power+vec3(.14,.19,.23)*rim+vec3(.8,.88,1.)*(spec*.48+rim*surface.y*.14);
  ink+=pulse*(.17*color+vec3(.23,.2,.17)*(.42+rim));
}`;
const fragment=`precision mediump float;
varying lowp vec3 ink;
void main(){gl_FragColor=vec4(ink,1.);}`;
const contexts=new WeakMap();
function prepare(canvas,software){
  if(contexts.has(canvas))return contexts.get(canvas);
  const gl=software?null:canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false});
  if(!gl){
    const ctx=canvas.getContext('2d');
    if(!ctx)return null;
    const state={ctx,cache:null,data:null};contexts.set(canvas,state);return state;
  }
  const program=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  for(const [name,off] of [['pos',0],['normal',12],['color',24],['surface',36]]){
    const loc=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,VERTEX_FLOATS*4,off);
  }
  gl.enable(gl.DEPTH_TEST);
  const uniforms={};for(const name of ['target','right','up','front','scale','halfVector','focus'])uniforms[name]=gl.getUniformLocation(program,name);
  const state={gl,buffer,uniforms,cache:null,count:0};contexts.set(canvas,state);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contexts.delete(canvas)});
  return state;
}

function frameGear(vertices){
  if(!vertices.length)return {};
  const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<vertices.length;i+=VERTEX_FLOATS){
    for(let axis=0;axis<3;axis++){
      low[axis]=Math.min(low[axis],vertices[i+axis]);
      high[axis]=Math.max(high[axis],vertices[i+axis]);
    }
  }
  const target=mix(low,high,.5);
  let horizontalRadius=0;
  for(let i=0;i<vertices.length;i+=VERTEX_FLOATS){
    horizontalRadius=Math.max(horizontalRadius,Math.hypot(vertices[i]-target[0],vertices[i+2]-target[2]));
  }
  return {target,horizontalRadius,verticalRadius:(high[1]-low[1])/2};
}

function arrangeGearPreview(vertices,slot){
  const inset={wrists:.245,shoulders:.115}[slot];
  if(!inset)return;
  // Move the two detached pieces closer while preserving each piece's shape and material.
  for(let i=0;i<vertices.length;i+=TRIANGLE_FLOATS){
    const shift=Math.sign(vertices[i]+vertices[i+VERTEX_FLOATS]+vertices[i+2*VERTEX_FLOATS])*inset;
    for(let j=i;j<i+TRIANGLE_FLOATS;j+=VERTEX_FLOATS)vertices[j]-=shift;
  }
}

// Gear inlays and the faces underneath often overlap on screen. A depth buffer
// keeps the same surfaces visible in gallery thumbnails and on WebGL canvases.
const thumbnailBuffer = {}
function drawSoftware(state,w,h,center,scale,right,up,front,halfVector,focusSlot,highlight,workspace) {
  const {data,ctx} = state
  if (workspace.image?.width !== w || workspace.image.height !== h) {
    workspace.image = ctx.createImageData(w,h)
    workspace.depth = new Float32Array(w*h)
  }
  const pixels = workspace.image.data, depth = workspace.depth
  pixels.fill(0)
  depth.fill(-Infinity)
  const project = (i,axis) => (data[i]-center[0])*axis[0]+(data[i+1]-center[1])*axis[1]+(data[i+2]-center[2])*axis[2]
  for (let i=0;i<data.length;i+=TRIANGLE_FLOATS) {
    const j=i+VERTEX_FLOATS,k=j+VERTEX_FLOATS
    const ax=w/2+scale*project(i,right),ay=h/2-scale*project(i,up)
    const bx=w/2+scale*project(j,right),by=h/2-scale*project(j,up)
    const cx=w/2+scale*project(k,right),cy=h/2-scale*project(k,up)
    const abx=bx-ax,aby=by-ay,acx=cx-ax,acy=cy-ay,area=abx*acy-aby*acx
    if(Math.abs(area)<1e-7) continue
    const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)), top=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5))
    const lastX=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5)), lastY=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5))
    if(left>lastX || top>lastY) continue
    const slot=data[i+11],polish=data[i+10],emission=data[i+9],gear=slot?1:0
    const nx=data[i+3],ny=data[i+4],nz=data[i+5],dotFront=nx*front[0]+ny*front[1]+nz*front[2]
    const side=gear && dotFront<0?-1:1, facing=Math.min(1,Math.abs(dotFront)),rim=(1-facing)**3
    const lit=Math.max(0,side*(-.434*nx+.688*ny+.579*nz))
    const spec=polish ? polish*(1-.65*emission)*Math.max(0,side*(nx*halfVector[0]+ny*halfVector[1]+nz*halfVector[2]))**18 : 0
    const base=.59+.46*lit+gear*.13*facing+(1-gear)*emission*.38
    const power=base+(1.16-base)*gear*emission
    const shine=spec*.48+rim*polish*.14, pulse=slot && slot===focusSlot ? highlight : 0
    const channel=(c,r,h,p)=>Math.min(255,Math.round((data[i+c]*power+r*rim+h*shine+pulse*(.17*data[i+c]+p*(.42+rim)))*255))
    const red=channel(6,.14,.8,.23),green=channel(7,.19,.88,.2),blue=channel(8,.23,1,.17)
    const za=project(i,front),zb=project(j,front)-za,zc=project(k,front)-za
    const du=acy/area,dv=-aby/area
    for(let y=top;y<=lastY;y++) {
      let u=((left+.5-ax)*acy-(y+.5-ay)*acx)/area
      let v=(abx*(y+.5-ay)-aby*(left+.5-ax))/area
      let pixel=y*w+left
      for(let x=left;x<=lastX;x++,pixel++,u+=du,v+=dv) {
        if(u<0 || v<0 || u+v>1) continue
        const z=za+u*zb+v*zc
        if(z<=depth[pixel]) continue
        depth[pixel]=z
        const offset=pixel*4
        pixels[offset]=red; pixels[offset+1]=green; pixels[offset+2]=blue; pixels[offset+3]=255
      }
    }
  }
  ctx.putImageData(workspace.image,0,0)
}

function render(canvas,opts={}){
  const state=prepare(canvas,opts.software);if(!state)return false;
  const {gl,buffer,uniforms}=state;
  const key=[opts.form,opts.outfit,opts.accent,opts.wraps,opts.accessory,opts.size,opts.gearOnly,...Object.values(opts.gear||{})].join('/');
  if(opts.pose||opts.props||state.cache!==key){
    const data=makeModel(opts);
    arrangeGearPreview(data,opts.gearOnly);
    state.gearCamera=opts.gearOnly?frameGear(data):null;
    if(gl){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,opts.pose?gl.DYNAMIC_DRAW:gl.STATIC_DRAW)}
    else { state.data=data; state.softwareView=null; }
    state.count=data.length/VERTEX_FLOATS;state.cache=opts.pose||opts.props?null:key;
  }
  const dpr=state.ctx && opts.gearOnly ? 2 : Math.min(window.devicePixelRatio||1,2);
  const w=Math.max(1,Math.round((canvas.clientWidth||300)*dpr)),h=Math.max(1,Math.round((canvas.clientHeight||300)*dpr));
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;state.softwareView=null}
  const cam=opts.camera||state.gearCamera||{},yaw=cam.yaw??opts.angle??.33,pitch=cam.pitch??.10;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  const fit = cam.horizontalRadius && Math.max(cam.horizontalRadius*h/w,
    cam.verticalRadius*Math.abs(cp)+cam.horizontalRadius*Math.abs(sp)) * 1.23
  const half=cam.halfHeight||fit||1.14;
  const front=[sy*cp,sp,cy*cp]
  // A camera-relative softbox provides the same metal highlight from the rear or front.
  const halfVector=norm(add(front,add(mul([cy,0,-sy],-.39),mul([-sy*sp,cp,-cy*sp],.42))))
  const focusSlot = slotIndex[opts.highlightSlot] || 0, highlight = Math.min(Math.max(opts.highlight || 0,0),1)
  if (state.ctx) {
    const center=cam.target||[0,.99,0];
    const view=[w,h,...center,half,yaw,pitch,focusSlot,highlight].join('/');
    if(state.softwareView!==view){
      const workspace = opts.thumbnail ? thumbnailBuffer : state;
      drawSoftware(state,w,h,center,h/(2*half),[cy,0,-sy],[-sy*sp,cp,-cy*sp],front,halfVector,focusSlot,highlight,workspace);
      state.softwareView=view;
    }
    return true
  }
  gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniform3fv(uniforms.target,cam.target||[0,.99,0]);
  gl.uniform3fv(uniforms.right,[cy,0,-sy]);gl.uniform3fv(uniforms.up,[-sy*sp,cp,-cy*sp]);gl.uniform3fv(uniforms.front,front);
  gl.uniform3fv(uniforms.halfVector,halfVector);gl.uniform2fv(uniforms.focus,[focusSlot,highlight]);
  gl.uniform2fv(uniforms.scale,[h/(w*half),1/half]);gl.drawArrays(gl.TRIANGLES,0,state.count);return true;
}
function bindTurntable(canvas,getOptions=()=>({})){
  let angle=.34,pointer=null,oldX=0,last=0,lastPaint=0,freezeUntil=0,id;
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  const paint=()=>render(canvas,{...getOptions(),angle});
  function frame(now){
    if(!canvas.isConnected)return;
    if(last && pointer===null&&!media.matches&&now>freezeUntil)angle+=Math.min(64,now-last)*.00019;
    last=now;
    if(now-lastPaint>=32&&canvas.getBoundingClientRect().bottom>0&&canvas.getBoundingClientRect().top<innerHeight&&canvas.clientWidth){paint();lastPaint=now;}
    id=requestAnimationFrame(frame);
  }
  const down=e=>{if(pointer!==null)return;pointer=e.pointerId;oldX=e.clientX;canvas.setPointerCapture(pointer)};
  const move=e=>{if(e.pointerId!==pointer)return;angle-=(e.clientX-oldX)*.013;oldX=e.clientX;paint()};
  const up=e=>{if(e.pointerId!==pointer)return;pointer=null;freezeUntil=performance.now()+2000};
  const rotate=delta=>{angle+=delta;freezeUntil=performance.now()+2000;paint()};
  const key=e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;e.preventDefault();rotate((e.key==='ArrowRight'?1:-1)*.17)};
  canvas.tabIndex=0;canvas.style.touchAction='pan-y';
  const handlers={pointerdown:down,pointermove:move,pointerup:up,pointercancel:up,lostpointercapture:up,keydown:key};
  for(const [name,fn] of Object.entries(handlers))canvas.addEventListener(name,fn);
  id=requestAnimationFrame(frame);
  return {redraw:paint,rotate,view(nextAngle){angle=nextAngle;freezeUntil=Infinity;paint()},destroy(){cancelAnimationFrame(id);for(const [name,fn] of Object.entries(handlers))canvas.removeEventListener(name,fn)}};
}
export { forms, sockets, makeModel, render, bindTurntable, TRIANGLE_FLOATS }
