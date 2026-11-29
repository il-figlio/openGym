// Compact floor poses share the library's joint, outline and accessory renderer.

 const families={
  'push-up':'push','military push-up':'military','bench dips':'dip','dips on bench':'dip',
  'russian twist':'twist','plate twist-twist':'plate','in and outs':'boat','tuck & roll':'roll',
  'crunch':'crunch','weighted crunch':'weighted','ez bar crunch':'bar','figure 4 crunch':'figure',
  'plank twist-twist':'hipTwist','plank rotation':'rotation','tempo plank':'plank','side plank':'side',
  'wide plank in & out':'jack','speed mountain climber':'climb',
  'cobra to airplane':'cobra','airplane cobra':'cobra','superman stretch':'superman'
 };
 const identify=name=>families[name.trim().toLowerCase()];
 export const hasFloorMotion=name=>Boolean(identify(name));
 export const floorMotionHasSide=name=>['figure','side'].includes(identify(name));
 export const drawFloorMotion=(name,api)=>{
  const kind=identify(name);
  if(!kind)return false;
  const {limb,ball,bench,forearm,t,phase,jersey,far,near,blue,steel}=api;
  const wave=Math.sin(phase*2*Math.PI),left=/^left$/i.test(api.side||'');
  let hip,shoulder,head;
  const arms=[],legs=[];
  const at=(p,z)=>[p[0],p[1],z];
  function arm(side,el,hand,origin){arms.push([origin||at(shoulder,side*8),el,hand,side])}
  function leg(side,knee,foot,origin){legs.push([origin||at(hip,side*6),knee,foot,side])}
  const sides=[-1,1];
  if(kind==='dip'){
   bench([-36,25],[-12,25]);limb([-25,2,0],[-25,25,0],5,steel);
   hip=[-4,26-14*t,0];shoulder=[-8,55-14*t,0];head=[-10,66-14*t,0];
   for(const s of sides){arm(s,[-15-11*t,40-9*t,s*8],[-16,28,s*8]);leg(s,[23,24,s*6],[39,3,s*6])}
  }else if(['crunch','weighted','bar','figure','roll'].includes(kind)){
   const tilt=(5+29*t)*Math.PI/180;
   hip=[8,6+(kind==='roll'?10*t:0),0];shoulder=[8-30*Math.cos(tilt),7+30*Math.sin(tilt),0];
   head=[shoulder[0]-11*Math.cos(tilt),shoulder[1]+8*Math.sin(tilt),0];
   for(const s of sides){
    const z=s*7;
    if(kind==='roll')leg(s,[9-18*t,hip[1]+22,z],[31-18*t,hip[1]+29,z]);
    else if(kind==='figure'&&s===(left?-1:1))leg(s,[21,22,19*s],[25,24,-5*s]);
    else leg(s,[25,24,z],[39,3,z]);
    if(kind==='weighted'||kind==='bar')arm(s,[shoulder[0]+3,shoulder[1]+14,z],[shoulder[0]+2,shoulder[1]+29,kind==='bar'?z:2*s]);
    else if(kind==='roll')arm(s,[-6,5,z],[9,4,z]);
    else arm(s,[shoulder[0]+2,shoulder[1]+6,s*19],[head[0]+3,head[1]+1,z]);
   }
   if(kind==='weighted')ball([shoulder[0]+2,shoulder[1]+29,0],10,blue);
   if(kind==='bar'){const end=z=>[shoulder[0]+2,shoulder[1]+29,z];limb(end(-20),end(20),3,steel);for(const z of [-18,18])ball(end(z),9,blue)}
  }else if(['twist','boat','plate'].includes(kind)){
   const tuck=kind==='boat'?t:0;
   hip=[0,6,0];shoulder=[-20+8*tuck,29+5*tuck,0];head=[shoulder[0]-5,shoulder[1]+11,0];
   const turn=kind==='boat'?0:wave;
   for(const s of sides){leg(s,[21-9*tuck,20+9*tuck,s*6],[43-20*tuck,10+12*tuck,s*6]);
    arm(s,[-8+3*s*turn,24,s*10+10*turn],[2,23,22*turn+s*2])}
   if(kind==='plate')ball([2,23,22*turn],10,blue);
  }else if(kind==='cobra'||kind==='superman'){
   hip=[6,7,0];shoulder=[-23,10+9*t,0];head=[-35,12+10*t,0];
   for(const s of sides){const angle=kind==='cobra'?(1-t)*Math.PI/2:0;
    arm(s,[-23-15*Math.cos(angle),11+8*t,s*(8+15*Math.sin(angle))],[-23-29*Math.cos(angle),11+8*t,s*(8+29*Math.sin(angle))]);
    leg(s,[29,5+5*t,s*6],[50,4+11*t,s*6])}
  }else{
   const pressing=kind==='push'||kind==='military',low=['side','hipTwist','plank'].includes(kind);
   const down=pressing?18*t:0;
   shoulder=[-30,(low?22:37)-down,0];hip=[1,(low?16:24)-down*.54,0];head=[-43,shoulder[1]+2,0];
   const roll=kind==='side'?(left?1:-1)*Math.PI/2:kind==='rotation'?wave*Math.PI/2:0;
   for(const s of sides){
    const z=s*(kind==='military'?6:10),origin=[-30,shoulder[1]+s*8*Math.sin(roll),z*Math.cos(roll)];
    if(roll*s>.1)arm(s,[-30,origin[1]+13*Math.sin(Math.abs(roll)),z+10],[-30,origin[1]+28*Math.sin(Math.abs(roll)),z+16*Math.cos(roll)],origin);
    else if(low)arm(s,[-30,4,z],[-45,3,z],origin);
    else arm(s,[-29+(pressing?15*t:1),19-down*.35,z+(kind==='military'?0:3)*t],[-31,3,z],origin);
    const stride=kind==='climb'?(1+s*wave)/2:0,spread=kind==='jack'?t*15:0;
    const hz=kind==='hipTwist'?wave*.95:roll;
    const stack=kind==='side';
    const foot=stack?[48,4+6*(roll*s>0),0]:[48-38*stride,4+10*stride,s*(6+spread)];
    const knee=stack?[24,10+6*(roll*s>0),0]:[24-37*stride,12+9*stride,s*(6+spread*.5)];
    leg(s,knee,foot,
     [1,hip[1]+s*6*Math.sin(hz),s*6*Math.cos(hz)]);
   }
  }
  api.torso?.(hip,shoulder,head);
  if(api.pose)api.pose.supine=['dip','crunch','weighted','bar','figure','roll','twist','boat','plate'].includes(kind);
  for(const [a,b,c] of legs)api.leg?.(a,b,c,[c[0]+(api.pose?.supine?6:-6),c[1],c[2]]);
  for(const [a,b,c] of arms)api.arm?.(a,b,c);
  limb(hip,shoulder,16,jersey);ball(head,15,'#dadedd');
  for(const [a,b,c,s] of legs){const col=s<0?far:near;limb(a,b,10,col);limb(b,c,8,col);ball(c,7,col)}
  for(const [a,b,c,s] of arms){const col=s<0?far:near;limb(a,b,7,col);forearm(b,c,col)}
  return true;
 };
