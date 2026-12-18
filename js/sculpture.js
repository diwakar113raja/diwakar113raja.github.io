(() => {
  const canvas = document.querySelector('#sculpture');
  const gl = canvas.getContext('webgl', {antialias:true, alpha:true});
  if (!gl) return;
  const program = gl.createProgram();
  function shader(type, source) {
    const part = gl.createShader(type);
    gl.shaderSource(part, source);
    gl.compileShader(part);
    if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part));
    gl.attachShader(program, part);
  }
  shader(gl.VERTEX_SHADER, `
    attribute vec2 uv;
    uniform vec2 angle;
    varying float occ;
    varying vec3 normal, pos;
    vec3 curve(float t){
      return vec3(sin(t)+2.*sin(2.*t), cos(t)-2.*cos(2.*t),-sin(3.*t));
    }
    mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    vec3 turn(vec3 v){
      v.xy=rot(-.42)*v.xy;
      v.yz=rot(angle.y)*v.yz;
      v.xz=rot(angle.x)*v.xz;
      return v;
    }
    void main(){
      float t=uv.x;
      vec3 tangent=normalize(curve(t+.001)-curve(t-.001));
      vec3 axis=normalize(cross(tangent,vec3(0,0,1)));
      normal=axis*cos(uv.y)+cross(axis,tangent)*sin(uv.y);
      pos=curve(t)+normal*.84;
      occ=0.;
      for(int i=0;i<32;i++){
        float t=float(i)*.19634954;
        vec3 d=curve(t)-pos;
        float r=length(d);
        occ+=max(0.,dot(normal,d)/r+.22)*.32/(r*r);
      }
      vec3 v=turn(pos);
      gl_Position=vec4(v.xy/4.05, -v.z*.16,1.);
    }`);
  shader(gl.FRAGMENT_SHADER, `
    precision highp float;
    uniform vec2 light;
    uniform float finish;
    varying float occ;
    varying vec3 normal,pos;
    uniform vec2 angle;
    mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    void main(){
      vec3 n=normalize(normal);
      n.xy=rot(-.42)*n.xy;
      n.yz=rot(angle.y)*n.yz;
      n.xz=rot(angle.x)*n.xz;
      vec3 ref=reflect(vec3(0,0,-1),n);
      ref.xz=rot(light.x)*ref.xz;
      ref.yz=rot(light.y)*ref.yz;
      float h=ref.y+.28*ref.x+.18*sin(ref.z*4.+pos.x);
      vec3 color=mix(vec3(.20,.055,.68),vec3(.68,.62,1.),smoothstep(-.7,.68,h));
      color=mix(color,vec3(.09,.025,.31),exp(-abs(h+.31)*7.));
      color=mix(color,vec3(.29,.81,1.),smoothstep(.24,.93,-ref.x)*.82);
      color=mix(color,vec3(1.,.56,.91),smoothstep(.35,.98,ref.x)*.8);
      color+=vec3(.48,.43,.37)*smoothstep(.38,.46,h)*(1.-smoothstep(.5,.86,h));
      color+=vec3(.9)*exp(-abs(h+.46)*65.);
      color+=vec3(.65,.53,.48)*pow(max(0.,dot(ref,normalize(vec3(-.7,.3,.6)))),22.);
      color+=vec3(.55,.4,.63)*pow(1.-abs(n.z),3.);
      float l=dot(color,vec3(.31,.48,.21));
      if(finish>1.5) color=vec3(.91,.96,1.)*smoothstep(.06,.89,l)+.11*color;
      else if(finish>.5) color=mix(vec3(.33,.045,.008),vec3(1.,.57,.08),smoothstep(.08,.68,l))
        +vec3(.34,.43,.83)*smoothstep(.64,1.,l);
      gl_FragColor=vec4(color*exp(-occ*.85),1.);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const vertices=[], indices=[];
  for(let i=0;i<=320;i++){
    for(let j=0;j<=96;j++){
      vertices.push(i*Math.PI/160,j*Math.PI/48);
      const k=i*97+j;
      if(i && j) indices.push(k-98,k-97,k,k,k-1,k-98);
    }
  }
  function buffer(target,data){
    gl.bindBuffer(target,gl.createBuffer());
    gl.bufferData(target,data,gl.STATIC_DRAW);
  }
  buffer(gl.ARRAY_BUFFER,new Float32Array(vertices));
  buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices));
  const uv=gl.getAttribLocation(program,'uv');
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);
  gl.enable(gl.DEPTH_TEST);
  const angle=gl.getUniformLocation(program,'angle');
  const light = gl.getUniformLocation(program,'light');
  const finish = gl.getUniformLocation(program,'finish');
  const art = canvas.parentElement;
  const swatches = [...art.querySelectorAll('.finishes button')];
  let lightX=0, lightY=0, aimX=0, aimY=0;
  swatches.forEach((button,index) => button.onclick = () => {
    swatches.forEach(item => item.setAttribute('aria-pressed',item === button));
    gl.uniform1f(finish,index);
    art.dataset.finish = index;
    render();
  });
  canvas.addEventListener('pointermove', event => {
    if (drag || !playing || reduced.matches) return;
    const box = canvas.getBoundingClientRect();
    aimX = (event.clientX-box.left)/box.width-.5;
    aimY = (event.clientY-box.top)/box.height-.5;
  });
  canvas.addEventListener('pointerleave', () => { aimX=aimY=0; });
  let x=.18,y=-.22,drag,frame;
  function render(){
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(angle,x,y);
    gl.uniform2f(light,lightX,lightY);
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
  }
  const motion = document.querySelector('#motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let playing = !reduced.matches, visible = false, last = 0, phase = 0;
  function tick(now) {
    frame = 0;
    if (!playing || !visible || document.hidden || gl.isContextLost()) return;
    frame = requestAnimationFrame(tick);
    if (now - last < 1000 / 30) return;
    const dt = Math.min(now - last, 64) / 1000;
    last = now;
    lightX += (aimX + .22*Math.sin(phase*1.8) - lightX)*.16;
    lightY += (aimY + .15*Math.cos(phase*2) - lightY)*.16;
    x += .78 * (Math.sin(phase + dt) - Math.sin(phase));
    y += .45 * (Math.sin((phase + dt) * 1.4) - Math.sin(phase * 1.4));
    phase += dt;
    render();
  }
  function syncMotion() {
    cancelAnimationFrame(frame);
    frame = 0;
    art.classList.toggle('spinning', playing && visible && !document.hidden);
    motion.textContent = playing ? 'Pause' : 'Play';
    motion.setAttribute('aria-label', motion.textContent + ' rotation');
    if (visible && playing && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function pause() {
    playing = false;
    syncMotion();
  }
  motion.onclick = () => { playing = !playing; syncMotion(); };
  reduced.addEventListener('change', () => { playing = !reduced.matches; syncMotion(); });
  document.addEventListener('visibilitychange', syncMotion);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  }).observe(canvas);
  syncMotion();
  render();
  canvas.parentElement.classList.add('ready');
  canvas.addEventListener('webglcontextlost',()=>canvas.parentElement.classList.remove('ready'));
  canvas.onpointerdown=e=>{
    pause();
    canvas.setPointerCapture(e.pointerId);
    drag=[e.clientX,e.clientY,x,y];
  };
  canvas.onlostpointercapture=()=>drag=null;
  canvas.onpointermove=e=>{
    if(!drag) return;
    x=drag[2]+(e.clientX-drag[0])*.009;
    y=drag[3]+(e.clientY-drag[1])*.009;
    if(!frame) frame=requestAnimationFrame(() => { frame = 0; render(); });
  };
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key)) return;
    e.preventDefault();
    pause();
    if(e.key==='Home'){x=.18;y=-.22;lightX=lightY=aimX=aimY=phase=0;}
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight') x+=e.key==='ArrowLeft'?-.15:.15;
    else y+=e.key==='ArrowUp'?-.15:.15;
    render();
  };
})();

