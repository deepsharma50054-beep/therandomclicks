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
    const height = Math.max(h * 1.15, w * .53);
    sunX = w * (small ? .54 : .735);
    sunY = h * (small ? .335 : .34);
    radius = height * .046;
    water = sunY + height * .325;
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
  new ResizeObserver(resize).observe(sky);
  new IntersectionObserver(([entry])=>{ visible=entry.isIntersecting; sync(); }).observe(hero);
  resize();
  sync();
  sky.classList.add('ready');
  controls.hidden=false;
})();