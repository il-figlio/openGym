// Coordinates use x for fore/aft, y for height and z for left/right.

const normalize = name => String(name).toLowerCase().replace(/[^a-z0-9]/g,'');
const catalog = new Map();
function register(kind, names) {
  for (const name of names.split('|')) catalog.set(normalize(name),kind);
}
register('squat','Dumbbell Squat|Parallel Dumbbell Squat');
register('sumo','Sumo Dumbbell Squat');
register('halfSumo','Full to 1/2 Dumbbell Sumo Squat');
register('split','Split Squat w/EZ Bar');
register('bulgarian','Bulgarian Dumbbell Squat');
register('lunge','Alternating Dumbbell Lunge');
register('reverseLunge','Dumbbell Reverse Alternating Lunge');
register('frontBack','Front to Back Dumbbell Lunge');
register('stepLunge','Step-Up to Reverse Lunge');
register('sideSquat','Alternating Dumbbell Side Squat');
register('deadlift','Dumbbell Deadlift');
register('clean','EZ Bar Clean');
register('stiff','Stiff Leg Dumbbell Leg Deadlift');
register('barStiff','Straight Barbell Leg Deadlift');
register('singleCalf','Single Leg Dumbbell Calf Raise');
register('calf','Standing Dumbbell Calf Raise');
register('shoulderCalf','Calf Riase-Dumbbell at Shoulder|Calf Raise-Dumbbell at Shoulder');
register('seatedCalf','Seated Calf Raise');
register('barRow','EZ Bar Row|Barbell Bent-Over Row');
register('reverseRow','Reverse Barbell Bent-Over Row|Reverse Grip EZ Bar Row');
register('singleRow','One-Arm Dumbbell Row');
register('reverseFly','Dumbbell Rear Delt Raise|Post Dumbbell Delt Raise|Reverse Dumbbell Fly');
register('seatedFly','Reverse Seated Dumbbell Fly');
register('curl','Standing Dumbbell Curl');
register('seatedCurl','Seated Bicep Dumbbell Curl');
register('hammer112','1,1,2 Hammer Curl');
register('hammerDown','Dumbbell Bicep Curl-Up-Hammer Down');
register('barCurl','Neutral EZ Bar Curl|Wide EZ Bar Curl');
register('preacher','Preacher Dumbbell One-Arm Curl');
register('concentration','Dumbbell One-Arm Hammer Con. Curl');
register('angleCurl','All-Angle Dumbbell Bicep Curl');
register('kickback','Single Arm Dumbbell Kickback|Dumbbell Kickback|Dumbbell Tricep Kickback|Dumbbell Tricep Extension-Kickback');
register('seatedExtension','Seated Dumbbell Tricep Extension');
register('press','Dumbbell Shoulder Press');
register('arnold','Dumbbell Arnold Press');
register('press112','1,1,2 Dumbbell Military Press');
register('lateral','Dumbbell Lateral Raise');
register('front112','1,1,2 Dumbbell Front Raise');
register('frontAlt','Alternating Dumbbell Front Raise');
register('upright','EZ Bar Upright Row');
register('underhand','EZ Bar Underhand Press');
register('scapTrap','Dumbbell Scap Trap');
register('landmine','Lat Oblique Twist');
register('shrug','Standing Dumbbell Shrug');
register('sixWay','Sagi Dumbbell Six-Way');
register('pullup','Pull-Up/Down|Close-Grip Chin-Up/Pull-Down');
register('hangingCircle','Hanging Circle');
register('hangingCurl','Hanging Curl');
const plus=(a,b)=>a.map((v,i)=>v+b[i]);
const minus=(a,b)=>a.map((v,i)=>v-b[i]);
const times=(a,s)=>a.map(v=>v*s);
const unit=a=>times(a,1/(Math.hypot(...a)||1));
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const wave=t=>(1-Math.cos(t*2*Math.PI))/2;
// Place a knee or elbow in its bend plane for a fixed contact point.
function bend(start,end,length,pole){
  const delta=minus(end,start),axis=unit(delta);
  const normal=unit(minus(pole,times(axis,dot(pole,axis))));
  return plus(mix(start,end,.5),times(normal,Math.sqrt(Math.max(0,length**2-dot(delta,delta)/4))));
}
const sides=[-1,1];
const selectableSide=new Set(['singleRow','kickback','preacher','concentration','singleCalf','split','bulgarian','stepLunge','frontBack']);
export const hasProgramMotion=name=>catalog.has(normalize(name));
export const programMotionHasSide=name=>selectableSide.has(catalog.get(normalize(name)));
export const drawProgramMotion=function(name,api){
  const kind=catalog.get(normalize(name));
  if(!kind)return false;
  const {limb,ball,bench,forearm,t,jersey,far,near,blue,steel,pad,rad}=api;
  const phase=api.phase??Math.acos(1-2*t)/(2*Math.PI);
  const is=(...kinds)=>kinds.includes(kind);
  const requestedSide=/^(lt|left|l)\b/i.test(api.side||'')?-1:/^(rt|right|r)\b/i.test(api.side||'')?1:0;
  const workingSide=requestedSide||1;
  const seated=is('underhand','press','seatedCurl','seatedFly','seatedExtension','seatedCalf','concentration','preacher');
  const single=is('singleRow','kickback','preacher','concentration');
  const hinge=is('deadlift','stiff','barStiff','barRow','reverseRow','singleRow','kickback','reverseFly','seatedFly');
  const squat=is('squat','sumo','halfSumo','sideSquat');
  const reverse=is('reverseLunge','stepLunge');
  const lunging=is('lunge','reverseLunge','frontBack','split','bulgarian','stepLunge');
  const calf=is('calf','singleCalf','shoulderCalf','seatedCalf');
  const hanging=is('pullup','hangingCircle','hangingCurl');
  const bar=is('clean','barStiff','barRow','reverseRow','barCurl','upright','underhand','split');
  const leftActive=phase<.5?-1:1;
  const stride=wave(phase*2),sideStep=leftActive*stride;
  const feet=[[-1,4,-8],[-1,4,8]];
  let hip=[0,51,0],lean=3,legT=t;
  if(seated){
    hip=[6,28,0];feet.forEach(f=>f[0]=-19);
    bench([-5,22],[22,22]);
    for(const x of [-3,19])limb([x,2,0],[x,21,0],4,steel);
  }
  if(hinge){
    const dynamic=is('deadlift','stiff','barStiff');
    lean=dynamic?4+(is('deadlift')?55:70)*t:62;
    hip[0]+=dynamic?12*t:9;
    if(!seated)hip[1]-=dynamic?(is('deadlift')?16:7)*t:9;
  }
  if(squat){
    if(is('halfSumo'))legT=phase<.5?wave(phase*2):.52*wave(phase*2);
    if(is('sideSquat'))legT=stride;
    const width=is('sumo','halfSumo')?18:is('sideSquat')?24:9;
    feet.forEach((f,i)=>f[2]=sides[i]*width);
    hip=[10*legT,49-18*legT,is('sideSquat')?sideStep*15:0];
    lean=4+26*legT;
  }
  if(lunging){
    const stationary=is('split','bulgarian'),step=is('stepLunge');
    const working=stationary||step?(requestedSide||-1):(is('frontBack')&&requestedSide||leftActive);
    let depth=stationary?t:stride;
    let direction=reverse?1:-1;
    if(is('frontBack'))direction=leftActive;
    feet.forEach((f,i)=>{
      if(stationary){f[0]=sides[i]===working?-18:18;if(is('bulgarian')&&sides[i]!==working)f[1]=21}
      else if(step){
        // Lead foot stays planted on the step. Trail foot taps up, then travels back.
        if(sides[i]===working){f[0]=-17;f[1]=21}
        else{f[0]=23-34*(1-t);f[1]=4+17*(1-t)+5*Math.sin(Math.PI*t)}
      }else if(sides[i]===working){
        f[0]=direction*34*Math.min(1,depth*1.6);f[1]+=5*Math.sin(Math.PI*Math.min(1,depth*1.6));
      }
    });
    hip=step?[-14+18*t,67-36*t,0]:[stationary?0:direction*15*depth,49-21*depth,0];
    lean=8+10*depth;
    if(is('bulgarian'))bench([10,17],[26,17]);
    if(step){bench([-27,17],[-6,17]);for(const x of [-25,-8])limb([x,1,0],[x,16,0],5,steel)}
  }
  // Successive contacts of the bar during a pull, catch, stand and return.
  let cleanBar,cleanElbow;
  if(is('clean')){
    const stops=[
      [0,12,32,54,-10,12,0],[.24,6,45,25,-7,37,0],[.38,0,54,0,-7,57,0],
      [.48,2,45,7,-8,75,1],[.63,0,51,3,-8,82,1],[.72,0,51,3,-8,82,1],
      [.82,2,49,12,-8,49,0],[1,12,32,54,-10,12,0]
    ];
    const i=stops.findIndex((v,j)=>j>0&&phase<=v[0]);
    const a=stops[Math.max(0,i-1)],b=stops[i<0?stops.length-1:i];
    const f=Math.min(1,Math.max(0,(phase-a[0])/(b[0]-a[0]))),v=mix(a,b,f*f*(3-2*f));
    hip=[v[1],v[2],0];lean=v[3];cleanBar=[v[4],v[5],0];cleanElbow=v[6];
  }
  if(calf){
    hip[1]+=seated?0:5*t;
    feet.forEach(f=>f[1]+=5*t);
    if(is('singleCalf')){const spare=feet[workingSide===1?0:1];spare[0]+=14;spare[1]+=13}
  }
  if(hanging){
    const lift=is('pullup')?23*t:0;
    hip=[0,47+lift,0];lean=-4;
    limb([0,111,-25],[0,111,25],3,steel);
    for(const z of [-25,25])limb([0,111,z],[9,111,z],4,steel);
    for(const i of [0,1]){
      const lateral=is('hangingCircle')?12*Math.sin(phase*2*Math.PI):0;
      const liftKnee=is('pullup')?0:is('hangingCurl')?21+14*t:29;
      feet[i]=[8-liftKnee,5+lift+liftKnee*.85,sides[i]*(is('pullup')?6:2)+lateral];
    }

  }
  if(is('singleRow')){
    bench([-26,24],[20,24]);for(const x of [-24,18])limb([x,1,0],[x,22,0],4,steel);
    hip=[9,46,0];feet[workingSide===1?0:1]=[26,26,-5*workingSide];feet[workingSide===1?1:0]=[10,4,16*workingSide];lean=72;
  }
  if(is('preacher','concentration'))lean=17;
  if(is('scapTrap')){
    hip=[9,34,0];lean=55;
    bench([-23,47],[11,26]);limb([0,1,0],[0,32,0],5,steel);
    feet.forEach(f=>f[0]=21);
  }
  const twist=Math.sin(2*Math.PI*phase);
  if(is('landmine')){
    feet.forEach((f,i)=>{f[2]=sides[i]*19;f[0]=sides[i]*twist*5});
    hip=[3,47-10*Math.abs(twist),8*twist];lean=8;
  }
  const shoulder=plus(hip,[-32*Math.sin(lean*rad),32*Math.cos(lean*rad),0]);
  if(is('shrug'))shoulder[1]+=3*t;
  const head=plus(shoulder,[-9*Math.sin(lean*.7*rad),10*Math.cos(lean*.7*rad),0]);
  api.torso?.(hip,shoulder,head);
  limb(hip,shoulder,17,jersey);ball(head,15,'#d9dedf');
  const hands=[];
  function dumbbell(hand,rotation=0){
    const axis=[Math.cos(rotation),0,Math.sin(rotation)];
    const point=d=>plus(hand,times(axis,d));
    limb(point(-5),point(5),2.5,steel);
    for(const d of [-5,5])limb(point(d-1),point(d+1),8,blue);
  }
  for(let i=0;i<2;i++){
    const side=sides[i],color=i?near:far,z=side*9;
    const root=plus(hip,[0,0,side*6]),foot=feet[i];
    const knee=is('singleRow')&&side===-workingSide?[6,28,-5*workingSide]:bend(root,foot,24.5,[-1,0,0]);
    limb(root,knee,10,color);limb(knee,foot,8,color);
    const toe=plus(foot,[-8,calf?-1-5*t:-1,0]);
    api.leg?.(root,knee,foot,toe);limb(foot,toe,5,color);
    const sh=plus(shoulder,is('landmine')?[side*4*twist,0,z]:is('scapTrap')?[3*t,2*t,z]:[0,0,z]);
    let elbow=plus(sh,[1,-15,side]),hand=plus(elbow,[-2,-15,0]);
    let grip=0;
    const active=!single||side===workingSide;
    if(is('barRow','reverseRow','singleRow')){
      if(active){
        elbow=plus(sh,[2+17*t,-16+17*t,side*2]);
        hand=plus(elbow,[-3-7*t,-15+3*t,0]);
      }else{hand=[-24,28,z];elbow=bend(sh,hand,16,[1,0,0])}
    }
    if(is('kickback')&&active){
      elbow=plus(sh,[16,-3,side]);const a=(89*t)*rad;
      hand=plus(elbow,[16*Math.sin(a),-16*Math.cos(a),0]);
    }
    if(is('reverseFly','seatedFly','lateral','front112','frontAlt','sixWay')){
      let lift=t,forward=0,above=0;
      if(is('frontAlt')){lift=side===leftActive?stride:0;forward=1}
      if(is('front112')){const n=Math.min(2,Math.floor(phase*3));lift=n===2||side===sides[n]?wave(phase*3):0;forward=1}
      if(is('sixWay')){
        const step=phase*6;
        lift=Math.min(1,step,6-step);
        forward=Math.min(1,Math.max(0,step-1),Math.max(0,5-step));
        above=Math.max(0,1-Math.abs(step-3));
      }
      const angle=(5+78*lift+85*above)*rad;
      const az=forward*Math.PI/2;
      const dir=[-Math.sin(angle)*Math.sin(az),-Math.cos(angle),side*Math.sin(angle)*Math.cos(az)];
      elbow=plus(sh,times(dir,16));hand=plus(elbow,plus(times(dir,15),[-2,1,0]));
    }
    if(is('curl','seatedCurl','barCurl','hammerDown','hammer112','preacher','concentration','angleCurl')&&active){
      let curl=t;
      if(is('hammer112')){const n=Math.min(2,Math.floor(phase*3));curl=n===2||side===sides[n]?wave(phase*3):0}
      if(is('angleCurl'))curl=wave(phase*3);
      const a=(6+125*curl)*rad;
      if(is('preacher','concentration'))elbow=plus(sh,[-9,-13,side*3]);
      if(is('preacher'))limb(plus(elbow,[-1,-4,0]),plus(sh,[-1,-6,0]),9,pad);
      const spread=is('angleCurl')?Math.floor(phase*3)*.37:0;
      hand=plus(elbow,[-16*Math.sin(a)*Math.cos(spread),-16*Math.cos(a),side*16*Math.sin(a)*Math.sin(spread)]);
      if(is('hammerDown'))grip=phase<.5?Math.PI/2:0;
      else if(!is('hammer112','concentration'))grip=Math.PI/2;
    }
    if(is('press','arnold','press112','underhand')){
      let lift=t;
      if(is('press112')){const n=Math.min(2,Math.floor(phase*3));lift=n===2||side===sides[n]?wave(phase*3):0}
      hand=plus(sh,[-4,6+25*lift,side*(is('underhand')?1:7-6*lift)]);
      elbow=bend(sh,hand,16,is('arnold')?[-(1-lift),0,side*(.1+lift)]:is('underhand')?[-1,0,0]:[0,0,side]);
      grip=is('arnold')?Math.PI*lift/2:Math.PI/2;
    }
    if(is('upright')){
      hand=plus(sh,[-8,-29+27*t,0]);elbow=bend(sh,hand,16,[0,0,side]);
    }
    if(is('seatedExtension')){
      elbow=plus(sh,[3,15,-side*2]);
      const a=(5+99*t)*rad;
      hand=plus(elbow,[14*Math.sin(a),14*Math.cos(a),-side*6]);
    }
    if(is('split','shoulderCalf')){hand=plus(sh,[-4,0,side*2]);elbow=bend(sh,hand,16,[0,-1,side*.2])}
    if(is('sumo','halfSumo')){
      hand=plus(sh,[-3,-30,-side*7]);elbow=bend(sh,hand,16,[0,0,side]);
    }
    if(is('seatedCalf')){hand=plus(knee,[0,6,0]);elbow=bend(sh,hand,16,[1,0,0])}
    if(hanging){
      hand=[0,111,side*(name.toLowerCase().includes('close')?8:15)];
      elbow=bend(sh,hand,16,[0,-1,side*.75]);
    }
    if(is('clean')){
      hand=plus(cleanBar,[0,0,side*9]);
      elbow=bend(sh,hand,17,[-cleanElbow,0,side*(1-cleanElbow+.1)]);
    }
    if(is('landmine')){
      const anchor=[-35,1,0],target=plus(anchor,times(unit([17,58,39*twist]),66));
      hand=plus(target,[0,i*3,0]);elbow=bend(sh,hand,16,[1,-1,side]);
      if(i===0){
        limb(anchor,target,3,steel);limb(mix(anchor,target,.88),mix(anchor,target,.92),12,blue);
      }
    }
    api.arm?.(sh,elbow,hand);limb(sh,elbow,7,color);forearm(elbow,hand,color);hands.push(hand);
    if(active&&!bar&&!hanging&&!is('landmine')&&(!is('sumo','halfSumo','seatedExtension')||i===1))dumbbell(hand,grip);
  }
  if(bar){
    const center=mix(hands[0],hands[1],.5),end=z=>plus(center,[0,0,z]);
    if(is('split'))center[0]+=4;
    limb(end(-29),end(29),3,steel);
    for(const side of sides)limb(end(side*25),end(side*28),12,blue);
  }
  return true;
};
