import * as T from 'three'

// Render the runner separately so the long exposure only affects the street.
export function makeWide(renderer,scene,camera,rig,rt,flat,uniforms) {
  const heroRT=new T.WebGLRenderTarget(256,256,{samples:4})
  const heroCam=camera.clone()
  rig.traverse(o=>o.layers.enable(1))
  heroCam.layers.set(1)
  const ink=new T.ShaderMaterial({
    side:T.DoubleSide,vertexColors:true,
    vertexShader:`
      varying vec3 c,n;
      void main(){
        c=color;
        n=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 c,n;
      void main(){
        vec3 N=normalize(n);
        float rim=pow(1.-abs(N.z),1.55);
        float k=dot(N,normalize(vec3(.6,.8,-.1)))*.5+.5;
        vec3 col=vec3(.01,.12,.26)+vec3(.03,.66,.72)*k;
        col+=rim*vec3(.22,.92,1.1)+c.r*vec3(.04,.38,.45);
        col+=vec3(.82,.13,.52)*pow(max(0.,-N.x),4.);
        if(c.g>.77)col=vec3(1.);
        gl_FragColor=vec4(col,1.);
      }`
  })
  const center=new T.Vector2(), coord=new T.Vector3()
  const plane=new T.Scene()
  const resolution=new T.Vector2()
  const strength={value:1},flowTime={value:0}
  plane.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{...uniforms,center:{value:center},hero:{value:heroRT.texture},resolution:{value:resolution},strength,flowTime},
    vertexShader:'varying vec2 st;void main(){st=uv; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:fragment
  })))
  return (z,amount,seconds)=>{
    strength.value=amount
    flowTime.value=seconds
    resolution.set(rt.width,rt.height)
    coord.set(0,.93,z).project(camera)
    center.set(coord.x*.5+.5,coord.y*.5+.5)
    const w=camera.aspect
    heroCam.position.copy(camera.position)
    heroCam.quaternion.copy(camera.quaternion)
    heroCam.fov=camera.fov
    heroCam.setViewOffset(w,1,w*center.x-.11,1-center.y-.11,.22,.22)
    scene.overrideMaterial=ink
    renderer.setClearColor(0,0)
    renderer.setRenderTarget(heroRT)
    renderer.render(scene,heroCam)
    scene.overrideMaterial=null
    renderer.setClearColor(0,1)
    rig.visible=false
    renderer.setRenderTarget(rt)
    renderer.render(scene,camera)
    rig.visible=true
    renderer.setRenderTarget(null)
    renderer.render(plane,flat)
  }
}

const fragment=`
varying vec2 st;
uniform sampler2D colorMap,depthMap,hero;
uniform vec2 center,focus,resolution;
uniform float time,aspect,strength,burst,flowTime,lightShot,pulseAge;
float hash(float v){
  v=fract(v*.1031);v*=v+33.33;v*=v+v;
  return fract(v);
}
float noise(vec2 p){
  vec2 f=fract(p);f=f*f*(3.-2.*f);
  float a=dot(floor(p),vec2(1.,173.));
  return mix(mix(hash(a),hash(a+1.),f.x),mix(hash(a+173.),hash(a+174.),f.x),f.y);
}
float bell(float n){return exp(-n*n);}
vec3 cyan=vec3(.16,.9,1.);
vec3 pink=vec3(1.,.086,.54);
vec3 blue=vec3(.32,.55,1.);

// Sparse, tapered glints. Use angular coordinates to retain one vanishing point.
vec3 glints(float angle,float rad,float count,float cycle){
  float sector=(angle+.5)*count;
  float k=floor(sector)+cycle;
  float seed=hash(k),v=hash(k+137.);
  float u=fract(flowTime*(.68+seed*.76)+v);
  float id=floor(flowTime*(.68+seed*.76)+v);
  float phase=hash(k+id*17.);
  float offset=.12+.76*hash(k*3.+id*73.);
  float b=abs(fract(sector)-offset);
  float h=.085+.97*pow(u,2.35);
  float a=(rad-h)/(.035+h*(.12+.31*phase));
  float envelope=smoothstep(-1.,.1,a)*(1.-smoothstep(.1,.31,a))*smoothstep(.18,.46,u)*(1.-smoothstep(.87,1.,u));
  float width=.008+.017*phase;
  vec3 c=seed<.60?cyan:seed<.82?pink:blue;
  return c*envelope*(.24+phase*.8)*(bell(b/width)+.14*bell(b/(width*5.)));
}
vec3 trail(vec2 p,float bend){
  float dy=-p.y+.003;
  if(dy<0.)return vec3(0.);
  float u=dy/.44;
  float spread=.013+.216*dy;
  float x=p.x-bend*dy-.009*sin(7.*u+time*2.)*u;
  if(abs(x)>spread*3.8)return vec3(0.);
  vec3 light=vec3(0.);
  for(int i=0;i<8;i++){
    float k=float(i), f=hash(k+5.);
    float s=(k-3.5)*.295;
    float curve=(.062+.095*f)*sin(6.*u+time*(2.+f)+k*4.);
    float d=x/spread-s-curve;
    float width=(.03+.059*f)*(.78+.22*cos(18.*u-27.*flowTime+k));
    float a=.49+.37*noise(vec2(11.*u-flowTime*9.,k+7.));
    if(i==0||i==7||i==3)a*=.48;
    vec3 c=(i==1||i==4||i==5||i==7)?cyan:pink;
    light+=a*(c*(.87*bell(d/width)+.29*bell(d/(width*3.2)))+vec3(.72,.83,1.)*bell(d/(width*.47)));
    float spark=fract(flowTime*(1.3+f)+f*7.)*1.3;
    light+=c*bell(d/.096)*bell((u-spark)/.046)*.84;
  }
  light+=vec3(.25,.028,.20)*bell(x/spread*.80);
  return light*smoothstep(.0,.054,dy);
}

void main(){
  vec2 ratio=vec2(aspect,1.);
  vec2 delta=st-focus, p=delta*ratio;
  float r=length(p),theta=atan(p.y,p.x);
  float a=theta/6.283185;
  float edge=smoothstep(.055,.5,r);
  float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.0058388))));
  float angular=noise(vec2(theta*48.,log(.08+r)*2.-flowTime*2.));
  float field=noise(vec2(theta*6.,log(.12+r)-flowTime*.75));
  float wave=0.;
  if(pulseAge>0.&&pulseAge<.56){
    float peak=pulseAge*2.05;
    wave=bell((mix(r,abs(p.x)+abs(p.y)*.28,lightShot)-peak-.046*field)/(.017+peak*.025))*(1.-smoothstep(.29,.56,pulseAge));
  }
  vec2 uv=focus+delta*(1.-strength*(.135*edge+.115*wave+.049*(angular-.5)*edge));
  float span=strength*(.075+.36*edge+.11*burst)*smoothstep(.022,.16,r);
  vec3 sum=vec3(0.);
  float openSky=0., light=0.;
  for(int i=0;i<16;i++){
    float f=(float(i)+seed)/16.;
    vec2 q=uv-delta*span*(f-.22);
    vec3 c=texture2D(colorMap,q).rgb;
    float bg=step(.999997,texture2D(depthMap,q).x);
    openSky+=bg;
    sum+=c;
    light+=smoothstep(.78,1.,max(c.g,c.b))*(1.-bg);
  }
  openSky/=16.;sum/=16.;light/=16.;
  sum=mix(sum,texture2D(colorMap,uv).rgb,.17+.09*field);
  float y=dot(sum,vec3(.26,.57,.17));
  vec3 town=vec3(.018,.032,.097)+pow(y,2.)*vec3(.50,.76,1.06);
  town+=vec3(.21,.175,.31)*(sum-vec3(y));
  town+=vec3(.35,.72,1.)*pow(light,1.6);
  town+=vec3(.09,.14,.20)*exp(-11.*r);
  float clouds=field*.51+.26*angular+.23*noise(vec2(theta*14.+2.,log(r+.1)*3.-flowTime*1.8));
  float seam=1.-smoothstep(.06,.94,abs(theta-1.58+.22*(clouds-.5)));
  vec3 sky=mix(vec3(.07,.14,.25),vec3(.33,.51,.74),clouds);
  sky=mix(sky,vec3(.02,.012,.069),seam*seam*(.68+clouds*.55));
  sky+=vec3(.14,.23,.34)*exp(-7.*r);
  float overhead=smoothstep(.07,.36,p.y+field*.082-.05);
  vec3 col=mix(town,sky,max(openSky,overhead*.81));
  col*=1.+strength*edge*((angular-.5)*.38+(field-.5)*.21);
  col+=edge*max(0.,angular-.59)*vec3(.09,.12,.23);
  col*=1.-.36*smoothstep(.25,.98,length((st-.5)*vec2(1.2,1.)));

  col+=(mix(blue,cyan,lightShot)*wave*.33+burst*.074)*strength;

  vec2 h=(st-center)*ratio;
  float bend=(center.x-focus.x)*aspect/max(.045,focus.y-center.y);
  col+=strength*trail(h,bend);
  col+=cyan*strength*.16*exp(-length(h*vec2(1.6,1.))*22.);
  vec2 uvH=.5+h/.22;
  if(max(abs(h.x),abs(h.y))<.108){
    vec4 heroColor=texture2D(hero,uvH);
    float halo=0.;
    for(int j=0;j<10;j++){
      float angle=float(j)*2.399963;
      vec2 dir=vec2(cos(angle),sin(angle));
      halo+=texture2D(hero,uvH+dir*(.01+.006*float(j))).a;
    }
    col+=cyan*halo*.052*strength;
    col=col*(1.-heroColor.a)+heroColor.rgb*(1.07+.20*strength);
  }
  vec3 sparks=glints(a,r,39.,16.);
  col+=sparks*1.36*strength;
  gl_FragColor=vec4(col,1.);
}`
