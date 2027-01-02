// What is seen inside a black hole, for the large one over the lake and the small one in the conductor's glass: arcs of light, stars and a few
// orange sparks that all wind inward on the same spirals, the faster the nearer to the middle.
// Nothing is a picture that fades over into another. Every point has two places that hold for good: which spiral it lies on, and how long
// something on that spiral still takes to the middle. What falls in only moves along the second one, so it can go on forever

export const SWIRL = `
float swirlHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// p: the place in the ball, 1 at its edge. fallen: how far everything has come, always growing. px: the size of a pixel there. depth: how far the
// deep of it is out of focus, 0 to 1
vec3 swirl(vec2 p,float fallen,float px,float depth){
  // The funnel is seen a little from the side
  p=mat2(.97,.243,-.243,.97)*p;p.y*=1.16;
  float r=max(length(p),.004),u=log(r),wind=1.5/sqrt(r),q=sqrt(1.+wind*wind);
  float spiral=(atan(p.y,p.x)-3./sqrt(r))/6.2831853;
  float way=u+fallen;
  float blur=depth*.05*smoothstep(.95,.35,r)*smoothstep(.10,.34,r);
  vec3 color=mix(vec3(.030,.028,.105),vec3(.075,.085,.315),smoothstep(.12,1.,r));
  float there=smoothstep(.09,.34,r)*smoothstep(1.04,.84,r);
  // Arcs first, then two kinds of stars
  for(int kind=0;kind<3;kind++){
    // A small hole has no room for the smallest ones, and a tiny one only for the arcs
    if((kind==2&&px>.018)||(kind==1&&px>.042))break;
    float many=kind==0?5.:kind==1?(px>.018?6.:11.):17.,each=kind==0?.95:kind==1?.40:.27;
    float lane=spiral*many+float(kind)*.37,row=way/each+float(kind)*.5;
    for(int k=0;k<2;k++){
      // A tail can reach into the next cell
      vec2 at=vec2(mod(floor(lane),many),floor(row)-float(k));
      float a=swirlHash(at+float(kind)*19.7),b=swirlHash(at*1.7+41.3+float(kind)),c=swirlHash(at*2.3+7.9);
      float du=(fract(row)+float(k)-(.16+.5*b))*each;
      float ds=(fract(lane)-(.24+.52*a))/many*6.2831853;
      // From places on the spirals back to lengths in the picture
      vec2 d=r*vec2(du,ds-wind*du);
      float along=dot(d,vec2(-1.,wind))/q,across=abs(dot(d,vec2(wind,1.))/q);
      if(kind==0){
        float share=clamp(du/(each*.92),0.,1.);
        float wide=max((.010+.026*c)*sin(3.14159*pow(share,.7))*(.35+.65*r),px*.8);
        float arc=smoothstep(wide+px+blur,wide-px*.3-blur,across)*min(1.,1.6*wide/(wide+blur))*step(0.,du)*step(du,each*.92)*smoothstep(0.,.12,share)*smoothstep(1.,.7,share);
        vec3 tone=c<.4?vec3(.27,.66,.88):c<.75?vec3(.22,.42,.84):vec3(.42,.28,.80);
        color=mix(color,tone,arc*there*(.60+.4*a)*step(.22,b));
      }else{
        float size=max((kind==1?.015:.008)*(.55+.9*c)*(.45+.55*r),px*.75);
        // Out of focus a star is a disk of light, as a lens draws it
        float disk_=size+blur*(kind==1?.62:.36),lens=blur/(blur+size),from=length(vec2(along,across));
        float head=mix(smoothstep(size+px*.6,size*.35,from),smoothstep(disk_+px*.6,disk_*.55,from)*.5,lens);
        float tail=step(0.,du)*exp(-du*(kind==1?15.:24.))*smoothstep(size*.8+px*.5+blur*.5,0.,across)*.55*(1.-.8*lens);
        bool warm=kind==1&&a>.66;
        vec3 tone=warm?vec3(1.,.60,.27):mix(vec3(.72,.86,1.),vec3(1.),a);
        color+=tone*max(head,tail)*there*step(.30,b)*(warm?1.:.9)*(px>.018?.75:1.);
      }
    }
  }
  return min(color,vec3(1.));
}
`
