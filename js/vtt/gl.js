/* Отрисовка карты на видеокарте (WebGL2). Порядок кадра:
     1. сцена: фон, карта, сетка, створки дверей, фишки            → текстура A
     2. свет: многоугольники источников с затуханием               → текстура L (вполовину размера)
     3. обзор фишек: видно, тёмное зрение, слепое зрение           → текстура V (вполовину)
     4. завесы: тьма и туман, сквозь которые не видно              → текстура D, только если они есть
     5. сборка: небо, цветной свет, разведанное, туман             → экран
   Если темноты и тумана нет, шаги 2–5 пропускаются. Кадр рисуется, только когда что-то поменялось. */
'use strict';
VT.GL = class {
  constructor(cv) {
    this.cv = cv; this.tex = new Map(); this.W = this.H = 1; this.dpr = 1; this.ok = false;
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false; });
    cv.addEventListener('webglcontextrestored', () => { this.tex.clear(); this.fb = {}; this.init(); VT.emit('gl'); });
    this.init();
  }
  init() {
    const gl = this.gl = this.cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return;
    this.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic'); this.fb = {};
    // свет складываем в буфере с запасом по яркости: иначе там, где сошлись два факела, цвет уходит в зелень
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const Q = `#version 300 es
      layout(location=0) in vec2 p; uniform mat3 uM; uniform vec3 uCam; uniform vec2 uView; uniform vec4 uUV; out vec2 uv; out vec2 wp; out vec2 un;
      void main(){ un=p; uv=uUV.xy+p*uUV.zw; wp=(uM*vec3(p,1.)).xy; vec2 c=(wp-uCam.xy)*uCam.z*2./uView; gl_Position=vec4(c.x,-c.y,0.,1.); }`;
    const F = `#version 300 es
      layout(location=0) in vec2 p; out vec2 uv; void main(){ uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;
    const PV = `#version 300 es
      layout(location=0) in vec2 p; uniform vec3 uCam; uniform vec2 uView; out vec2 wp;
      void main(){ wp=p; vec2 c=(p-uCam.xy)*uCam.z*2./uView; gl_Position=vec4(c.x,-c.y,0.,1.); }`;
    const H = `#version 300 es
      precision highp float; precision highp int; out vec4 o;`;
    const NOISE = `
      float h1(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }`;
    this.par = gl.getExtension('KHR_parallel_shader_compile'); this.done = false;
    this.pr = {
      sprite: this.prog(Q, H + `in vec2 uv; in vec2 un; uniform sampler2D uTex; uniform float uA,uGray,uLit; uniform vec4 uTint;
        void main(){ vec4 c=texture(uTex,uv); c.rgb=mix(c.rgb,vec3(dot(c.rgb,vec3(.3,.59,.11))),uGray)*uLit; c.rgb=mix(c.rgb,uTint.rgb*c.a,uTint.a); o=c*uA; }`),
      fill: this.prog(Q, H + `in vec2 un; uniform vec4 uC; void main(){ o=vec4(uC.rgb*uC.a,uC.a); }`),
      grid: this.prog(Q, H + `in vec2 wp; uniform vec4 uG; uniform vec4 uC; uniform float uW,uZ; uniform int uT;
        float hd(vec2 p){ p=abs(p); return max(dot(p,vec2(.5,.8660254)),p.x); }
        void main(){ vec2 g=(wp-uG.xy)/uG.z; float px=1./(uG.z*uZ), d;
          if(uT==0){ vec2 f=abs(fract(g-.5)-.5); d=min(f.x,f.y); }
          else { vec2 q=uT==1?g-vec2(.5,.57735):(g-vec2(.57735,.5)).yx; const vec2 r=vec2(1.,1.7320508),h=r*.5; vec2 a=mod(q+h,r)-h,b=mod(q,r)-h; d=.5-hd(dot(a,a)<dot(b,b)?a:b); }
          float w=uW*.5*px, a=1.-smoothstep(w,w+px*1.1,d); a*=uC.a*smoothstep(5.,16.,uG.z*uZ); o=vec4(uC.rgb*a,a); }`),
      token: this.prog(Q, H + `in vec2 un; uniform sampler2D uTex; uniform vec4 uRing; uniform float uA,uGray,uPx,uLift,uSel,uTime,uTurn,uHurt,uRot; uniform vec3 uAcc; uniform int uSh; uniform sampler2D uL; uniform vec2 uScr; uniform vec3 uSky; uniform float uDark,uMin,uDv; uniform int uLt;
        vec4 over(vec4 b,vec4 a){ return a+b*(1.-a.a); }
        void main(){ vec2 q=(un-.5)*1.6; float r=length(q), aa=uPx; vec4 c=vec4(0.);
          float cs=cos(uRot),sn=sin(uRot); mat2 R=mat2(cs,-sn,sn,cs);
          vec2 so=vec2(.018,.04)+vec2(.05,.10)*uLift;
          if(uSh==1){ vec2 t=R*(q-so)+.5; if(all(greaterThan(t,vec2(0.)))&&all(lessThan(t,vec2(1.)))){ float a=textureLod(uTex,t,2.5).a*(.5-.2*uLift); c=vec4(0.,0.,0.,a); }
            if(uSel>0.){ float g=(1.-smoothstep(.50,.62,r))*smoothstep(.40,.52,r)*uSel; c=over(c,vec4(uAcc*g,g)*.75); }
            vec2 u=R*q+.5; if(all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.)))) c=over(c,texture(uTex,u)); }
          else { float s=length(q-so); c=vec4(0.,0.,0.,(1.-smoothstep(.40,.56+.12*uLift,s))*(.62-.22*uLift));
            float w=max(.052,aa*2.6), ri=.5-w;
            if(uSel>0.){ float g=(1.-smoothstep(.5,.5+max(.10,aa*6.),r))*uSel; c=over(c,vec4(uAcc*g,g)*.8); }
            if(uTurn>0.){ float an=atan(q.y,q.x)+uTime*.6; float seg=smoothstep(.0,.12,abs(fract(an*6./6.2831853)-.5)-.16); float b=smoothstep(.53,.53+aa,r)*(1.-smoothstep(.575,.575+aa,r)); c=over(c,vec4(uAcc,1.)*b*seg*uTurn); }
            float disc=1.-smoothstep(ri+aa*.3,ri+aa*1.3,r); vec2 u=R*q/(2.*ri)+.5; vec4 im=texture(uTex,u); im=vec4(.07,.065,.06,1.)*(1.-im.a)+im; im.rgb*=1.-.35*smoothstep(ri*.72,ri,r);
            float ring=(1.-smoothstep(.5-aa,.5,r))*(1.-disc);
            float sh=.80+.42*dot(normalize(q+1e-5),vec2(-.45,-.80)); vec3 rc=uRing.rgb*sh; float ed=smoothstep(0.,aa*1.4,abs(r-ri)-aa*.2)*smoothstep(0.,aa*1.4,.5-r-aa*.2); rc*=.45+.55*ed;
            c=over(c,im*disc); c=over(c,vec4(rc,1.)*ring*uRing.a); }
          c.rgb=mix(c.rgb,vec3(dot(c.rgb,vec3(.3,.59,.11)))*.8,uGray); c.rgb=mix(c.rgb,vec3(.95,.12,.10)*c.a,uHurt*.65);
          if(uLt==1){ vec4 L=texture(uL,gl_FragCoord.xy/uScr); vec3 k=uSky+min(L.rgb,vec3(1.3))*(.08+1.08*uDark); k*=min(1.,1.1/max(k.r,max(k.g,k.b))); k=max(k,vec3(uMin)); float g=dot(c.rgb,vec3(.3,.59,.11)); c.rgb=mix(c.rgb*k,mix(vec3(g),c.rgb,.28)*vec3(.74,.82,.92),uDv); }
          o=c*uA; }`),
      light: this.prog(PV, H + `in vec2 wp; uniform vec4 uL,uCn; uniform vec3 uC; uniform float uTime,uSeed,uP,uK; uniform int uAn;` + NOISE + `
        void main(){ vec2 d=wp-uL.xy; float r=length(d), b=uL.z, m=uL.w, f=1.;
          if(uAn==1){ float n=vn(vec2(uTime*2.3+uSeed,uSeed)); float n2=vn(vec2(uTime*7.1,uSeed*3.)); f=.90+.13*n+.05*n2; m*=.965+.05*n; b*=.93+.10*n; }
          else if(uAn==2){ float s=.5+.5*sin(uTime*1.7+uSeed); f=.78+.26*s; m*=.95+.05*s; }
          else if(uAn==3){ float a=atan(d.y,d.x); f=.82+.30*vn(vec2(a*2.2+uTime*.5+uSeed,r*.012-uTime*.7)); }
          else if(uAn==4){ float n=vn(vec2(uTime*1.1+uSeed,uSeed*2.)); f=.94+.10*n; m*=.985+.03*n; }
          else if(uAn==5){ float n=vn(vec2(uTime*1.3+uSeed,uSeed)), q=vn(vec2(uTime*17.+uSeed,3.)); f=n>.62?.25+.6*q:.92+.12*q; }
          else if(uAn==6){ f=.80+.28*sin(r/max(m,1.)*15.-uTime*2.6+uSeed); }
          float B=b>0.?1.-smoothstep(b*.82,b*1.12+1.,r):0., D=1.-smoothstep(m*.72,m,r), l=(.52*D+.48*B)*f; l*=1.-.16*r/max(m,1.);
          float core=exp(-r*r/(uK*uK))*(.7+.3*f);
          if(uCn.z>-1.){ float c=dot(d/max(r,1e-4),uCn.xy), e=uCn.w; l*=max(smoothstep(uCn.z-e,uCn.z+e,c),.75*exp(-r*r/(uK*uK*1.2))); }
          l*=uP; if(l<.003) discard; o=vec4(uC*(l+core*uP*1.5),l); }`),
      vis: this.prog(PV, H + `in vec2 wp; uniform vec3 uE; uniform vec4 uCh; void main(){ float f=uE.z>0.?1.-smoothstep(uE.z*.93,uE.z,length(wp-uE.xy)):1.; if(f<=0.) discard; o=uCh*f; }`),
      veil: this.prog(PV, H + `in vec2 wp; uniform vec4 uL; uniform vec3 uC; uniform float uTime,uP; uniform int uAn;` + NOISE + `
        void main(){ vec2 d=wp-uL.xy; float r=length(d), m=uL.w, t=uTime*(uAn==1?.10:.16); vec2 q=wp*(uAn==1?.0085:.0055); mat2 M=mat2(.8,.6,-.6,.8); q+=.9*vec2(vn(q*1.3+t),vn(q.yx*1.3-t+7.)); float n=0., k=.5; for(int i=0;i<4;i++){ n+=k*vn(q+vec2(t,-t*.7)*float(i+1)); q=M*q*2.07+3.1; k*=.5; } n=smoothstep(.18,.78,n);
          float a=1.-smoothstep(m*(.86+.10*n),m*(.95+.07*n),r); a*=uAn==1?.985:.86+.14*n; a*=uP; if(a<.004) discard; vec3 c=uAn==1?uC*(.3+1.1*n*n):uC*(.74+.30*n); o=vec4(c*a,a); }`),
      blur: this.prog(F, H + `in vec2 uv; uniform sampler2D uTex; uniform vec2 uD; void main(){ vec4 c=texture(uTex,uv)*.227; c+=(texture(uTex,uv+uD*1.385)+texture(uTex,uv-uD*1.385))*.316; c+=(texture(uTex,uv+uD*3.231)+texture(uTex,uv-uD*3.231))*.0703; o=c; }`),
      copy: this.prog(F, H + `in vec2 uv; uniform sampler2D uTex; void main(){ o=texture(uTex,uv); }`),
      accum: this.prog(F, H + `in vec2 uv; uniform sampler2D uV,uL; uniform float uLit; void main(){ vec4 v=texture(uV,uv); float l=max(uLit,texture(uL,uv).a); float s=max(v.r*smoothstep(.04,.22,l),max(v.g,v.b)); s=smoothstep(.35,.75,s); o=vec4(s,s,s,s); }`),
      comp: this.prog(F, H + `in vec2 uv; uniform sampler2D uA,uL,uV,uE,uM,uD; uniform vec3 uCam; uniform vec2 uView,uSize; uniform float uDark,uLit,uTime; uniform int uMode,uFogM,uSeen,uVeil; uniform vec3 uFog,uSky,uFloor; uniform float uGmDim,uHatch;` + NOISE + `
        void main(){ vec4 c=texture(uA,uv); if(c.a<.004){ o=vec4(0.); return; }
          vec2 w=vec2(uCam.x+(uv.x-.5)*uView.x/uCam.z,uCam.y-(uv.y-.5)*uView.y/uCam.z), t=w/uSize; vec4 L=texture(uL,uv); float in1=step(0.,t.x)*step(t.x,1.)*step(0.,t.y)*step(t.y,1.);
          vec3 Lc=min(L.rgb,vec3(1.3)), bl=max(L.rgb-vec3(1.),vec3(0.))*(.05+.11*uDark); vec3 lk=uSky+Lc*(.08+1.08*uDark); lk*=min(1.,1.1/max(lk.r,max(lk.g,lk.b))); vec3 day=c.rgb*lk+bl*c.a; vec4 dk=vec4(0.); if(uVeil==1){ dk=texture(uD,uv); dk.rgb*=min(uSky*.85+.10+Lc*(.1+.5*uDark),vec3(1.05)); } float gr=dot(c.rgb,vec3(.3,.59,.11));
          vec2 man=uFogM>0?texture(uM,t).rg*in1:vec2(0.); vec3 col;
          if(uMode==0){ vec3 g=max(day,c.rgb*uFloor); g=mix(g,dk.rgb/max(dk.a,.001),dk.a*.72); if(uFogM==1){ float h=1.-man.r; float st=step(.5,fract((gl_FragCoord.x+gl_FragCoord.y)*.055)); g=mix(g,g*(1.-uGmDim)+uFog*.25+st*.018*uHatch,h); } o=vec4(g,c.a); return; }
          vec4 V=uMode==1?texture(uV,uv):vec4(1.,0.,0.,0.); float lit=max(uLit,L.a), vl=V.r*smoothstep(.02,.30,lit), vd=max(V.g,V.b), vis=max(vl,vd), ex=0.;
          if(uMode==2){ vis=uFogM==1?man.r:1.; vl=vis; day=max(day,c.rgb*.16); } else if(uFogM==1){ vis*=man.r; vl*=man.r; }
          if(uFogM==2){ ex=uSeen==1?texture(uE,vec2(t.x,1.-t.y)).r*in1:0.; ex=max(ex,man.r); vis*=1.-man.g; ex*=1.-man.g; }
          vec3 dv=vec3(gr)*vec3(.60,.69,.80)*.92; vec3 a=mix(dv,day,clamp(vl/max(vis,.001),0.,1.));
          vec3 e=mix(vec3(gr),c.rgb,.30)*vec3(.27,.28,.31); vec3 f=uFog; if(vis<.999&&ex<.85){ float n=vn(w*.006)*.6+vn(w*.019+7.)*.4; f*=.72+.55*n; }
          col=mix(mix(f,e,smoothstep(.05,.85,ex)),a,smoothstep(0.,1.,vis)); col=mix(col,dk.rgb/max(dk.a,.001),dk.a); o=vec4(col*c.a,c.a); }`),
    };
    this.quad = this.buf(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])); this.polyBuf = gl.createBuffer();
    gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST); this.blank = this.solid([0, 0, 0, 0]); this.white = this.solid([255, 255, 255, 255]); this.ok = true;
  }
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    const S = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh); return [sh, s]; });
    gl.linkProgram(p); return { p, u: null, S };
  }
  // шейдеры видеокарта собирает в фоне (на Windows это до двух секунд): пока не готовы, карту не рисуем, а интерфейс уже работает
  ready() { if (this.done) return true; if (this.par) for (const p of Object.values(this.pr)) if (!p.u && !this.gl.getProgramParameter(p.p, this.par.COMPLETION_STATUS_KHR)) return false; return this.done = true; }
  fin(p) {
    const gl = this.gl; if (!gl.getProgramParameter(p.p, gl.LINK_STATUS) && !gl.isContextLost()) { for (const [sh, s] of p.S) if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error('VT.GL', gl.getShaderInfoLog(sh), s); console.error('VT.GL', gl.getProgramInfoLog(p.p)); }
    const u = {}, n = gl.getProgramParameter(p.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p.p, i); u[a.name] = gl.getUniformLocation(p.p, a.name); } p.u = u; p.S = null;
  }
  buf(d) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b; }
  solid(c) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(c)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); return t; }
  /* ---------- текстуры ---------- */
  upload(src, { mip = true, flip = false, repeat = false } = {}) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    const bm = typeof ImageBitmap !== 'undefined' && src instanceof ImageBitmap; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !bm); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, !bm && flip);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return { t, w: src.width, h: src.height };
  }
  // картинка по ссылке: пока грузится — null, потом кадр перерисуется сам
  img(ref, max = 512) {
    if (!ref) return null; let r = this.tex.get(ref); if (r) { r.used = performance.now(); return r.t ? r : null; }
    r = { t: null, used: performance.now() }; this.tex.set(ref, r); const lim = Math.min(max, this.maxTex);
    VT.assets.bitmap(ref, lim).then(b => { if (!b || !this.ok || this.tex.get(ref) !== r) { if (!b) setTimeout(() => this.tex.get(ref) === r && this.tex.delete(ref), 4000); return; } Object.assign(r, this.upload(b)); b.close?.(); VT.emit('tex', ref); })
      .catch(e => { console.warn('VT: картинка', ref, e); });
    return null;
  }
  drop(ref) { const r = this.tex.get(ref); if (r?.t) this.gl.deleteTexture(r.t); this.tex.delete(ref); }
  // давно не нужные текстуры освобождаем
  trim(keep) { const now = performance.now(); for (const [k, r] of this.tex) if (r.t && !keep.has(k) && now - r.used > 60000) this.drop(k); }
  /* ---------- буферы кадра ---------- */
  target(name, w, h, nearest = false) {
    const gl = this.gl; let f = this.fb[name]; w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    if (f && f.w === w && f.h === h) return f;
    if (f) { gl.deleteTexture(f.t); gl.deleteFramebuffer(f.f); }
    f = this.fb[name] = { w, h, t: gl.createTexture(), f: gl.createFramebuffer(), fresh: true };
    gl.bindTexture(gl.TEXTURE_2D, f.t); const hdr = this.hdr && /^W?L/.test(name); gl.texImage2D(gl.TEXTURE_2D, 0, hdr ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    const q = nearest ? gl.NEAREST : gl.LINEAR; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, q); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, q); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.t, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return f;
  }
  bind(f, clear = true, c = [0, 0, 0, 0]) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, f ? f.f : null); gl.viewport(0, 0, f ? f.w : this.cv.width, f ? f.h : this.cv.height); if (clear) { gl.clearColor(...c); gl.clear(gl.COLOR_BUFFER_BIT); } }
  use(n) { const p = this.pr[n]; if (!p.u) this.fin(p); this.gl.useProgram(p.p); this.cur = p; return p.u; }
  view(cam, vw, vh) { const u = this.cur.u; if (u.uCam) this.gl.uniform3f(u.uCam, cam.x, cam.y, cam.z); if (u.uView) this.gl.uniform2f(u.uView, vw, vh); }
  blend(m) { const gl = this.gl; if (m === 'max') { gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); } else if (m === 'light') { gl.blendEquationSeparate(gl.FUNC_ADD, gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); } else if (m === 'none') { gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ZERO); } else { gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } }
  tx(unit, t, loc) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t || this.blank); if (loc) gl.uniform1i(loc, unit); gl.activeTexture(gl.TEXTURE0); }
  mat(x, y, w, h, rot = 0, px = .5, py = .5) { const c = Math.cos(rot), s = Math.sin(rot); return [w * c, w * s, 0, -h * s, h * c, 0, x - w * px * c + h * py * s, y - w * px * s - h * py * c, 1]; }
  rect(m, uv = [0, 0, 1, 1]) { const gl = this.gl, u = this.cur.u; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); if (m) gl.uniformMatrix3fv(u.uM, false, m); if (u.uUV) gl.uniform4f(u.uUV, ...uv); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  fan(S) {   // многоугольник обзора веером от источника; буфер хранится вместе с ним
    const gl = this.gl;
    if (!S.vb || S.gl !== gl) { const n = S.p.length, d = new Float32Array(n + 4); d[0] = S.x; d[1] = S.y; d.set(S.p, 2); d[n + 2] = S.p[0]; d[n + 3] = S.p[1]; S.vb = gl.createBuffer(); S.gl = gl; S.n = n / 2 + 2; gl.bindBuffer(gl.ARRAY_BUFFER, S.vb); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); }
    else gl.bindBuffer(gl.ARRAY_BUFFER, S.vb);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_FAN, 0, S.n);
  }
  free(S) { if (S?.vb && S.gl === this.gl) { this.gl.deleteBuffer(S.vb); S.vb = null; } }
  size(w, h, dpr) { const W = Math.max(1, Math.round(w * dpr)), H = Math.max(1, Math.round(h * dpr)); if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; } this.W = w; this.H = h; this.dpr = dpr; }

  /* маски света и обзора для любого вида (экран или вся карта) */
  // part: 1 — свет, 2 — обзор, 3 — оба
  masks(F, cam, vw, vh, nameL, nameV, w, h, blur, part = 3) {
    const gl = this.gl, L = this.target(nameL, w, h), V = this.target(nameV, w, h); let u;
    if (part & 1) {
    if (nameL === 'L') this.tL = F.time;   // огню хватает тридцати кадров в секунду
    this.bind(L); this.blend('light'); u = this.use('light'); this.view(cam, vw, vh); gl.uniform1f(u.uTime, F.time);
    for (const l of F.lights) { gl.uniform4f(u.uL, l.S.x, l.S.y, l.b, l.d); gl.uniform3f(u.uC, ...l.rgb); gl.uniform1i(u.uAn, F.flick ? l.an : 0); gl.uniform1f(u.uSeed, l.seed); gl.uniform1f(u.uP, l.p ?? 1); gl.uniform1f(u.uK, l.core || 1); gl.uniform4f(u.uCn, ...(l.cn || [1, 0, -2, 0])); this.fan(l.S); }
    }
    if (part & 2) {
    this.bind(V); this.blend('max'); u = this.use('vis'); this.view(cam, vw, vh);
    for (const e of F.eyes) {
      if (e.see) { gl.uniform3f(u.uE, e.S.x, e.S.y, 0); gl.uniform4f(u.uCh, 1, 0, 0, 0); this.fan(e.S); }
      if (e.dark) { gl.uniform3f(u.uE, e.S.x, e.S.y, e.dark); gl.uniform4f(u.uCh, 0, 1, 0, 0); this.fan(e.S); }
      // слепое зрение проходит и сквозь тьму с туманом, истинное — сквозь тьму: для них свои многоугольники
      if (e.blind) { gl.uniform3f(u.uE, e.S.x, e.S.y, e.blind); gl.uniform4f(u.uCh, 0, 0, 1, 0); this.fan(e.B || e.S); }
      if (e.T) { gl.uniform3f(u.uE, e.S.x, e.S.y, e.true); gl.uniform4f(u.uCh, 0, 1, 0, 0); this.fan(e.T); }
    }
    }
    if (blur) { const T = this.target(nameL + 'b', w, h); this.blend('none'); for (const X of [part & 1 && L, part & 2 && V].filter(Boolean)) for (let i = 0; i < blur; i++) { this.bind(T, false); u = this.use('blur'); this.tx(0, X.t, u.uTex); gl.uniform2f(u.uD, (1 + i) / w, 0); this.rect(); this.bind(X, false); this.tx(0, T.t, u.uTex); gl.uniform2f(u.uD, 0, (1 + i) / h); this.rect(); } }
    return [L, V];
  }
  /* тьма и туман: многоугольники поверх всего, что за ними */
  veils(F, cam, vw, vh, w, h) {
    const gl = this.gl, D = this.target('D', w, h); this.bind(D); this.blend(); const u = this.use('veil'); this.view(cam, vw, vh); gl.uniform1f(u.uTime, F.flick ? F.time : 0);
    for (const l of F.veils) { gl.uniform4f(u.uL, l.S.x, l.S.y, 0, l.d); gl.uniform3f(u.uC, ...l.rgb); gl.uniform1i(u.uAn, l.dark ? 1 : 2); gl.uniform1f(u.uP, l.p ?? 1); this.fan(l.S); } return D;
  }
  /* разведанное: рисуем обзор на всю карту и добавляем к накопленному */
  explore(F) {
    const gl = this.gl, k = Math.min(1, 1024 / Math.max(F.w, F.h)), w = Math.round(F.w * k), h = Math.round(F.h * k), E = this.target('E', w, h); if (!F.eyes.length) return;
    const [L, V] = this.masks(F, { x: F.w / 2, y: F.h / 2, z: 1 }, F.w, F.h, 'WL', 'WV', w, h, 0);
    this.bind(E, false); this.blend('max'); const u = this.use('accum'); this.tx(0, V.t, u.uV); this.tx(1, L.t, u.uL); gl.uniform1f(u.uLit, F.lit); this.rect();
  }
  seenClear() { if (this.fb.E) this.bind(this.fb.E); }
  // сохранить и вернуть разведанное (маленькая картинка)
  seenRead(max = 640) {
    const E = this.fb.E; if (!E) return null; const gl = this.gl, k = Math.min(1, max / Math.max(E.w, E.h)), w = Math.max(1, Math.round(E.w * k)), h = Math.max(1, Math.round(E.h * k)), T = this.target('ER', w, h);
    this.bind(T); this.blend('none'); const u = this.use('copy'); this.tx(0, E.t, u.uTex); this.rect(); const d = new Uint8ClampedArray(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer)); return { w, h, d };
  }
  seenWrite(src, W, H) { const k = Math.min(1, 1024 / Math.max(W, H)), E = this.target('E', Math.round(W * k), Math.round(H * k)); this.bind(E); if (!src) return; const t = this.upload(src, { mip: false }); this.blend('none'); const u = this.use('copy'); this.tx(0, t.t, u.uTex); this.rect(); this.gl.deleteTexture(t.t); }

  /* ---------- кадр ---------- F собирает stage.js */
  frame(F) {
    if (!this.ok || this.gl.isContextLost()) return; const gl = this.gl, { cam } = F, W = this.W, H = this.H, plain = !F.masks;
    const A = plain ? null : this.target('A', this.cv.width, this.cv.height), keep = F.keep && !plain && !A.fresh; let u;
    if (!keep) { this.ground(F, A); if (A) A.fresh = false; } if (plain) { if (this.fb.A) this.fb.A.fresh = true; return this.tokens(F); }
    const q = F.half || 2, w = Math.ceil(this.cv.width / q), h = Math.ceil(this.cv.height / q), [L, V] = this.masks(F, cam, W, H, 'L', 'V', w, h, F.soft ? 2 : 1, (keep && !(F.flick && F.time !== this.tL && Math.abs(F.time - this.tL) > .028 && F.lights.some(l => l.an)) ? 0 : 1) | (keep || F.mode !== 1 ? 0 : 2)), D = F.veils.length ? this.veils(F, cam, W, H, w, h) : null;
    this.bind(null); this.blend('none'); u = this.use('comp'); this.view(cam, W, H); this.tx(0, A.t, u.uA); this.tx(1, L.t, u.uL); this.tx(2, V.t, u.uV); this.tx(3, this.fb.E?.t, u.uE); this.tx(4, F.man, u.uM); this.tx(5, D?.t, u.uD);
    gl.uniform2f(u.uSize, F.w, F.h); gl.uniform1f(u.uDark, F.dark); gl.uniform1f(u.uLit, F.lit); gl.uniform1f(u.uTime, F.time); gl.uniform1i(u.uMode, F.mode); gl.uniform1i(u.uFogM, F.fogM); gl.uniform1i(u.uSeen, F.seen ? 1 : 0); gl.uniform1i(u.uVeil, D ? 1 : 0); gl.uniform3f(u.uFog, ...F.fogC); gl.uniform3f(u.uSky, ...F.sky); gl.uniform3f(u.uFloor, ...F.floor); gl.uniform1f(u.uGmDim, F.gmDim); gl.uniform1f(u.uHatch, F.hatch ?? 1); this.rect(); this.blend(); this.tokens(F, L);
  }
  // пол: фон, карта, сетка, поверхности, створки. В покое (F.keep) остаётся с прошлого кадра
  ground(F, A) {
    const gl = this.gl, { cam } = F, W = this.W, H = this.H; this.bind(A); this.blend();
    let u = this.use('fill'); this.view(cam, W, H); gl.uniform4f(u.uC, ...VT.hex(F.color), 1); this.rect([F.w, 0, 0, 0, F.h, 0, 0, 0, 1]);
    u = this.use('sprite'); this.view(cam, W, H); gl.uniform1f(u.uA, 1); gl.uniform1f(u.uGray, 0); gl.uniform1f(u.uLit, 1); gl.uniform4f(u.uTint, 0, 0, 0, 0);
    if (F.map?.t) { gl.enable(gl.SCISSOR_TEST); this.clipTo(F); this.tx(0, F.map.t, u.uTex); gl.uniform1f(u.uA, F.mapA ?? 1); this.rect([F.mw, 0, 0, 0, F.mh, 0, F.mx, F.my, 1]); gl.disable(gl.SCISSOR_TEST); gl.uniform1f(u.uA, 1); }
    if (F.grid) { u = this.use('grid'); this.view(cam, W, H); const g = F.grid; gl.uniform4f(u.uG, g.ox, g.oy, g.size, 0); gl.uniform4f(u.uC, ...VT.hex(g.color), g.a); gl.uniform1f(u.uW, g.lw * this.dpr); gl.uniform1f(u.uZ, cam.z * this.dpr); gl.uniform1i(u.uT, g.type === 'hexR' ? 1 : g.type === 'hexC' ? 2 : 0); this.rect([F.w, 0, 0, 0, F.h, 0, 0, 0, 1]); }
    for (const d of F.pits) { u = this.use('sprite'); this.view(cam, W, H); this.tx(0, d.t, u.uTex); gl.uniform1f(u.uGray, 0); gl.uniform1f(u.uLit, 1); gl.uniform4f(u.uTint, 0, 0, 0, 0); gl.uniform1f(u.uA, d.a); this.rect(this.mat(d.x, d.y, d.w, d.h, d.rot)); }
    if (F.leaves.length) { for (const d of F.leaves) { u = this.use('sprite'); this.view(cam, W, H); this.tx(0, d.t, u.uTex); gl.uniform1f(u.uGray, 0); gl.uniform1f(u.uLit, 0); gl.uniform4f(u.uTint, 0, 0, 0, 0); gl.uniform1f(u.uA, .42); this.rect(this.mat(d.x + d.th * .12, d.y + d.th * .28, d.len, d.th, d.rot, 0, .5)); gl.uniform1f(u.uLit, 1); gl.uniform1f(u.uA, d.a ?? 1); this.rect(this.mat(d.x, d.y, d.len, d.th, d.rot, 0, .5)); } }
  }
  // фишки — поверх собранного кадра: если фишку видно, она видна целиком, а свет берёт из текстуры света
  tokens(F, L) {
    if (!F.tokens.length) return; const gl = this.gl, { cam } = F, W = this.W, H = this.H; let u;
    {
      u = this.use('token'); this.view(cam, W, H); this.tx(1, L?.t, u.uL); gl.uniform2f(u.uScr, this.cv.width, this.cv.height); gl.uniform3f(u.uSky, ...F.sky); gl.uniform1i(u.uLt, L ? 1 : 0); gl.uniform1f(u.uDark, L ? F.dark : 0); gl.uniform1f(u.uMin, F.mode === 0 ? .55 : .34); gl.uniform1f(u.uTime, F.time); gl.uniform3f(u.uAcc, ...F.acc);
      for (const t of F.tokens) {
        const d = t.d * (1 + .07 * t.lift); this.tx(0, t.tex || this.blank, u.uTex); gl.uniform4f(u.uRing, ...t.ring, 1); gl.uniform1f(u.uA, t.a); gl.uniform1f(u.uGray, t.gray); gl.uniform1f(u.uPx, 1 / (d * cam.z * this.dpr)); gl.uniform1f(u.uLift, t.lift); gl.uniform1f(u.uSel, t.sel); gl.uniform1f(u.uTurn, t.turn); gl.uniform1f(u.uHurt, t.hurt); gl.uniform1i(u.uSh, t.free ? 1 : 0); gl.uniform1f(u.uRot, t.rot); gl.uniform1f(u.uDv, F.mode === 1 && t.dv ? 1 : 0);
        this.rect(this.mat(t.x, t.y - t.lift * d * .05, d * 1.6, d * 1.6));
      }
    }
  }
  clipTo(F) { const { cam } = F, d = this.dpr, x0 = ((0 - cam.x) * cam.z + this.W / 2) * d, y0 = ((0 - cam.y) * cam.z + this.H / 2) * d, w = F.w * cam.z * d, h = F.h * cam.z * d; this.gl.scissor(Math.round(x0), Math.round(this.cv.height - y0 - h), Math.max(0, Math.round(w)), Math.max(0, Math.round(h))); }
  // мелкая текстура из холста (створка двери, ручной туман)
  canvas(key, cv, o) { const r = this.tex.get(key); if (r?.t) this.gl.deleteTexture(r.t); const t = { ...this.upload(cv, o), used: Infinity }; this.tex.set(key, t); return t; }
};
