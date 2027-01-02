// Draws the painted camp. src/scene.json lists its pictures from back to front, all on one artboard of 3840 x 2160, and this lays them over
// each other as the painting does and moves them with one camera, so that nothing can slide on the ground it stands on.
// The living figures stand between two canvases: everything behind them is on the first, everything in front of them on the second.
// All the fire shines on is painted several times, once for each step of the fire, and one goes over into the next as it grows
import scene from "../scene.json"
import { wholeFigureLight } from "./figure-light.js"
import { createLake } from "./lake.js"
import { dust, fireflies, shootingStar, windAt } from "./life.js"
import { clamp, mix } from "./light.js"
import { openPack } from "./pack.js"
import { campPictures, packs } from "./packs.js"
import { SWIRL } from "./swirl.js"

// The artboard: the line of the horizon and the middle of the fire, from which every distance counts
export const HORIZON = 1050
export const MIDDLE = 1912
// The black hole: its middle, the width of its disk, the radius of its ball, how flat the disk is seen and how far it leans
export const HOLE = { x: 1912, y: 640, wide: 1698.4, ball: 202.4, flat: 0.245, lean: (-11 * Math.PI) / 180 }
// Where the lake ends far away and where it reaches the shore, and where the rope of water stands on it, next to the fire
const SHORE = [1085, 1440]
const FOOT = [2190, 1160]
// Where the rope goes in, from the middle of the hole
const MOUTH = [-22, 168]
// Where the parts of it that don't turn lie
const [BENT, BALL] = [
    [1032, 336, 1752, 624],
    [1680, 408, 456, 456],
]

const PICTURE_VERTEX = `#version 300 es
uniform mat3 uPlace;  // From the artboard to the screen
uniform vec4 uBox;    // Where the picture lies on the artboard: left, top, width and height
uniform vec4 uRoom;   // How much further it goes on to the left, the top, the right and the bottom
out vec2 at;
out vec2 spot; // On the artboard
void main(){
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
  vec2 p=mix(uBox.xy-uRoom.xy,uBox.xy+uBox.zw+uRoom.zw,corner);
  spot=p;at=(p-uBox.xy)/uBox.zw;
  gl_Position=vec4((uPlace*vec3(p,1.)).xy,0,1);
}`

const PICTURE = `#version 300 es
precision highp float;
uniform sampler2D uPicture[4]; // The same thing in up to four states of the light
uniform vec4 uShares;  // How much there is of each
uniform float uStrength;
uniform int uKind;     // 1: light on a clear canvas, 2: shade on a clear canvas
uniform float uLight;  // How strongly the fed hole shines on it
uniform vec4 uWind;    // How far the wind bends what grows here, where it stands, how high it is and how wide its picture
uniform float uTime;
in vec2 at;
in vec2 spot;
out vec4 color;
void main(){
  vec2 at=at;
  if(uWind.x!=0.){
    // Its foot stands still, and each stem bends a little in its own time. At the sides of the picture nothing may be cut off
    float up=clamp((uWind.y-spot.y)/uWind.z,0.,1.2),own=1.+.45*sin(spot.x*.013+uTime*1.9)+.25*sin(spot.x*.031-uTime*2.7);
    at.x-=uWind.x*own*up*up*smoothstep(0.,.08,at.x)*smoothstep(1.,.92,at.x)/uWind.w;
  }
  vec4 c=texture(uPicture[0],at)*uShares.x;
  if(uShares.y>0.)c+=texture(uPicture[1],at)*uShares.y;
  if(uShares.z>0.)c+=texture(uPicture[2],at)*uShares.z;
  if(uShares.w>0.)c+=texture(uPicture[3],at)*uShares.w;
  if(uLight>0.){
    // Light makes everything brighter and changes no color: all three parts of it grow by the same share. Where one of them is at its
    // most, the others wait for it, and only the very brightest places turn a little paler
    vec2 hole=spot-vec2(${HOLE.x}.,${HOLE.y}.);
    c.rgb*=1.+uLight*(.42+.48*exp(-dot(hole,hole)/(1250.*1250.)));
    float most=max(c.r,max(c.g,c.b))/max(c.a,.0001);
    if(most>1.)c.rgb=mix(c.rgb/most,vec3(c.a),min(.3,(most-1.)*.3));
  }
  c*=uStrength;
  // The second canvas is clear, so light and shade can't count with what lies under it. This comes very close
  if(uKind==1)c.a=dot(c.rgb,vec3(.3,.5,.2));
  if(uKind==2)c=vec4(vec3(0.),c.a-dot(c.rgb,vec3(.3,.5,.2)));
  color=c;
}`

// The water. The painting of the lake holds the water in its upper half and how much of it is there in the lower one. Here it flows, all of it
// towards the foot of the rope, where the hole lifts it to a peak. What src/scripts/lake.js says about it comes in the same measure as there, and
// `uFoot` holds how many pixels of the artboard that is, after the place of the foot
const WATER = `
uniform vec3 uFoot;
uniform vec4 uPull;  // How high the water and its peak stand, how much goes up and how far that has come
uniform float uTime;
uniform float uAwake; // How much there is of all that moves by itself
const float FAR=${SHORE[0]}.,NEAR=${SHORE[1]}.;`
const LAKE = `#version 300 es
precision highp float;
uniform sampler2D uPicture;
uniform vec4 uBox;
uniform vec2 uSplash; // Since the rope fell back into it, and how hard
uniform float uLight;
in vec2 at;
in vec2 spot;
out vec4 color;
${WATER}
vec4 painted(vec2 p){
  // How fine a picture it takes comes from the plain place, or there would be a seam where a turn starts over
  vec2 q=(p-uBox.xy)/uBox.zw,rim=1./vec2(textureSize(uPicture,0)),x=dFdx(at)*vec2(1.,.5),y=dFdy(at)*vec2(1.,.5);
  float there=textureGrad(uPicture,vec2(q.x,clamp(q.y*.5+.5,.5+rim.y,1.-rim.y)),x,y).g;
  return vec4(textureGrad(uPicture,vec2(q.x,clamp(q.y*.5,rim.y,.5-rim.y)),x,y).rgb,smoothstep(.04,.96,there));
}
void main(){
  // Above the highest wave there is only sky
  if(spot.y<FAR-240.){color=vec4(0.);return;}
  float near=clamp((spot.y-FAR)/(NEAR-FAR),0.,1.),size=mix(.35,1.,near),drinks=clamp(uPull.z/5.,0.,1.);
  // Seen this flat, what lies behind something else is only a little higher on the screen
  vec2 d=spot-uFoot.xy,flat_=vec2(d.x,d.y*4.5)/uFoot.z;
  float r=length(flat_)+1e-4,t=uTime;
  vec2 to=-flat_/max(r,.22);
  // The peak is broad, and behind it the far edge of the lake rises as well. Its near side comes down gently: were it steeper than the
  // picture is high, the painting would fold back there and close to rings
  float hill=length(d*vec2(1.,d.y<0.?2.1:.95))/uFoot.z;
  // How high it stands here: waves, which the pull smooths out near the foot, the peak, and the swell that goes out when the hole lets go
  float waves=size*(6.*sin(spot.x*.0105+t*.85+near*9.)+4.*sin(spot.x*.019-t*1.15+near*17.)+2.2*sin(spot.x*.041+t*1.9-near*31.));
  waves*=1.-.75*drinks*exp(-r*r*2.);
  float o=(r-uSplash.x*.85)/.24,out_=uSplash.y*exp(-o*o-uSplash.x*1.1);
  float peak=uFoot.z*(uPull.x*exp(-r*r*1.1)+uPull.y*(.50*exp(-hill*hill*26.)+.34*exp(-hill*hill*5.))*smoothstep(1.,.55,near));
  float high=uAwake*(waves+peak+16.*size*out_);
  vec2 from=vec2(spot.x,spot.y+high);
  // It streams to the foot, the faster the nearer and the more goes up there. Two pictures of that take turns, so it never ends. Their pace
  // comes from how far the water has come: time by how strong the pull is would race with every change of it
  float pulled=(.05+.34*drinks)*exp(-r*1.15);
  vec2 way=vec2(to.x,to.y/4.5)*uFoot.z*pulled+vec2(mix(26.,-58.,near),0.);
  vec4 c=vec4(0.);
  for(int i=0;i<2;i++){
    float turn=fract(uPull.w*.12+float(i)*.5),share=1.-abs(2.*turn-1.);
    c+=painted(from-uAwake*way*(turn-.5))*mix(float(1-i),share,uAwake);
  }
  // On the near side of the peak the strokes of the painting run up to where the rope begins
  vec2 below=vec2(d.x,(d.y+uPull.x*uFoot.z)*2.4)/uFoot.z+vec2(0.,.10);
  float far=length(below),runs=uAwake*drinks*exp(-far*far*2.2)*smoothstep(.02,.30,below.y);
  if(runs>.01){
    float turned=atan(below.x,below.y),inward=log(far+.2)*560.+uPull.w*330.;
    vec4 a=painted(vec2(900.+abs(mod(inward,4400.)-2200.),1262.+turned*58.+26.*sin(inward*.004))),
      b=painted(vec2(1000.+abs(mod(inward*1.45+900.,4200.)-2100.),1300.+turned*84.-20.*sin(inward*.005)));
    c.rgb=mix(c.rgb,max(a.rgb,b.rgb*.92)*c.a,runs*.9);
  }
  // The side of a wave that looks up to the hole catches its light
  float slope=uAwake*(size*(.063*cos(spot.x*.0105+t*.85+near*9.)+.076*cos(spot.x*.019-t*1.15+near*17.)));
  c.rgb*=1.+clamp(slope*1.5,-.2,.22);
  c.rgb+=vec3(.62,.86,.95)*uAwake*out_*.12;
  // More light on it makes its light lines brighter and not all of it, so that none of the painting is lost
  float bright=dot(c.rgb,vec3(.3,.5,.2));
  c.rgb+=c.rgb*uLight*.16*smoothstep(.5,.8,bright);
  // The glow of the fire and the mist lie over all of it, so it begins with deeper shades and richer colors than it will have
  c.rgb=mix(vec3(bright),c.rgb,1.35);c.rgb=clamp((c.rgb-.5)*1.45+mix(.36,.33,near),0.,1.);
  color=vec4(c.rgb*c.a,c.a);
}`
// What the rope of water looks like from its foot up into the hole. ROPE draws it while it stands over the lake, STRAND from where it bends over, and
// both ask here, so that it is one body of water and nobody sees where one of them takes over
const TAKES_OVER = 0.72
const ROPE_SHAPE = `
uniform vec2 uEnd;   // Where it goes into the hole
uniform vec3 uKnots; // How far its foot and the two places over that have swung to the side
uniform vec2 uGap;   // Between which two heights it is torn
// The line in its middle: it stands up from the lake and leans more and more into the turn of the hole
float middle(float up){
  float x=up*3.,a=x-1.,b=x-2.,c=x-3.,sway=uKnots.x*(-a*b*c/6.)+uKnots.y*(x*b*c*.5)+uKnots.z*(-x*a*c*.5);
  return mix(uFoot.x,uEnd.x,up*up*(3.-2.*up)*.5+up*up*up*.5)+uFoot.z*(sway+sin(uTime*.5+up*4.2)*.13*up*(1.-up)*2.);
}
float fatOf(){return clamp(sqrt(uPull.z),.3,2.5);}
float lumpOf(float up){
  float climb=3.4*pow(up,.55)-uPull.w,l=fract(climb);
  return smoothstep(0.,.62,l)*smoothstep(1.,.74,l)*(.65+.35*sin(floor(climb)*2.4))*smoothstep(.06,.34,up)*smoothstep(1.05,.6,up);
}
// Half of how wide it is. whole: how much of it is there, 0 to 1
float wideOf(float up,float whole){
  float unit=uFoot.z,peak=max(uPull.y,0.),high=max(uFoot.y-uPull.x*unit-uEnd.y,1.),climb=3.4*pow(up,.55)-uPull.w;
  float ragged=1.+.09*sin(climb*9.+uTime)*sin(climb*5.3+2.)*smoothstep(.05,.3,up)*smoothstep(1.,.6,up);
  return unit*(((.034+.034*pow(max(1.-up,0.),1.5))*(1.+.42*lumpOf(up)*(1.-.45*up))*fatOf()*whole*ragged*mix(1.,.44,smoothstep(.45,1.,up))+1e-4)+(.05+.14*peak)*smoothstep(.05,.16,peak)*exp(-up*high/(unit*.5*peak+1e-3)));
}`
const ROPE_LOOK = `
// The strokes without the white band at their upper edge. They go back and forth, so there is no seam, and where they turn round they run out,
// or the halves of a stroke that meet there would look like a string of beads
vec4 stroke(sampler2D strokes,vec2 p,float many){
  float turn=1.-abs(2.*fract(p.y*.5)-1.);
  return textureGrad(strokes,vec2(p.x,.13+.72*turn),dFdx(spot)*many/vec2(1900.,-640.),dFdy(spot)*many/vec2(1900.,-640.))*smoothstep(0.,.18,min(turn,1.-turn));
}
// s: how far up, 1 where it goes in and more behind that. x: from one of its sides to the other, -1 to 1. fine: the size of a pixel in x
vec3 look(sampler2D strokes,float s,float x,float wide,float fine){
  float up=clamp(s,0.,1.),round_=asin(clamp(x,-1.,1.))/3.14159+.5,along=pow(max(s+.10,0.),.62);
  // The strokes, in two depths: the near ones are fast. The thicker it is, the more of them lie side by side, and where it is only a few pixels
  // wide they run together, or they would break up into dots
  float many=.75+.45*fatOf(),calm=max(1.,fine*40.);
  vec4 a=stroke(strokes,vec2(along*.55-uPull.w*.21,(round_-.5)*.62*many+along*.55-uPull.w*.03),many*calm),b=stroke(strokes,vec2(along*.8-uPull.w*.33+.37,(round_-.5)*.9*many+along*.8-uPull.w*.05+.21),many*1.3*calm);
  float line=max(dot(a.rgb,vec3(.3,.5,.2)),.85*dot(b.rgb,vec3(.3,.5,.2)));
  vec3 deep=mix(vec3(.20,.20,.56),vec3(.17,.30,.70),up),body=mix(vec3(.34,.44,.86),vec3(.24,.62,.90),up),crest=mix(vec3(.66,.90,.98),vec3(.80,.99,1.),up);
  vec3 c=mix(deep,body,smoothstep(.04,.26,line));c=mix(c,crest,smoothstep(.34,.62,line));
  // Threads of light wind up it, never finer than the screen can show
  float turns=round_*6.2832+pow(max(s+.10,0.),.6)*9.-uPull.w*2.6,soft=clamp(fine*4.,.04,.6);
  float thread=max(smoothstep(.88-soft,.90+soft*.3,sin(turns)),.7*smoothstep(.93-soft,.95+soft*.2,sin(turns*1.9+1.7)));
  c=mix(c,crest,thread*.85);c*=mix(vec3(1.),vec3(.66,.74,.96),smoothstep(-.45+soft,-.45-soft,sin(turns)));
  // It is round and stands in the evening: violet on its far side, warm from the fire low on the near one, and light from the hole above
  c*=mix(vec3(1.),vec3(.60,.66,.94),smoothstep(.05,.95,x));
  c+=vec3(.55,.20,.10)*uFire*smoothstep(-.1,-.95,x)*(1.-up)*.55;
  c=mix(c,c+vec3(.10,.22,.24),smoothstep(.45,1.,up));
  c=mix(vec3(dot(c,vec3(.3,.5,.2))),c,1.2);c=clamp((c-.5)*1.25+mix(.44,.54,up),0.,1.);
  float rim=min(.34,.0075*uFoot.z/wide+.05);
  float foam=smoothstep(1.-rim-fine-.10*lumpOf(up),1.-rim*.6,abs(x))*mix(.92,.5,step(0.,x));
  return mix(c,vec3(.86,.97,1.),foam);
}`
// The rope of water from the peak up to the hole. It is heavy: thick and slow at its foot, it climbs in lumps that get faster and thinner the nearer
// the hole is. The painted strokes on it run up with the water and wind round it
const ROPE = `#version 300 es
precision highp float;
uniform sampler2D uPicture; // Long strokes, one beside the other
uniform vec2 uSplash; // Since it fell back, and how hard
uniform float uFire;
in vec2 spot;
out vec4 color;
${WATER}
${ROPE_SHAPE}
${ROPE_LOOK}
float hash(float n){return fract(sin(n*127.1)*43758.5);}
void main(){
  float unit=uFoot.z,foot=uFoot.y-uPull.x*unit,high=max(foot-uEnd.y,1.),s=(foot-spot.y)/high,up=clamp(s,0.,1.);
  float lean=(middle(min(1.,up+.02))-middle(max(0.,up-.02)))/(high*(min(1.,up+.02)-max(0.,up-.02))),across=(spot.x-middle(up))/sqrt(1.+lean*lean);
  float fat=fatOf(),peak=max(uPull.y,0.);
  // It is torn where the hole lets go: what is below falls back, what is above is still swallowed. Both ends are round
  float whole=max(sqrt(clamp((uGap.x-up)/.16,0.,1.)),sqrt(clamp((up-uGap.y)/.16,0.,1.)));
  float none=smoothstep(.0,.12,whole+step(.07,uPull.y)*exp(-up*12.));
  float wide=wideOf(up,whole);
  float x=across/wide,inside=sqrt(max(1.-x*x,0.));
  // Its foot stands round on the water
  float Y=s+inside*wide*.26/high;
  float px=length(vec2(dFdx(spot.x),dFdy(spot.y)))*.75,fine=px/wide;
  float there=smoothstep(1.+fine,1.-fine,abs(x))*smoothstep(-.01,.05,Y)*step(s,${TAKES_OVER}+px*1.5/high)*min(1.,wide/(px*1.5))*none;
  vec4 drops=vec4(0.);
  // Some of it is too heavy and falls back
  for(int i=0;i<9;i++){
    float k=float(i),life=uTime*.55+k*.37,n=floor(life),a=(life-n)*1.5,from=.16+.5*hash(n*3.1+k),side=hash(k*7.+n)>.42?1.:-1.;
    if(hash(n+k*13.)>clamp(uPull.z*.2,0.,1.)||from>uGap.x&&from<uGap.y)continue;
    vec2 q=vec2(middle(from)+unit*side*((.034+.034*pow(1.-from,1.5))*fat*.9+.17*a*hash(n+k)),foot-from*high-unit*(.24*a-.42*a*a));
    if(q.y>foot+unit*.02)continue;
    float much=unit*(.005+.007*hash(k+n*5.)),far=length((spot-q)*vec2(1.,.72))/much;
    drops=max(drops,vec4(mix(vec3(.90,.99,1.),vec3(.40,.66,.95),smoothstep(-.35,.45,((spot-q).x-(spot-q).y*-1.)/much)),1.)*smoothstep(1.+px/much,1.-px/much,far));
  }
  // Where it falls back into the lake a crown of water rises, and out of it fly drops, the small ones furthest
  if(uSplash.x<1.5){
    float t=uSplash.x,hard=uSplash.y,grows=sin(3.14159*min(1.,pow(t/.95,.6))),tall=unit*.20*mix(.7,1.,hard)*grows;
    // First its far side, then the near one, which is lower and hides the foot of the other. Both lean outward
    for(float side=-1.;side<2.;side+=2.){
      float base=foot+unit*.016*(side+.4),up_=(base-spot.y)/max(tall,1.),broad=unit*(.04+.15*sqrt(t))*(1.+.55*clamp(up_,0.,1.)),x_=(spot.x-uFoot.x)/broad;
      if(abs(x_)>=1.||up_<-.3)continue;
      float round=sqrt(1.-x_*x_),low=-side*round*unit*.022/max(tall,1.),about=asin(x_)*2.1+side*1.7;
      // Its edge runs out in a few pointed tongues
      float tongue=.50+.50*pow(.5+.5*sin(about*3.3+2.9),1.6)+.16*sin(about*7.3+2.),top=(side<0.?.92:.62)*tongue*mix(1.,.72,round*step(0.,side));
      float soft=px*1.6/max(tall,1.),in_=smoothstep(top+soft,top-soft,up_)*smoothstep(low-.02,low+.16,up_)*smoothstep(.10,.34,grows);
      vec4 lines=stroke(uPicture,vec2(up_*.16-t*.22+side*.3,about*.42+side*.2),1.1);
      float line=dot(lines.rgb,vec3(.3,.5,.2));
      vec3 sheet=mix(mix(vec3(.20,.30,.74),vec3(.26,.58,.92),up_/max(top,.1)),vec3(.78,.97,1.),max(smoothstep(.30,.62,line),smoothstep(top-.16,top-.03,up_)));
      sheet*=side<0.?vec3(.78,.84,.98):vec3(1.);
      drops=mix(drops,vec4(sheet,1.),in_*.94);
    }
    for(int i=0;i<34;i++){
      float k=float(i),h=hash(k*3.7),wild=hash(k*9.1+2.),late=t-.10*hash(k+5.),much=unit*(.0045+.012*h*h*h)*mix(.75,1.,hard)*smoothstep(1.5,.9,late);
      vec2 v=vec2((hash(k*5.3)*2.-1.)*(.16+.30*wild),.36+.52*(1.-h)*wild+.22*wild)*mix(.72,1.,hard);
      vec2 q=vec2(uFoot.x+unit*(v.x*late+.04*sign(v.x)),foot-unit*(v.y*late-.62*late*late));
      if(late<0.||q.y>foot+unit*.03*wild||much<=0.)continue;
      // Each is drawn out along its way, and the light comes from above
      vec2 way=normalize(vec2(v.x,1.24*late-v.y)+1e-4),p=spot-q;
      float along_=dot(p,way),far=length(vec2(along_*(along_<0.?.42:.8),dot(p,vec2(-way.y,way.x))))/much,in_=smoothstep(1.+px/much,1.-px/much,far);
      drops=mix(drops,vec4(mix(vec3(.90,1.,1.),vec3(.42,.70,.97),smoothstep(-.9,.9,p.y/much)),1.),in_);
    }
  }
  if(there<=0.&&drops.a<=0.)discard;
  vec3 c=look(uPicture,s,x,wide,fine);
  // Its foot goes over into the water around it
  there*=smoothstep(.0,.15,Y)*mix(smoothstep(1.,.55,abs(x)),1.,smoothstep(.04,.26,up));
  there*=uAwake;
  color=vec4(c*there,there)*(1.-drops.a)+drops*uAwake;
}`

// From where the rope bends over, its water is made of strands that lie side by side without a gap, so nothing can be seen of them yet. It leans over
// the edge of the disk, and only in the dark behind it they come loose and go round and round on their own, nearer and nearer to the middle, until
// each is a fine thread of light. Where a strand lies follows from its number and how far along it we are: below 0 it is in the rope, from 0 to 1 in
// the hole
const LANES = 10
const STRANDS = LANES + 9
const LINKS = 200
const STRAND_VERTEX = `#version 300 es
uniform mat3 uPlace;
uniform vec4 uHole;   // The middle of what swirls in the hole, and how many pixels its edge is away from there
uniform vec2 uInside; // Between which two places of the way in there is water
uniform float uPixel; // The size of a pixel of the screen
out float way;
out float off;       // How far from the middle of the strand
out float core;      // Half of how wide that is
out float s;
out float x;         // From one side of the whole rope to the other, -1 to 1
out float wide;
out float loose;
out float there;
out float blur;      // How far out of focus it is, as long as off
out vec2 spot;
out vec2 at;         // In the picture of the ball
flat out vec3 own;   // Three numbers that only this strand has
${WATER}
${ROPE_SHAPE}
float hash(float n){return fract(sin(n*127.1+3.7)*43758.5);}
vec2 rope(float up){return vec2(middle(up),mix(uFoot.y-uPull.x*uFoot.z,uEnd.y,up));}
const float JOIN=.16,LONG=(1.-${TAKES_OVER})/.9,AROUND=18.9;
// How far round it has come, and how near to the middle it is there: one wide turn along the rim first, then closer and closer
float turned(float w){return (w-JOIN)/(1.-JOIN)*AROUND;}
float radius(float w){float a=max(turned(w),0.);return .88*exp(-.07*a-.0058*a*a);}
/** Clockwise and inward, as everything else in there goes, see src/scripts/swirl.js */
vec2 swirling(float w){
  float a=turned(w),r=.88*exp(-.07*a-.0058*a*a);
  vec2 q=r*vec2(cos(2.5+a),sin(2.5+a)/1.16);
  return uHole.xy+uHole.zw*vec2(.97*q.x+.243*q.y,-.243*q.x+.97*q.y);
}
vec2 center(float w){
  if(w<=0.)return rope(1.+w*LONG);
  if(w>=JOIN)return swirling(w);
  // From the rope over the edge into the swirl, without a bend
  vec2 a=rope(1.),d=swirling(JOIN),b=normalize(a-rope(.985)),c=normalize(swirling(JOIN+.01)-d);
  float far=length(d-a)*.36,t=w/JOIN,o=1.-t;
  b=a+b*far;c=d-c*far;
  return o*o*o*a+3.*o*o*t*b+3.*o*t*t*c+t*t*t*d;
}
/** How much is left of its thickness there, the less the nearer to the middle */
float thins(float w,float how){return pow(radius(w)/.88,how);}
float number,lane,share;
/** How loose the strands are there. The outer ones come off first */
float looseAt(float w){return smoothstep(.14,.44,w+.10*(abs(lane)-.5)+.08*(own.x-.5));}
/** How much of the rope is there, as ROPE has it. Once it is whole its tip goes on into the hole */
float wholeAt(float w){
  float up=1.+w*LONG,tip=uGap.x<uGap.y?uGap.x:1.+uInside.y*LONG,whole=sqrt(clamp((tip-up)/.16,0.,1.));
  if(uGap.x<uGap.y)whole=max(whole,sqrt(clamp((up-uGap.y)/.16,0.,1.)));
  return w>0.&&uGap.x<uGap.y?1.:whole;
}
float ropeWide(float w){return wideOf(1.+w*LONG,wholeAt(w));}
vec2 strand(float w){
  vec2 on=center(w),along=normalize(center(w+.004)-center(w-.004)),aside=vec2(-along.y,along.x);
  // In the rope a cut through it lies level, as in ROPE. Where it bends over, the cut turns with it
  aside=mix(vec2(1./max(abs(along.y),.3),0.),aside,smoothstep(-.75,0.,w));
  float free=looseAt(w),fat=fatOf();
  // They fan out in the dark, and each finds a way of its own between the others. How broad that gets comes from the rope alone, so a weak hole
  // winds up a thread and a strong one a whole stream
  float spread=min(ropeWide(w)*thins(w,.62)*(1.+(.6+.2*fat)*free),uHole.z*radius(w)*.40);
  float mine=mix(lane,lane*.72+.7*(own.x-.5),free)+free*(.16+.20*own.z)*(1.-.6*smoothstep(.55,.9,w))*sin(w*(24.+20.*own.x)-uPull.w*(.5+.4*own.z)+own.y*6.28);
  return on+aside*clamp(mine,-1.1,1.1)*spread;
}
void main(){
  number=float(gl_InstanceID);own=vec3(hash(number),fract(number*.618+.13),hash(number+40.));
  bool fine=gl_InstanceID>=${LANES};
  // The thick ones share the rope among them, the fine ones hide in it until it opens
  if(fine){lane=own.y*1.8-.9;share=.02;}
  else{
    float a=number<.5?-1.:-1.+2.*(number+.5*(own.x-.5))/${LANES}.,b=number>${LANES - 1}.-.5?1.:-1.+2.*(number+1.+.5*(hash(number+1.)-.5))/${LANES}.;
    lane=(a+b)*.5;share=(b-a)*.5;
  }
  float link=float(gl_VertexID>>1)/${LINKS - 1}.,side=float(gl_VertexID&1)*2.-1.;
  way=link<.16?mix(-.9,0.,link/.16):pow((link-.16)/.84,1.2);loose=looseAt(way);
  s=1.+way*LONG;
  // Behind the edge s counts on with the length of the way
  float high=max(uFoot.y-uPull.x*uFoot.z-uEnd.y,1.);
  if(way>0.)s=1.+LONG*way+uHole.z*(way<JOIN?way/JOIN*.7:.7+5.4*(1.-exp(-.164*turned(way))))/high;
  wide=ropeWide(way);
  vec2 on=strand(way),along=normalize(strand(way+.004)-strand(way-.004)),aside=vec2(-along.y,along.x);
  aside=normalize(mix(vec2(1.,0.),aside,smoothstep(-.75,0.,way)));
  float level=way<0.?mix(1./max(abs(normalize(center(way+.004)-center(way-.004)).y),.3),1.,smoothstep(-.75,0.,way)):1.;
  // As long as they lie together each reaches a little under the next one
  float tied=share*wide*level+uPixel*1.5,alone=wide*thins(way,.95)*(fine?.028+.03*own.z:share*(.52+.62*own.z));
  float ends=mix(.86,1.12,own.z);
  alone*=smoothstep(ends,ends-.45,way);
  core=mix(tied,alone,smoothstep(0.,.8,loose));
  // What is thinner than a pixel is paler instead
  float least=uPixel*.55;
  there=mix(1.,min(1.,pow(core/least,.7)),loose);core=max(core,least);
  // The weaker the hole, the fewer of them make it into the dark
  float order=fract(number*.618+.3)*${LANES}.;
  if(!fine)there*=mix(1.,smoothstep(0.,1.,1.2+3.9*fatOf()-order),smoothstep(.1,.9,loose));
  // Each finds its way in a little sooner or later, and when the hole lets go the last of it follows
  if(way>0.){
    float tip=uInside.y-.22*own.z*min(1.,way*4.);
    there*=smoothstep(0.,.10,tip-way)*(uInside.x>0.?smoothstep(-.02,.16,way-uInside.x-.1*own.x):1.);
  }else there*=smoothstep(.02,.22,wholeAt(way));
  if(fine)there*=smoothstep(.02,.3,loose)*smoothstep(0.,1.,5.*fatOf()-2.5-(number-${LANES}.));
  // The eye rests on the wide turn. What is deeper in the dark is out of focus
  blur=uHole.z*.036*smoothstep(.44,.85,way);
  float out_=core+uPixel+loose*core*1.8+blur;
  off=side*out_;
  x=mix(lane+off/max(wide*level,1e-3),lane+share*off/core,loose);
  vec2 p=on+aside*off;
  spot=p;
  at=((p-uHole.xy)/uHole.zw*170.+vec2(9.,0.)+vec2(${HOLE.x - BALL[0]}.,${HOLE.y - BALL[1]}.))/${BALL[2]}.;
  gl_Position=vec4((uPlace*vec3(p,1.)).xy,0,1);
}`
const STRAND = `#version 300 es
precision highp float;
uniform sampler2D uPicture[2]; // The strokes, and the ball, which ends where the near side of the disk passes in front of it
uniform float uFire;
uniform float uPixel;
in float way;
in float off;
in float core;
in float s;
in float x;
in float wide;
in float loose;
in float there;
in float blur;
in vec2 spot;
in vec2 at;
flat in vec3 own;
out vec4 color;
${WATER}
${ROPE_SHAPE}
${ROPE_LOOK}
void main(){
  float fine=uPixel*.75/max(wide,1e-3),e=off/core,far=abs(e),soft=uPixel*.6/core;
  vec3 c=look(uPicture[0],s,x,wide,fine);
  // On its own each is round: light on the side to the rim, dark blue on the other, and light runs along it inward
  float runs=pow(.5+.5*sin(6.2832*(s*(1.3+.8*own.x)-uPull.w*(.42+.25*own.y)+own.z)),3.);
  vec3 body=own.x<.34?vec3(.66,.94,1.):own.x<.74?vec3(.30,.70,.98):vec3(.22,.50,.98);
  vec3 alone=mix(body,mix(body,vec3(.12,.20,.62),.72),smoothstep(-.2,.95,e));
  alone=mix(alone,vec3(.93,1.,1.),smoothstep(.55,.0,abs(e+.30))*(.45+.55*runs));
  alone=mix(alone,body,smoothstep(.35,.9,soft)*.7);
  c=mix(c,mix(c,alone,.72),loose);
  // The deeper in the dark, the more violet
  c=mix(c,c*vec3(.86,.80,1.06),smoothstep(.5,1.,way));
  float edge=max(soft,blur/core);
  float a=smoothstep(1.+edge,1.-edge,far)*min(1.,1.5/max(edge,.01))*mix(smoothstep(1.+fine,1.-fine,abs(x)),1.,smoothstep(0.,.3,loose))*there*uAwake;
  float glow=exp(-far*far*.9)*smoothstep(2.7,1.7,far)*loose*there*(.10+.26*runs)*uAwake;
  // Deep inside it passes behind the near side of the disk
  float seen=mix(1.,smoothstep(.35,.75,texture(uPicture[1],at).a),smoothstep(.26,.33,way));
  color=vec4(c*a+mix(vec3(.24,.62,1.),vec3(.46,.42,1.),way)*glow*(1.-a),a)*seen;
}`

// The disk turns as one, over it lies its own light that is bent over the ball, and its near edge is open where the water reaches in
const DISK = `#version 300 es
precision highp float;
uniform sampler2D uPicture[3]; // The disk from straight above, the bent light, and what of both can be seen
uniform float uStrength; // How strongly it shines
uniform float uTurn;
uniform float uDepth; // How far what is nearest and what is furthest is out of focus, 0 to 1
in vec2 at;
in vec2 spot;
out vec4 color;
void main(){
  // It is painted from straight above. Turned first, then seen flat and leaning
  vec2 p=(spot-vec2(${HOLE.x}.,${HOLE.y}.))/${(HOLE.wide / 2).toFixed(1)};
  float s=${Math.sin(HOLE.lean).toFixed(5)},o=${Math.cos(HOLE.lean).toFixed(5)};
  p=vec2(p.x*o+p.y*s,(p.y*o-p.x*s)/${HOLE.flat});
  float r=length(p);
  float S=sin(uTurn),O=cos(uTurn);
  vec2 q=vec2(p.x*O+p.y*S,p.y*O-p.x*S)*.5+.5;
  // Seen this flat, a pixel covers a long narrow piece of it. Four looks along that keep its thin lines whole and sharp
  vec2 wide=dFdx(q),deep=dFdy(q);
  // As through a tilted lens only a band across its middle is sharp
  float lens=1.+uDepth*4.5*smoothstep(.30,.95,abs(p.y));
  vec4 c=vec4(0.);
  for(float i=-.375;i<.5;i+=.25)c+=.25*textureGrad(uPicture[0],q+deep*i*lens,wide*lens,deep*.25*lens);
  c*=smoothstep(1.,1.-2.*fwidth(r),r);
  // Its own light lies in the disk, so that the ball stays dark
  vec3 glow=mix(mix(vec3(.88,.99,1.),vec3(.34,.86,1.),smoothstep(.27,.46,r)),mix(vec3(.60,.40,1.),vec3(1.,.46,.86),smoothstep(.72,1.,r)),smoothstep(.42,.74,r));
  // Most of it near the ball and in the bright strokes, so that the bands further out keep their color and their shape
  float bright=dot(c.rgb,vec3(.3,.5,.2))/max(c.a,.001);
  glow*=smoothstep(.24,.29,r)*c.a*uStrength*mix(1.,.3,smoothstep(.34,.72,r))*mix(.22,1.15,smoothstep(.3,.75,bright));
  c=vec4(c.rgb+glow*(1.-c.rgb),c.a);
  vec4 bent=texture(uPicture[1],at);
  bent.rgb=min(bent.rgb*(1.+uStrength*.5),vec3(bent.a));
  color=(bent+c*(1.-bent.a))*texture(uPicture[2],at).a;
}`

const INSIDE = `#version 300 es
precision highp float;
uniform sampler2D uPicture; // The ball with its gold rim, which ends where the near side of the disk passes
uniform float uDown; // How far everything in it has fallen in
uniform float uDepth; // How far the deep of it is out of focus, 0 to 1
in vec2 at;
in vec2 spot;
out vec4 color;
${SWIRL}
void main(){
  vec4 ball=texture(uPicture,at);
  // The dark of the painted ball stands a little to the right in it
  vec2 p=(spot-vec2(${HOLE.x}.,${HOLE.y}.))/${HOLE.ball};
  float there=ball.a*smoothstep(.84,.76,length(p-vec2(.045,.0)));
  color=ball*(1.-there)+vec4(swirl((p-vec2(.045,0.))/.84,uDown,fwidth(p.x)/.84,uDepth)*there,there);
}`

const SPARK_VERTEX = `#version 300 es
layout(location=0)in vec4 aSpark; // Where it is on the screen, its size in pixels and how bright it is
layout(location=1)in vec3 aColor;
layout(location=2)in vec4 aWay;   // Which way it looks, which of the painted sparks it is, -1 for a point of light, -2 for the glow alone, and how far it has cooled
out vec4 tint;
out vec4 way;
void main(){gl_Position=vec4(aSpark.xy,0,1);gl_PointSize=aSpark.z;tint=vec4(aColor,aSpark.w);way=aWay;}`
const SPARK = `#version 300 es
precision highp float;
uniform sampler2D uPicture; // The painted sparks, twelve in a row, from hot to cold
in vec4 tint;
in vec4 way;
out vec4 color;
void main(){
  vec2 p=(gl_PointCoord-.5)*2.;
  if(way.z>-.5){
    vec2 q=vec2(dot(p,way.xy),dot(p,vec2(-way.y,way.x))*2.5)*.5+.5;
    if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)discard;
    float cold=clamp(way.w,0.,2.),row=min(1.,floor(cold));
    vec2 cell=vec2(1./12.,1./3.),from=(vec2(floor(way.z+.5),row)+clamp(q,.02,.98))*cell;
    color=mix(textureLod(uPicture,from,0.),textureLod(uPicture,from+vec2(0.,cell.y),0.),cold-row)*tint.a;
    return;
  }
  float r=length(p);
  float core=way.z<-1.5?0.:smoothstep(.30,.10,r),halo=exp(-r*r*7.)*smoothstep(1.,.7,r);
  color=vec4((mix(tint.rgb,vec3(1),.72)*core+tint.rgb*halo*.75)*tint.a,0);
}`

const link = (gl, vertex, fragment) => {
    const program = gl.createProgram()
    const shaders = [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
    ].map(([type, source]) => {
        const shader = gl.createShader(type)
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        gl.attachShader(program, shader)
        return shader
    })
    gl.linkProgram(program)
    const places = {}
    let ready = false
    return {
        get ready() {
            return ready
        },
        /** Resolves once the driver has built it. Asking earlier would hold the page up */
        async built() {
            const parallel = gl.getExtension("KHR_parallel_shader_compile")
            while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR))
                await new Promise((next) => setTimeout(next, 8))
            if (!gl.getProgramParameter(program, gl.LINK_STATUS))
                throw new Error(shaders.map((shader) => gl.getShaderInfoLog(shader)).join(" "))
            ready = true
        },
        use: () => gl.useProgram(program),
        u: (name) => (places[name] ??= gl.getUniformLocation(program, name)),
    }
}

/** Lets the browser draw and answer, and then goes on at once where it can. A timer would wait a few milliseconds each time */
const pause = () => globalThis.scheduler?.yield?.() ?? new Promise((next) => setTimeout(next))

/** What a canvas draws with, or nothing where a browser has no WebGL. The first time takes a moment, and after that it is there */
export const surfaceOf = (canvas, clear) =>
    canvas.getContext("webgl2", {
        alpha: clear,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "high-performance",
    })
/** One canvas with its pictures */
function createSheet(canvas, clear) {
    const gl = surfaceOf(canvas, clear)
    if (!gl) return null
    const picture = link(gl, PICTURE_VERTEX, PICTURE)
    const spark = link(gl, SPARK_VERTEX, SPARK)
    const disk = clear ? null : link(gl, PICTURE_VERTEX, DISK)
    const inside = clear ? null : link(gl, PICTURE_VERTEX, INSIDE)
    const lake = clear ? null : link(gl, PICTURE_VERTEX, LAKE)
    const rope = clear ? null : link(gl, PICTURE_VERTEX, ROPE)
    const strand = clear ? null : link(gl, STRAND_VERTEX, STRAND)
    const buffer = gl.createBuffer()
    const plain = gl.createVertexArray()
    const points = gl.createVertexArray()
    gl.bindVertexArray(points)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 44, 0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 44, 16)
    gl.enableVertexAttribArray(2)
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 44, 28)
    gl.enable(gl.BLEND)
    const textures = new Map()
    const over = {
        // All colors carry their alpha already
        normal: () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA),
        screen: () => gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_COLOR, gl.ONE, gl.ONE_MINUS_SRC_ALPHA),
        multiply: () =>
            clear
                ? gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
                : gl.blendFuncSeparate(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE),
    }

    /** Gives each sampler of a list a picture of its own */
    const give = (program, pictures) => {
        for (const [i, texture] of pictures.entries()) {
            gl.activeTexture(gl.TEXTURE0 + i)
            gl.bindTexture(gl.TEXTURE_2D, texture)
        }
        gl.activeTexture(gl.TEXTURE0)
        gl.uniform1iv(
            program.u("uPicture"),
            pictures.map((_, i) => i),
        )
    }

    return {
        gl,
        canvas,
        /** What the camp is drawn with from the first moment */
        built: () => Promise.all([picture, spark, disk, inside, lake].map((program) => program?.built())),
        /** What draws the rope of water, which is only there once wood burns */
        ropeBuilt: () => Promise.all([rope, strand].map((program) => program?.built())),
        add(name, source) {
            // A finer picture takes the place of the first one
            gl.deleteTexture(textures.get(name) ?? null)
            const texture = gl.createTexture()
            gl.bindTexture(gl.TEXTURE_2D, texture)
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
            gl.generateMipmap(gl.TEXTURE_2D)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
            // The far view goes on beyond the painting, mirrored at its edges
            const wrap = { disk: gl.CLAMP_TO_EDGE, strokes: gl.REPEAT }[name] ?? gl.MIRRORED_REPEAT
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, name === "disk" ? gl.CLAMP_TO_EDGE : gl.MIRRORED_REPEAT)
            textures.set(name, texture)
        },
        begin(width, height) {
            if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
            gl.viewport(0, 0, width, height)
            gl.bindVertexArray(plain)
            if (!clear) return
            gl.clearColor(0, 0, 0, 0)
            gl.clear(gl.COLOR_BUFFER_BIT)
        },
        /** Lays one thing on the canvas. `states` are its pictures, all of the same box, each with its share. `place` takes artboard pixels to
         *  the screen, as nine numbers, column by column */
        lay(states, { place, box, room = NO_ROOM, blend = "normal", strength = 1, light = 0, wind = CALM, time = 0 }) {
            const there = (typeof states === "string" ? [[states, 1]] : states).filter(
                ([name, share]) => share > 0.002 && textures.has(name),
            )
            if (strength <= 0.003 || !there.length) return
            picture.use()
            over[blend]()
            const all = [0, 1, 2, 3]
            give(
                picture,
                all.map((i) => textures.get((there[i] ?? there[0])[0])),
            )
            gl.uniform4fv(
                picture.u("uShares"),
                all.map((i) => there[i]?.[1] ?? 0),
            )
            gl.uniformMatrix3fv(picture.u("uPlace"), false, place)
            gl.uniform4fv(picture.u("uBox"), box)
            gl.uniform4fv(picture.u("uRoom"), room)
            gl.uniform1f(picture.u("uStrength"), strength)
            gl.uniform1f(picture.u("uLight"), light)
            gl.uniform4fv(picture.u("uWind"), wind)
            gl.uniform1f(picture.u("uTime"), time)
            gl.uniform1i(picture.u("uKind"), clear ? (blend === "screen" ? 1 : blend === "multiply" ? 2 : 0) : 0)
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        },
        /** The lake with its water in motion, and the rope of water from `foot`, whose third number is the measure of `state`, up to `end` */
        water({ place, box, room, foot, end, hole, time, awake, light, fire, state }) {
            const [painting, strokes] = [textures.get("lake"), textures.get("strokes")]
            const begin = (program, texture) => {
                program.use()
                over.normal()
                gl.bindTexture(gl.TEXTURE_2D, texture)
                gl.uniformMatrix3fv(program.u("uPlace"), false, place)
                gl.uniform3fv(program.u("uFoot"), foot)
                gl.uniform4f(program.u("uPull"), state.rise, state.peak, state.flow, state.climbed)
                gl.uniform1f(program.u("uTime"), time)
                gl.uniform1f(program.u("uAwake"), awake)
            }
            if (!painting) return
            begin(lake, painting)
            gl.uniform4fv(lake.u("uBox"), box)
            gl.uniform4fv(lake.u("uRoom"), room)
            gl.uniform2f(lake.u("uSplash"), state.splash.since, state.splash.size)
            gl.uniform1f(lake.u("uLight"), light)
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
            // Without wood there is no rope, and only for a moment what it threw up
            if (
                !strokes ||
                !rope.ready ||
                !strand.ready ||
                awake < 0.01 ||
                (state.gap[0] <= 0 && state.peak < 0.05 && state.splash.since > 1.5)
            )
                return
            begin(rope, strokes)
            const [left, right] = [Math.min(foot[0], end[0]) - foot[2] * 0.5, Math.max(foot[0], end[0]) + foot[2] * 0.5]
            gl.uniform4f(rope.u("uBox"), left, end[1], right - left, foot[1] + foot[2] * 0.12 - end[1])
            gl.uniform4fv(rope.u("uRoom"), NO_ROOM)
            gl.uniform2fv(rope.u("uEnd"), end)
            gl.uniform3fv(rope.u("uKnots"), state.knots)
            gl.uniform2fv(rope.u("uGap"), state.gap)
            gl.uniform2f(rope.u("uSplash"), state.splash.since, state.splash.size)
            gl.uniform1f(rope.u("uFire"), fire)
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
            // Its upper end and what becomes of it in the hole
            if (!textures.has("hole-ball") || (state.gap[0] < TAKES_OVER && state.inside[0] >= state.inside[1])) return
            begin(strand, strokes)
            give(strand, [strokes, textures.get("hole-ball")])
            gl.uniform2fv(strand.u("uEnd"), end)
            gl.uniform3fv(strand.u("uKnots"), state.knots)
            gl.uniform4fv(strand.u("uHole"), hole)
            gl.uniform2fv(strand.u("uGap"), state.gap)
            gl.uniform2fv(strand.u("uInside"), state.inside)
            gl.uniform1f(strand.u("uFire"), fire)
            gl.uniform1f(strand.u("uPixel"), 2 / (place[0] * gl.drawingBufferWidth))
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, LINKS * 2, STRANDS)
        },
        disk(place, turn, strength, depth) {
            disk.use()
            over.normal()
            give(
                disk,
                ["disk", "hole-lens", "hole-openings"].map((name) => textures.get(name)),
            )
            gl.uniformMatrix3fv(disk.u("uPlace"), false, place)
            gl.uniform4fv(disk.u("uBox"), BENT)
            gl.uniform4fv(disk.u("uRoom"), NO_ROOM)
            gl.uniform1f(disk.u("uTurn"), turn)
            gl.uniform1f(disk.u("uStrength"), strength)
            gl.uniform1f(disk.u("uDepth"), depth)
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        },
        inside(place, down, depth) {
            inside.use()
            over.normal()
            gl.bindTexture(gl.TEXTURE_2D, textures.get("hole-ball"))
            gl.uniformMatrix3fv(inside.u("uPlace"), false, place)
            gl.uniform4fv(inside.u("uBox"), BALL)
            gl.uniform4fv(inside.u("uRoom"), NO_ROOM)
            gl.uniform1f(inside.u("uDown"), down)
            gl.uniform1f(inside.u("uDepth"), depth)
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        },
        /** Sparks as eleven numbers each, as SPARK_VERTEX takes them */
        sparks(numbers) {
            if (!numbers.length) return
            spark.use()
            // A point of light has no alpha and only adds, a painted one covers what is behind it
            over.normal()
            gl.bindTexture(gl.TEXTURE_2D, textures.get("sparks"))
            gl.bindVertexArray(points)
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(numbers), gl.DYNAMIC_DRAW)
            gl.drawArrays(gl.POINTS, 0, numbers.length / 11)
            gl.bindVertexArray(plain)
        },
    }
}
const NO_ROOM = [0, 0, 0, 0]
const CALM = [0, 0, 1, 1]
// What grows here bends in the wind, by so many pixels of the artboard for each one of its height
const GROWS = [
    [/^reeds/, 0.05],
    [/^plant|trim$/, 0.07],
    [/^leaves/, 0.035],
]
// Where the fireflies live: in front of the reeds on both shores and over the near ground
const FLIES = {
    "shore-left": [
        [420, 1080, 700, 420],
        [60, 1250, 600, 300],
    ],
    "shore-right": [
        [3240, 1060, 700, 420],
        [3600, 1250, 600, 300],
    ],
}
const GREEN = [0.72, 1, 0.5]

// ---------- what never changes about the pictures ----------
const layers = scene.layers.map((layer) => {
    const [x, y, w] = layer.box ?? [0, 0, 0]
    // What fills the painting from side to side goes on beyond it, mirrored, on screens that are wider than any painting
    const beyond = ["sky", "ground", "lake"].includes(layer.id) && x < 0 && x + w > 3840 ? 6000 : 0
    return { ...layer, room: [beyond, layer.id === "sky" ? 3000 : 0, beyond, 0] }
})
/** The pieces of wood in three kinds, each fresh, catching fire, glowing and as ash */
const LOGS = [0, 1, 2].map((kind) => [0, 1, 2, 3].map((state) => `log-${kind}-${state}`))
const EXTRA = {
    back: ["disk", "hole-lens", "hole-openings", "hole-ball", "lake", "strokes", "sparks", ...LOGS.flat()],
    front: LOGS.map(([fresh]) => fresh),
}
/** The steps of the fire, from the small one to the largest */
export const STEPS = 5

/** Between which two steps the light is at a level from 0 to the last step, and how far from one to the other */
export function between(level) {
    const low = clamp(Math.floor(level), 0, STEPS - 2)
    return { low, high: low + 1, share: clamp(level - low, 0, 1) }
}
/** What is seen of a thing at a level of the light. `pictures` has one list for each step, or for as many as there are, with one picture or with
 *  the two that `sway` goes between */
export function statesOf(pictures, { low, high, share }, sway) {
    const states = new Map()
    for (const [step, part] of [
        [low, 1 - share],
        [high, share],
    ]) {
        const names = pictures[Math.min(step, pictures.length - 1)]
        for (const [i, name] of names.entries())
            states.set(name, (states.get(name) ?? 0) + part * (names.length < 2 ? 1 : i ? sway : 1 - sway))
    }
    return [...states]
}

const flames = layers.find(({ role }) => role === "flames")
/** Which of the painted flames burns at a level of the fire, and how large it is. `beat` is the restlessness of the fire, -1 to 1, and `burst` how
 *  many seconds ago a piece of wood landed, for which there is a short blaze of its own in two kinds */
export function flameOf(level, seconds, beat, burst = Infinity, kind = 0) {
    const at = flames.steps
    const [low, high] = [at[clamp(Math.floor(level), 0, STEPS - 1)], at[clamp(Math.ceil(level), 0, STEPS - 1)]]
    const [size, scale] =
        low[0] === high[0] ? [low[0], mix(low[1], high[1], level - Math.floor(level))] : at[Math.round(level)]
    const names = flames.pictures[size]
    const blaze = flames.bursts[size][kind]
    const passed = Math.floor(burst * flames.speed)
    return {
        size,
        scale: scale * (1 + 0.02 * beat),
        frame: Math.floor(seconds * flames.speed) % names.length,
        // After the blaze the flames go on with their second picture
        name:
            passed < blaze.length
                ? blaze[passed]
                : names[
                      Number.isFinite(burst)
                          ? (passed - blaze.length + 1) % names.length
                          : Math.floor(seconds * flames.speed) % names.length
                  ],
    }
}

const multiply = (a, b) => [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
]
/** Turned and sized around a point */
const around = ([x, y], [a, b, c, d]) => [a, b, c, d, x - a * x - c * y, y - b * x - d * y]
const turned = (angle, sizeX = 1, sizeY = sizeX) => [
    Math.cos(angle) * sizeX,
    Math.sin(angle) * sizeX,
    -Math.sin(angle) * sizeY,
    Math.cos(angle) * sizeY,
]

/** What stands at a place in the camp, in units of its own space, is seen here on the artboard: x, y, its size and how far the camera
 *  moves it */
export function seen(x, y, z) {
    const size = 1900 / z
    return [1920 + x * size, HORIZON + (543 - y) * size, size, 543 * size]
}

/**
 * Starts the camp on its two canvases. Returns null where WebGL2 is missing.
 * `layout()` tells how the painting lies on the screen now, in CSS pixels: `{ width, height, x, y, unit, groups, rim }`, with the place of the fire's
 * middle and the horizon, the size of one artboard pixel, and for every group of things `[size, right, down]`, where it stands on this screen.
 * The larger fire loads once `settled` resolves
 */
export function createStage(canvases, layout, onReady, onLost, settled) {
    const back = createSheet(canvases[0], false)
    const front = back && createSheet(canvases[1], true)
    if (!front) return null
    let ready = false
    let whole = false
    let lost = false
    const lake = createLake()
    // Where the camera was a moment ago, and how fast it went
    let before = null
    let detail = 1
    let now = layout()
    for (const canvas of canvases)
        canvas.addEventListener("webglcontextlost", () => {
            lost = true
            onLost()
        })

    /** Puts every picture of a pack on the canvases that show it, as they come in */
    const sheets = new Map()
    // A piece of the stack is seen on both, as it flies behind the stones in front
    for (const { id, front: near, wood, pictures, bursts } of layers)
        for (const name of [...(pictures?.flat() ?? [id]), ...(bursts?.flat(2) ?? [])])
            sheets.set(name, wood ? [front, back] : [near ? front : back])
    for (const id of EXTRA.back) sheets.set(id, [back])
    for (const id of EXTRA.front) sheets.set(id, [...(sheets.get(id) ?? []), front])
    const bring = (pictures) => {
        let since = performance.now()
        return pictures.each(async (id, picture) => {
            if (!lost) for (const sheet of sheets.get(id) ?? []) sheet.add(id, picture)
            picture.close()
            // The page stays quick while the pictures go to the graphics chip
            if (performance.now() - since < 7) return
            await pause()
            since = performance.now()
        })
    }
    const load = async () => {
        const pictures = campPictures()
        const all = bring(pictures)
        all.catch(() => {})
        await Promise.all([Promise.race([pictures.enough, all]), back.built(), front.built()])
        if (lost) return
        ready = true
        onReady()
        // The rope of water and the larger fire can come while the small one burns
        await all
        await settled
        await back.ropeBuilt()
        await wholeFigureLight()
        await bring(openPack(packs().fed, { premultiplyAlpha: "premultiply" }))
        whole = !lost
    }
    load().catch((error) => console.error(error.message))

    return {
        get ready() {
            return ready && !lost
        },
        /** The pictures of a large fire are there */
        get whole() {
            return whole
        },
        measure() {
            now = layout()
        },
        /** How strongly the hole pulls at the water right now, 0 to 1 */
        get pull() {
            return lake.pull
        },
        /** A piece of wood has landed in the fire, and the water answers */
        gulp: lake.gulp,
        /** Fewer pixels for weak graphics */
        coarser() {
            if (detail <= 0.65) return false
            detail = Math.max(0.65, detail * 0.85)
            return true
        },
        /**
         * Draws one frame, `step` seconds after the last one. `moving` is how much there is of all that moves by itself, 0 to 1. `camera` is how far the camera is moved, `lag` how far all
         * of it stays behind the page. `level` is how strongly the fire shines, in steps, `sway` the state of its light between the two it dances
         * between, and `flame` what flameOf says. `heat` is how much the hole gets to eat, 0 to 3, `fed` how strongly the fire burns, 0 to 1, `wood` how much of it is in there, `dawn` how much it lights the sky. `left` is how many
         * pieces of wood lie in the stack, `shade` the same for its shadow, `lifts` how far each is lifted, `wiggle` what the top one does, and `logs`
         * those that are in the air or burn. `sparks` and `orbits` are glowing points
         */
        draw({
            step,
            time,
            moving,
            camera: [k, u],
            lag,
            level,
            sway,
            flame,
            heat,
            fed,
            wood,
            dawn,
            left,
            shade,
            lifts,
            wiggle,
            turn,
            down,
            shine,
            logs,
            sparks,
            orbits,
        }) {
            if (!ready || lost) return false
            const { width, height, x: middle, unit, groups, rim } = now
            const horizon = now.y + lag
            const wanted = Math.min(devicePixelRatio || 1, 2) * detail
            const scale = Math.min(wanted, Math.sqrt(5_200_000 / (width * height)))
            const [wide, high] = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))]
            for (const sheet of [back, front]) sheet.begin(wide, high)
            // The rope of water is heavy and hangs behind when the camera moves
            const speed = step ? (k - (before?.k ?? k)) / step : 0
            const push = step ? clamp((speed - (before?.speed ?? speed)) * -0.05, -1, 1) : 0
            before = { k, speed }
            if (moving > 0) lake.step(step, { wood, push })
            const light = between(level)
            // A point of light looks nowhere and is none of the painted ones
            const POINT = [1, 0, -1, 0]
            /** From the artboard to the canvas, for a thing of this group */
            const screenOf = (group) => {
                const [size, right, low] = groups[group]
                const s = size * unit
                return [s, 0, 0, s, middle + (right - MIDDLE * size) * unit, horizon + (low - HORIZON * size) * unit]
            }
            const clip = [2 / width, 0, 0, -2 / height, -1, 1]
            const asPlace = (m) => [m[0], m[1], 0, m[2], m[3], 0, m[4], m[5], 1]
            const placeOf = (group, inner) => asPlace(multiply(clip, multiply(screenOf(group), inner)))
            // The whole artboard laid over the rim
            const onRim = asPlace(
                multiply(clip, [(rim[2] - rim[0]) / 3840, 0, 0, (rim[3] - rim[1]) / 2160, rim[0], rim[1]]),
            )
            const moved = ([A, B, C], addX = 0, addY = 0) => [
                1 + k * A,
                u * A,
                k * B,
                1 + u * B,
                k * C + addX,
                u * C + addY,
            ]
            const pointOf = (group, x, y, far) => {
                const m = screenOf(group)
                return [m[0] * (x + k * far) + m[4], m[3] * (y + u * far) + m[5], m[0]]
            }
            const layLog = (log, sheet) => {
                const {
                    at: [x, y, size, far],
                    from,
                    to,
                    share,
                    angle,
                    burnt = 0,
                    gone = 0,
                    grow = 1,
                    mirrored = false,
                    kind = 0,
                    own = { strength: 0 },
                } = log
                const a = pointOf(from, x, y, far)
                const b = pointOf(to, x, y, far)
                const mid = a.map((part, i) => part + (b[i] - part) * share)
                const s = size * grow * mid[2]
                const wide = mirrored ? -s : s
                const inner = [
                    Math.cos(angle) * wide,
                    Math.sin(angle) * wide,
                    -Math.sin(angle) * s,
                    Math.cos(angle) * s,
                    mid[0],
                    mid[1],
                ]
                if (own.strength > 0) {
                    // The picture it has in the stack, moved from where it lies there
                    const { pictures, box, g } = layers.find(({ wood }) => wood === own.number)
                    const [homeX, homeY, homeSize] = seen(...scene.wood[own.number - 1])
                    const turnedThere = around([homeX, homeY], turned(angle, size / homeSize))
                    const there = multiply([1, 0, 0, 1, x - homeX, y - homeY], turnedThere)
                    const o = multiply(screenOf("wood"), multiply(moved(g), there))
                    o[4] += mid[0] - a[0]
                    o[5] += mid[1] - a[1]
                    sheet.lay(statesOf(pictures, light, sway), {
                        place: asPlace(multiply(clip, o)),
                        box,
                        // The nearer it comes, the more the fire shines on it
                        light: dawn * 0.35 + 0.9 * share,
                        strength: Math.min(1, own.strength * 2),
                    })
                    if (own.strength >= 1) return
                }
                // It catches fire, glows and falls to ash
                const states = LOGS[kind]
                const stage = clamp(burnt, 0, 1) * (states.length - 1)
                const first = Math.min(states.length - 2, Math.floor(stage))
                sheet.lay(
                    [
                        [states[first], 1 - (stage - first)],
                        [states[first + 1], stage - first],
                    ],
                    {
                        place: asPlace(multiply(clip, inner)),
                        box: [-220, -73, 460, 300],
                        light: 0.9 * share * (1 - Math.min(1, burnt * 3)),
                        strength: Math.min(1, (1 - own.strength) * 2) * (1 - gone),
                    },
                )
            }

            const SKY_MOVES = [0, 0, 10.4]
            const windOn = ({ id, box: [x, y, w, h] }) => {
                const [, much] = GROWS.find(([name]) => name.test(id)) ?? []
                return much && moving ? [moving * windAt(x + w / 2, time) * much * h, y + h, h, w] : CALM
            }
            /** A point of light on the screen, as the sparks are drawn */
            const point = ([X, Y], size, bright, color) => [
                (X / width) * 2 - 1,
                1 - (Y / height) * 2,
                Math.max(3 * scale, size * scale),
                bright,
                ...color,
                ...POINT,
            ]
            const fliesOf = (shore) =>
                groups[shore] && moving
                    ? fireflies(12, FLIES[shore], time + (shore === "shore-left" ? 0 : 50)).flatMap(
                          ({ x, y, bright, size, near }) => {
                              const [X, Y, s] = pointOf(shore, x, y, mix(300, 560, near))
                              return point([X, Y], 84 * size * s, bright * moving, GREEN)
                          },
                      )
                    : []
            const dustOf = () => {
                if (!moving || !groups.hole) return []
                const [holeX, holeY] = pointOf("hole", HOLE.x, HOLE.y + 60, 10.4)
                const [left, level, s] = pointOf("lake", 1000, 1130, 60)
                const [right] = pointOf("lake", 2850, 1130, 60)
                // The stronger the fire, the more of it goes up
                return dust(
                    Math.round(14 + 20 * fed),
                    [left / s, right / s, level / s],
                    [holeX / s, holeY / s],
                    time,
                ).flatMap(({ x, y, bright, size }) =>
                    point([x * s, y * s], 22 * size * s, bright * 0.75 * moving, [0.62, 0.86, 1]),
                )
            }
            const trail = ({ head, tail, bright }) =>
                Array.from({ length: 70 }, (_, i) => {
                    const left = 1 - i / 70
                    const [X, Y, s] = pointOf("sky", mix(tail[0], head[0], left), mix(tail[1], head[1], left), 10.4)
                    return point(
                        [X, Y],
                        (i ? 6 + 12 * left : 40) * s,
                        bright * (i ? 0.5 * left ** 1.5 : 1),
                        [0.8, 0.93, 1],
                    )
                }).flat()
            // The more the hole drinks, the more the eye rests on the water, and the rest goes out of focus
            const focus = moving * clamp(lake.state.flow, 0, 1)
            for (const layer of layers) {
                const { id, group, box, boxes, pictures, blend, opacity, g, role, room } = layer
                const sheet = layer.front ? front : back
                if (id === "sky-disk-light") {
                    // The hole lies between the air around it and its own light
                    const place = placeOf("hole", moved(SKY_MOVES))
                    sheet.disk(place, turn, 0.06 + 0.42 * Math.min(1, heat / 2.6) + 0.5 * shine, focus)
                    sheet.inside(place, down, focus)
                    sheet.sparks(
                        orbits.flatMap(({ x, y, size, bright, color }) => {
                            const [X, Y, s] = pointOf("hole", HOLE.x + x * HOLE.wide, HOLE.y + y * HOLE.wide, 10.4)
                            return [
                                (X / width) * 2 - 1,
                                1 - (Y / height) * 2,
                                size * s * scale,
                                bright,
                                ...color,
                                ...POINT,
                            ]
                        }),
                    )
                }
                // What burns lies between the stones of the ring. Wood in the air passes in front of the bench and the stack
                if (id === "ring-left") for (const log of logs) if (log.inside) layLog(log, back)
                if (id === "leaves-left") for (const log of logs) if (!log.inside) layLog(log, front)
                if (!groups[group]) continue
                if (role === "lake") {
                    // The hole may hang nearer or further away than in the painting
                    const inner = multiply(screenOf(group), moved(g))
                    const [x, y] = pointOf("hole", HOLE.x + MOUTH[0], HOLE.y + MOUTH[1], 10.4)
                    const end = [(x - inner[4]) / inner[0], (y - inner[5]) / inner[3]]
                    // What swirls in it has its middle a little to the right, see INSIDE
                    const [X, Y, S] = pointOf("hole", HOLE.x + 9, HOLE.y, 10.4)
                    const [wide, tall] = [(170 * S) / inner[0], (170 * S) / inner[3]]
                    const hole = [(X - inner[4]) / inner[0], (Y - inner[5]) / inner[3], wide, tall]
                    sheet.water({
                        place: placeOf(group, moved(g)),
                        box,
                        room,
                        foot: [...FOOT, Math.min(640, (FOOT[1] - end[1]) / 0.55)],
                        end,
                        hole,
                        time,
                        awake: moving,
                        light: dawn,
                        fire: fed,
                        state: lake.state,
                    })
                    continue
                }
                if (role === "light") {
                    // Its box grows with the fire, so each step is laid on its own
                    for (const [step, share] of [
                        [light.low, 1 - light.share],
                        [light.high, light.share],
                    ])
                        if (boxes[step])
                            sheet.lay(
                                pictures[step].map((name, i, { length }) => [
                                    name,
                                    length < 2 ? 1 : i ? sway : 1 - sway,
                                ]),
                                { place: placeOf(group, moved(g)), box: boxes[step], blend, strength: opacity * share },
                            )
                    continue
                }
                if (role === "flames") {
                    sheet.lay(flame.name, {
                        place: placeOf(group, multiply(moved(g), around(layer.foot, turned(0, flame.scale)))),
                        box: boxes[flame.size],
                    })
                    continue
                }
                // The mist drifts
                let inner = moved(
                    g,
                    id === "air-far"
                        ? 46 * moving * Math.sin(time / 9)
                        : id === "air-near"
                          ? -60 * moving * Math.sin(time / 12)
                          : 0,
                )
                let strength = opacity
                // The stack throws the shadow of the pieces that lie there, whatever the fire does
                if (layer.left) strength *= Math.max(0, 1 - Math.abs(shade - layer.left))
                else if (role === "shadow" && (group === "robot" || group === "conductor")) {
                    // Who is drawn small stands further back, beside the fire, and there the shadow leads to the side
                    const flat = clamp(1 - (1 - groups[group][0]) * 1.9, 0.45, 1)
                    inner = multiply(inner, around([group === "robot" ? 2700 : 1154, 1585], [1, 0, 0, flat]))
                }
                if (/steam|smoke/.test(id)) strength *= 1 + moving * (0.3 * Math.sin(time / 1.4) - 0.2)
                if (layer.wood) {
                    if (layer.wood > left) continue
                    const lift = lifts[layer.wood - 1]
                    const shake = layer.wood === left ? wiggle : 0
                    if (lift > 0.002 || shake)
                        inner = multiply(
                            inner,
                            multiply(
                                [1, 0, 0, 1, -6 * lift, -18 * lift - Math.abs(shake) * 4],
                                around(
                                    seen(...scene.wood[layer.wood - 1]),
                                    turned(((-4 * lift + shake) * Math.PI) / 180),
                                ),
                            ),
                        )
                }
                // The fed hole lights the sky, and a little of all that is under it. Shade stays shade
                let bright = dawn * 0.35
                if (group === "rim" || group === "bloom" || blend === "multiply" || role === "shadow") bright = 0
                else if (id === "sky-twinkle") {
                    // The near stars breathe
                    strength = moving * (0.32 + 0.3 * Math.sin(time / 1.9)) + 0.2 * (1 - moving)
                    bright = dawn
                } else if (group === "sky" || group === "planet" || group === "moon") bright = dawn
                else if (group === "horizon") bright = dawn * 0.4
                else if (group === "hole") bright = dawn * 0.3
                // The last shade lies over the whole screen, as the layout says
                const rimmed = group === "rim"
                sheet.lay(pictures ? statesOf(pictures, light, sway) : id, {
                    place: rimmed ? onRim : placeOf(group, inner),
                    box: rimmed ? [0, 0, 3840, 2160] : box,
                    room: rimmed ? NO_ROOM : room,
                    blend,
                    strength,
                    light: bright,
                    wind: windOn(layer),
                    time,
                })
                if (id === "sky-twinkle") {
                    const star = moving > 0.99 && shootingStar(time)
                    if (star) back.sparks(trail(star))
                }
                // The fireflies of a shore are between its reeds and who sits there
                if (id === "reeds-right") for (const shore of Object.keys(FLIES)) back.sparks(fliesOf(shore))
                if (id === "rock-right-small") back.sparks(dustOf())
                if (id === "over-smoke")
                    sheet.sparks(
                        sparks.flatMap(({ x, y, size, bright: shines, color, aim, share, bend, paint = POINT }) => {
                            let [X, Y, s] = pointOf("fire", x, y, 475)
                            if (aim) {
                                // On its way from the fire to its place at the hole
                                const [toX, toY] = pointOf(
                                    "hole",
                                    HOLE.x + aim[0] * HOLE.wide,
                                    HOLE.y + aim[1] * HOLE.wide,
                                    10.4,
                                )
                                const side = Math.sin(share * Math.PI) * bend * (toY - Y)
                                X += (toX - X) * share + side
                                Y += (toY - Y) * share
                            }
                            return [
                                (X / width) * 2 - 1,
                                1 - (Y / height) * 2,
                                Math.max(3 * scale, size * s * scale),
                                shines,
                                ...color,
                                ...paint,
                            ]
                        }),
                    )
            }
            return true
        },
    }
}
export { scene }
