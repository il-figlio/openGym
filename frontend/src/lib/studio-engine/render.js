// Shared pose math adapted from Training Studio's procedural renderer.
import { render } from './avatar3d.js'
import { drawFloorMotion, hasFloorMotion } from './floor.js'
import { drawProgramMotion } from './motions.js'

const rad=Math.PI/180,steel='#505f67',pad='#38434b',blue='#258eff';
const palettes={
 Classic:['#c6cacc','#a8b0b3','#e0e3e1'],
 Alpine:['#318474','#62998c','#bce4cc'],
 Clay:['#ae5945','#be8473','#ffd4ae'],
 Midnight:['#62559d','#8279ae','#d3cdf8'],
 Summit:['#b78029','#907448','#f1d697']
}

export function paintMovement({ rig, diagram, width, height, exercise, identity, phase, viewAngle, activeSide, renderModel }) {
 if (!width || !height || !exercise) return false
 const dpr = Math.min(globalThis.devicePixelRatio || 1, 2)
 const canvas = diagram
 const ctx = renderModel ? null : canvas.getContext('2d')
 if (!renderModel && !ctx) return false
 const pose={arms:[],legs:[]},props=[];
 if(!renderModel){
  if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr)}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
 }
 const scale=Math.min(width/210,height/155),yaw=viewAngle*rad,cy=Math.cos(yaw),sy=Math.sin(yaw),items=[];
 const world=([x,y,z])=>[z/50,y/50,-x/50];
 function torso(hip,shoulder,head){if(!renderModel)return;Object.assign(pose,{hip:world(hip),shoulder:world(shoulder),head:world(head)})}
 function leg(hip,knee,ankle,toe){if(!renderModel)return;pose.legs.push({hip:world(hip),knee:world(knee),ankle:world(ankle),toe:world(toe)})}
 function captureArm(shoulder,elbow,hand){if(!renderModel)return;pose.arms.push({shoulder:world(shoulder),elbow:world(elbow),hand:world(hand)})}
 const project=([x,y,z])=>[width*.5+scale*(x*cy-z*sy),height*.8+scale*(-y*.95+(z*cy+x*sy)*.31),z*cy+x*sy+y*.32];
 function limb(a,b,size,color){
  if(renderModel){
   if(color===steel||color===blue||color===pad)props.push({a:world(a),b:world(b),radius:size/100,color});
   return;
  }
  const p=project(a),q=project(b);items.push([(p[2]+q[2])/2,()=>{ctx.lineCap='round';for(const [w,c] of [[size+1.5,'#1a2227'],[size,color]]){ctx.strokeStyle=c;ctx.lineWidth=w*scale;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0]+.01,q[1]);ctx.stroke()}}])}
 function ball(p,size,c){limb(p,p,size,c)}
 function bench(a,b){for(const z of [-6,6])limb([a[0],a[1],z],[b[0],b[1],z],7,pad)}
 let [, ,kind,angle]=exercise;
 const combo=kind==='combo';
 if(combo)kind=phase<.5?'close':'fly';
 const t=(1-Math.cos(phase*2*Math.PI*(combo?2:1)))/2;
 const incline=angle*rad,cs=Math.cos(incline),sn=Math.sin(incline);
 const body=(u,h,z)=>[10+u*cs+h*sn,29-u*sn+h*cs,z];
 const [jersey,far,near]=palettes[identity.outfit];
 function forearm(el,hand,color){
  limb(el,hand,6,color);
  if(identity.gear.wrists==='Gold wrist wraps'){
   const wrist=hand.map((v,i)=>v+(el[i]-v)*.18);
   limb(wrist,hand,7,'#f3be53');
  }
 }
 if(kind==='program'){
  const api={torso,leg,arm:captureArm,pose,limb,ball,bench,forearm,t,phase,side:activeSide,jersey,far,near,blue,steel,pad,rad};
  if(!drawFloorMotion(exercise[0],api))drawProgramMotion(exercise[0],api);
 }else if(kind==='push'){
 bench([43,26],[68,26]);limb([53,1,0],[53,25,0],5,steel);
 const shoulder=[-38,39-19*t,0],hip=[5,33-10*t,0];
 torso(hip,shoulder,[-51,shoulder[1]+1,0]);limb(hip,shoulder,17,jersey);ball([-51,shoulder[1]+1,0],14,'#dbdedc');
 for(const side of [-1,1]){const z=side*9,c=side<0?far:near;limb([hip[0],hip[1],side*5],[52,29,side*5],9,c);const hand=[-39,2,z],sh=[-38,shoulder[1],z];const mid=(sh[1]+2)/2,el=[-38+Math.sqrt(Math.max(0,19*19-(mid-2)**2)),mid,z+side*t*3];captureArm(sh,el,hand);leg([hip[0],hip[1],side*5],[(hip[0]+52)/2,(hip[1]+29)/2,side*5],[52,29,side*5],[56,27,side*5]);limb(sh,el,7,c);forearm(el,hand,c);limb(hand,[-44,2,z],5,c)}
 }else{
 bench(body(-47,-7,0),body(2,-7,0));bench([12,22],[29,22]);
 for(const x of [-23,21]){limb([x,2,0],[x,22,0],4,steel);limb([x,2,-13],[x,2,13],4,steel)}
 pose.supine=true;torso(body(0,0,0),body(-31,0,0),body(-46,2,0));
 limb(body(0,0,0),body(-31,0,0),18,jersey);ball(body(-46,2,0),15,'#dadedd');
 for(const side of [-1,1]){
 const z=side*8,c=side<0?far:near;
 leg(body(0,0,z*.7),[36,24,z],[40,4,z],[49,3,z]);
 limb(body(0,0,z*.7),[36,24,z],10,c);limb([36,24,z],[40,4,z],8,c);limb([40,3,z],[49,3,z],6,c);
 const sh=body(-29,3,z),arm=17,fore=17;
 let el,hand;
 if(kind==='pullover'){
  const a=(5+89*t)*rad;el=[sh[0]-arm*Math.sin(a),sh[1]+arm*Math.cos(a),z*.6];
  hand=[el[0]-fore*Math.sin(a+.15),el[1]+fore*Math.cos(a+.15),side*2];
 }else if(kind==='extend'||kind==='skull'){el=[sh[0]-3,sh[1]+arm,z];const a=(6+100*t)*rad;hand=[el[0]-fore*Math.sin(a),el[1]+fore*Math.cos(a),z]}
 else if(kind==='fly'||kind==='partial'){const a=(7+(kind==='fly'?72:36)*t)*rad,b=a-16*rad;el=[sh[0]+2,sh[1]+arm*Math.cos(a),z+side*arm*Math.sin(a)];hand=[el[0]-2,el[1]+fore*Math.cos(b),el[2]+side*fore*Math.sin(b)]}
 else{const close=kind==='close',a=(9+84*t)*rad;el=[sh[0]+arm*Math.sin(a)*(close?.96:.56),sh[1]+arm*Math.cos(a),z+side*arm*Math.sin(a)*(close?.28:.83)];const dx=-(close?.54:.24)*Math.sin(a),dz=close?side*(2.5-Math.abs(el[2]))/fore:-side*.25;hand=[el[0]+fore*dx,el[1]+fore*Math.sqrt(1-dx*dx-dz*dz),el[2]+fore*dz]}
 captureArm(sh,el,hand);limb(sh,el,7,c);forearm(el,hand,c);
 if(kind==='skull'){
  if(side===1){limb([hand[0],hand[1],-20],[hand[0],hand[1],20],2.5,steel);
   for(const z of [-18,18])ball([hand[0],hand[1],z],9,blue)}
  continue;
 }
 if(kind==='pullover'&&side===-1)continue;
 const rotation=kind==='rotate'?t*Math.PI/2:0;
 const end=d=>[hand[0]+d*Math.cos(rotation),hand[1],hand[2]+d*Math.sin(rotation)];limb(end(-5),end(5),2.5,steel);for(const d of [-5,5])limb(end(d-1),end(d+1),8,blue);
 }}
 if(renderModel){
  if(pose.supine){pose.arms.reverse();pose.legs.reverse()}
  const standingMotion=kind==='program'&&!hasFloorMotion(exercise[0])
  return render(rig,{...identity,pose,props,
   camera:{target:[0,standingMotion ? 1.0 : .62,0],halfHeight:standingMotion ? 1.46 : 1.22,yaw:yaw+.4,pitch:.24}})
 }
 items.sort((a,b)=>a[0]-b[0]).forEach(item=>item[1]())
 return true
}
