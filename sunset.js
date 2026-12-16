(() => {
  const hero = document.querySelector('.hero-card');
  const sky = hero.querySelector('.sunset');
  const canvas = sky.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) { sky.remove(); return; }
  const controls = hero.querySelector('.sky-controls');
  const slider = controls.querySelector('input');
  const button = controls.querySelector('button');
  const veil = sky.querySelector('.nightfall');
  const photo = sky.querySelector('.sunset-photo');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = Math.PI * 2;
  const random = Math.random;
  const stars = Array.from({length:850}, () => ({
    radius: Math.sqrt(random()), angle: random()*tau, size: .35 + random() ** 4 * 1.4, phase: random()*tau
  }));
  // Build a stable, mottled lunar surface once, independent of frame rate.
  const moon = document.createElement('canvas');
  moon.width = moon.height = 192;
  const surface = moon.getContext('2d');
  surface.beginPath();
  surface.arc(96,96,95,0,Math.PI*2);
  surface.clip();
  const light = surface.createRadialGradient(60,56,12,96,96,98);
  light.addColorStop(0,'#fffff6');
  light.addColorStop(.82,'#e0e7f2');
  light.addColorStop(1,'#b8c6da');
  surface.fillStyle = light;
  surface.fillRect(0,0,192,192);
  for (let i=0;i<1600;i++) {
    const r = i<90 ? 3+random()*17 : random()*2.5;
    surface.fillStyle = random()<.72 ? '#34416a0c' : '#ffffff45';
    surface.beginPath();
    surface.arc(random()*192, random()*192, r, 0, Math.PI*2);
    surface.fill();
  }
  const waves = Array.from({length:270}, () => ({
    x: (random() + random() - 1), y: random(), phase: random()*tau, width: random()
  }));
  const birds = Array.from({length:13}, (_,i) => ({
    offset: i * .016 + random()*.012, altitude: (random()-.5)*.055 + .006*i,
    phase: random()*tau, size: .45 + random()*.65
  }));
  let w, h, sunX, sunY, water, radius, small;
  let visible = false, playing = !reduced.matches, manual = false;
  let clock = 0, cycle = 0, night = 0, previous = 0, frame = 0;
  let aimX = .72, aimY = .3, x = aimX, y = aimY;

  function resize() {
    w = sky.clientWidth;
    h = sky.clientHeight;
    if (!w || !h) return;
    small = innerWidth <= 860;
    const ratio = Math.min(devicePixelRatio, 1.6, 2200 / w);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    // The sun and waterline are at 40.8% and 73.3% of this 3:2 photograph.
    const topbar = hero.querySelector('.hero-topbar');
    const clearEdge = small ? h*.89 : topbar.getBoundingClientRect().top - sky.getBoundingClientRect().top;
    water = Math.min(h*.704, clearEdge - Math.min(88,h*.13));
    const height = Math.max(w*(small ? .68 : .42),Math.min(h*1.15,water/.733));
    sunX = w * (small ? .54 : .735);
    sunY = water - height*.325;
    radius = height * .046;
    swimY = water + Math.min(48, (clearEdge-water)*.54);
    const imageEnd = water + height*.267;
    sky.style.setProperty('--image-end', imageEnd+'px');
    const edge = Math.max(0,sunX-height*.777);
    photo.style.maskImage = small ? 'none' : 'linear-gradient(90deg, transparent '+edge+'px, black '+(edge+w*.28)+'px)';
    photo.style.backgroundSize = height * 1.5 + 'px ' + height + 'px';
    photo.style.backgroundPosition = (sunX - height * 1.5 * .518) + 'px ' + (sunY - height * .408) + 'px';
    draw();
  }

  function glow(cx,cy,r,color) {
    const light = ctx.createRadialGradient(cx,cy,0,cx,cy,r);
    light.addColorStop(0,color);
    light.addColorStop(1,'transparent');
    ctx.fillStyle = light;
    ctx.fillRect(cx-r,cy-r,2*r,2*r);
  }

  // Draw the mallard in local coordinates, with the waterline at y = 0.
  const duck = document.createElement('canvas');
  duck.width = 320;
  duck.height = 144;
  const pen = duck.getContext('2d');
  const rings = [];
  let lastRipple = -1, swimY;
  function ripple(px, py) {
    if (rings.length >= 10) rings.shift();
    rings.push({px,py,start:clock});
  }
  function disturb(e) {
    if (!playing || e.target.closest('input,select,button,a,.hero-topbar,.hero-content')) return;
    const box = sky.getBoundingClientRect();
    const py = e.clientY - box.top;
    if (py < water || py > h || clock-lastRipple < .16) return;
    lastRipple = clock;
    ripple(e.clientX-box.left,py);
  }
  hero.addEventListener('pointerdown',disturb,{passive:true});
  hero.addEventListener('pointermove',disturb,{passive:true});

  function mallard(t, facing, dip, rim) {
    pen.setTransform(2,0,0,2,140,140);
    pen.clearRect(-70,-70,160,72);
    const side = Math.abs(facing);
    const body = pen.createLinearGradient(0,-26,0,0);
    body.addColorStop(0,'#786356');
    body.addColorStop(.46,'#413938');
    body.addColorStop(1,'#13151b');
    function shape(path,color,edge) {
      pen.fillStyle=color;
      pen.fill(path);
      if (edge) {
        pen.strokeStyle=edge;
        pen.lineWidth=1.25;
        pen.stroke(path);
      }
    }
    pen.save();
    pen.scale(.56+.44*side,1);
    shape(new Path2D('M-46 -18 Q-56 -19 -59 -26 L-40 -20 C-22 -30 4 -16 15 -24 Q37 -36 42 -12 Q43 -5 34 0 Q-9 6 -36 0 Z'),body,rim);
    shape(new Path2D('M-46 -19 Q-28 -31 10 -17 Q-3 -6 -34 -12 Z'),'#222329');
    shape(new Path2D('M-34 -15 L-16 -13 L-21 -11 L-36 -13Z'),'#6b7595');
    shape(new Path2D('M-35 -12 L-16 -11 L-21 -10Z'),'#ddd0aa');
    {
      shape(new Path2D('M10 -17 Q17 -22 17 -30 L32 -30 Q51 -15 34 0 L18 0 Q25 -10 10 -17'),'#40231e');
    }
    pen.restore();
    pen.save();
    pen.translate(24*side,-22+Math.sin(t*3)*1.2);
    pen.rotate(.06*Math.sin(t*2)+dip*1.36);
    const green=pen.createLinearGradient(0,-34,0,-2);
    green.addColorStop(0,'#28514a');
    green.addColorStop(.4,'#112e2c');
    green.addColorStop(1,'#081a1a');
    shape(new Path2D('M-9 -3 Q-4 -10 -8 -16 C-17 -35 11 -41 16 -26 Q20 -18 11 -14 Q5 -11 9 -4 Z'),green,rim);
    shape(new Path2D('M-8 -6 Q0 -3 9 -7 L10 -4 Q0 0 -9 -3Z'),'#e5d8b7');
    pen.save();
    pen.translate(13*side,-22);
    pen.scale(.28+.72*side,1);
    shape(new Path2D('M1 -2 Q8 3 18 4 Q21 9 0 6 Z'),'#dc993c');
    pen.restore();
    pen.fillStyle='#05090c';
    pen.beginPath(); pen.arc(8*side,-24,2.1,0,tau); pen.fill();
    pen.fillStyle='#fff4cf';
    pen.fillRect(8*side,-25,1.25,1.25);
    pen.restore();
  }

  function lake(t) {
    const angle = t*tau/35-.45;
    const heading = Math.cos(angle);
    const facing = Math.tanh(heading*4);
    const size = (small ? .44 : Math.min(.8,w/1820)) * (1+.08*heading);
    const px = w*((small ? .51 : .737) + (small ? .32 : .16)*Math.sin(angle));
    const py = swimY + heading*7 + Math.sin(t*3.4)*1.1;
    const dip = Math.max(0,Math.sin(t*.88-1.9))**16;
    const rim = 'rgba('+ (night>.55?'179,210,255':'255,218,157') +',.85)';
    ctx.save();
    ctx.beginPath(); ctx.rect(0,water,w,h-water); ctx.clip();
    ctx.strokeStyle=rim;
    for (let i=rings.length-1;i>=0;i--) {
      const ring=rings[i], age=t-ring.start;
      if (age>2) {rings.splice(i,1);continue;}
      for (let n=0;n<3;n++) {
        const r=(age-n*.19)*56;
        if (r<=0) continue;
        ctx.globalAlpha=(1-age/2)*.65;
        ctx.beginPath(); ctx.ellipse(ring.px,ring.py,r,r*.17,0,0,tau); ctx.stroke();
      }
    }
    ctx.translate(px,py);
    ctx.scale(size*(heading<0?-1:1),size);
    // Expanding wake crests trail the swimmer and shorten as it turns.
    for (let i=0;i<13;i++) {
      const age=((t*.72+i/13)%1);
      ctx.globalAlpha=.5*(1-age);
      ctx.lineWidth=1.6;
      ctx.beginPath();
      ctx.ellipse(-age*142*Math.abs(heading),2,37+age*38,3+age*18,0,-1.8,1.8);
      ctx.stroke();
    }
    ctx.globalAlpha=1;
    mallard(t,facing,dip,rim);
    ctx.drawImage(duck,-70,-70,160,72);
    // Break the mirrored silhouette into thin moving bands on the surface.
    for (let j=0;j<21;j++) {
      ctx.globalAlpha=.58*(1-j/21);
      ctx.drawImage(duck,0,134-j*6,320,6,-70+Math.sin(j*2+t*4)*(1+j*.23),2+j*1.7,160,1.55);
    }
    ctx.restore();
    if (night < .22) return;
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    for(let i=0;i<24;i++) {
      const fx=w*(.5+.46*Math.sin(i*8.2)+.024*Math.cos(t*.52+i));
      const fy=water-h*(.025+.12*(.5+.5*Math.sin(i*5.7+t*.37)));
      ctx.globalAlpha=(night-.22)*Math.max(0,Math.cos(i*2.3+t*1.45))**4;
      glow(fx,fy,8,'#ffc05199');
      ctx.fillStyle='#fff6b9';
      ctx.beginPath();ctx.arc(fx,fy,1.25,0,tau);ctx.fill();
    }
    ctx.restore();
  }

  function draw() {
    if (!w || !h) return;
    const t = clock;
    if (!manual) night = .5 - .5*Math.cos(cycle*tau/44);
    if (!manual && Number(slider.value) !== Math.round(night*100)) slider.value = Math.round(night*100);
    const name = night < .28 ? 'Golden hour' : night < .64 ? 'Twilight' : night < .9 ? 'Blue hour' : 'Starlight';
    if (controls.firstElementChild.textContent !== name) {
      controls.firstElementChild.textContent = name;
      slider.setAttribute('aria-valuetext',name);
    }
    veil.style.opacity = night;
    ctx.clearRect(0,0,w,h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const warmth = 1-night;
    glow(sunX,sunY,radius*5,'rgba(255,124,39,'+(.2*warmth)+')');
    glow(x*w,y*h,Math.min(w,h)*.32,'rgba(255,199,151,.14)');
    // A cool lunar disc replaces the warm glare at the same point on the ridge.
    ctx.globalAlpha = night ** 2;
    glow(sunX,sunY,radius*3,'#a1cbff99');
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(moon,sunX-radius,sunY-radius,2*radius,2*radius);
    ctx.globalCompositeOperation = 'lighter';

    const poleX = w*(.73 + (x-.72)*.07), poleY = h*(.21 + (y-.3)*.07);
    const reach = Math.hypot(w*.75,h*.46);
    for (const star of stars) {
      const a = star.angle + t*.012;
      const r = star.radius * reach;
      const sx = poleX + r*Math.cos(a), sy = poleY + r*Math.sin(a);
      if (sx<0 || sx>w || sy<0 || sy>h*.44 || Math.hypot(sx-sunX,sy-sunY)<radius*1.14) continue;
      ctx.globalAlpha = night * Math.min(1,(.44-sy/h)*9) * (.68+.28*Math.sin(t*1.7+star.phase));
      ctx.fillStyle='#e9f6ff';
      ctx.beginPath();
      ctx.arc(sx,sy,star.size,0,tau);
      ctx.fill();
      ctx.globalAlpha *= .42;
      ctx.strokeStyle='#c0dfff';
      ctx.lineWidth=star.size*.75;
      ctx.beginPath();
      ctx.arc(poleX,poleY,r,a-.09*night**3,a);
      ctx.stroke();
    }
    // Wind-driven ripples get wider toward the foreground.
    ctx.fillStyle = `rgb(${255-81*night},${213-6*night},${138+117*night})`;
    for (const wave of waves) {
      const pulse = Math.sin(t*(1.4+wave.width)+wave.phase);
      const spread = .045 + wave.y*.13;
      const wx = sunX + (wave.x*spread + pulse*.006 + (x-.72)*wave.y*.035)*h;
      const wy = water + wave.y*(h-water) + pulse*1.6;
      ctx.globalAlpha = (.5+.5*pulse)**3 * (1-Math.abs(wave.x)) * .8;
      ctx.fillRect(wx,wy,2+wave.width*wave.y*24,.6+wave.y*1.4);
    }
    ctx.restore();

    // Stagger wingbeats along a curved flight path, bending away from the pointer.
    ctx.fillStyle = '#241923';
    ctx.globalAlpha = .88*warmth;
    for (const bird of birds) {
      const u = ((t/36+.32)%1)*1.52-.26+bird.offset;
      const v = .22+bird.altitude+.05*Math.sin(7*u+t*.12);
      const distance = Math.hypot((u-x)*w,(v-y)*h);
      const lift = Math.max(0,1-distance/155)**2;
      const wing = Math.sin(t*3.8+bird.phase)*.48-.18;
      const size = bird.size*Math.min(15,w*.014+4);
      ctx.save();
      ctx.translate(u*w,v*h-lift*44);
      ctx.scale(size,size);
      ctx.rotate(.16*Math.sin(t+bird.phase));
      ctx.beginPath();
      ctx.moveTo(-1,wing);
      ctx.quadraticCurveTo(-.42,wing-.25,0,0);
      ctx.quadraticCurveTo(.42,wing-.22,1,wing+.06);
      ctx.quadraticCurveTo(.42,wing-.03,0,.18);
      ctx.quadraticCurveTo(-.42,wing-.05,-1,wing);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha=1;
    lake(t);
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now-previous < 1000/32) return;
    const dt = Math.min((now-previous)/1000,.08);
    previous=now;
    clock+=dt;
    if (!manual) cycle+=dt;
    x+=(aimX-x)*dt*7;
    y+=(aimY-y)*dt*7;
    draw();
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (playing && visible && !document.hidden) frame=requestAnimationFrame(tick);
    button.setAttribute('aria-label',playing?'Pause scene':'Play scene');
    button.querySelector('path').setAttribute('d',playing?'M4 3h3v12H4zm7 0h3v12h-3z':'M5 2l11 7-11 7z');
  }
  hero.addEventListener('pointermove',event=>{
    if (!playing) return;
    const rect=sky.getBoundingClientRect();
    aimX=(event.clientX-rect.left)/w;
    aimY=(event.clientY-rect.top)/h;
  },{passive:true});
  hero.addEventListener('pointerleave',()=>{ aimX=.72; aimY=.3; });
  slider.addEventListener('input',()=>{
    manual=true;
    night=Number(slider.value)/100;
    draw();
  });
  button.addEventListener('click',()=>{
    playing=!playing;
    if (playing && manual) {
      cycle=Math.acos(1-2*night)*44/tau;
      manual=false;
    }
    sync();
  });
  reduced.addEventListener('change',()=>{ playing=!reduced.matches; sync(); });
  document.addEventListener('visibilitychange',sync);
  const observer = new ResizeObserver(resize);
  observer.observe(sky);
  observer.observe(hero.querySelector('.hero-topbar'));
  new IntersectionObserver(([entry])=>{ visible=entry.isIntersecting; sync(); }).observe(hero);
  resize();
  sync();
  sky.classList.add('ready');
  controls.hidden=false;
})();