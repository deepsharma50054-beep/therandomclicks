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
  const nightWater = sky.querySelector('.night-water');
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
  let clock = 0, cycle = 0, skyLevel = 0, night = 0, previous = 0, frame = 0;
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
    swimY = water + Math.min(16, (clearEdge-water)*.24);
    resetLake();
    const imageEnd = water + height*.267;
    sky.style.setProperty('--image-end', imageEnd+'px');
    const edge = Math.max(0,sunX-height*.777);
    photo.style.maskImage = small ? 'none' : 'linear-gradient(90deg, transparent '+edge+'px, black '+(edge+w*.28)+'px)';
    photo.style.backgroundSize = height * 1.5 + 'px ' + height + 'px';
    photo.style.backgroundPosition = (sunX - height * 1.5 * .518) + 'px ' + (sunY - height * .408) + 'px';
    nightWater.style.backgroundSize = photo.style.backgroundSize;
    nightWater.style.backgroundPosition = photo.style.backgroundPosition;
    const horizonMask = 'linear-gradient(to bottom, transparent ' + Math.max(0,water-4) + 'px, black ' + (water+1) + 'px)';
    nightWater.style.maskImage = small ? horizonMask : horizonMask + ', ' + photo.style.maskImage;
    nightWater.style.maskComposite = 'intersect';
    draw();
  }

  function glow(cx,cy,r,color) {
    const light = ctx.createRadialGradient(cx,cy,0,cx,cy,r);
    light.addColorStop(0,color);
    light.addColorStop(1,'transparent');
    ctx.fillStyle = light;
    ctx.fillRect(cx-r,cy-r,2*r,2*r);
  }

  // Use the photographer's mallard as a texture. Coordinates are in its 960 x 540 source.
  const mallard = new Image();
  const silhouette = new Path2D(`
    M94 255 L131 261 Q131 240 140 236 L119 228
    Q139 222 181 223 C304 219 423 141 526 223
    Q511 187 532 143 Q555 100 600 113 Q631 119 653 158
    Q668 181 698 193 Q728 203 727 215 Q703 218 643 202
    L614 216 Q615 222 630 229 Q659 245 661 285
    Q645 311 536 321 Q454 332 294 319 L162 312 L124 278 Z
    M143 261 Q138 239 156 239 Q150 247 152 262 Z
    M161 260 Q157 240 178 245 Z`);
  const birdImage = document.createElement('canvas');
  birdImage.width = 640;
  birdImage.height = 222;
  const brush = birdImage.getContext('2d');
  let ready = false;
  mallard.onload = () => {
    brush.translate(-90,-107);
    brush.clip(silhouette,'evenodd');
    brush.drawImage(mallard,0,0,960,540);
    brush.globalCompositeOperation = 'source-in';
    brush.fillStyle = '#101014';
    brush.fillRect(90,107,640,222);
    ready = true;
    draw();
  };
  mallard.src = 'assets/lake-mallard.jpg';

  // Damped 2D wave equation in lake coordinates. One duck length spans 34 cells.
  // The camera foreshortens distance across the surface, not the wave speed.
  const projection = .23, step = 1/60, cells = 34;
  const sheet = document.createElement('canvas');
  const waveContext = sheet.getContext('2d');
  let swimY, length, dx, dy, cols, rows, elevation, velocity, pixels, damping;
  let elapsed = 0, accumulator = 0;
  let lastRipple = -1;
  const flock = [
    { trail: 0, lane: 0, size: 1, beat: 0 },
    { trail: 1.17, lane: -.18, size: .85, beat: 1.2 },
    { trail: 1.89, lane: .15, size: 1.05, beat: 2.5 },
    { trail: 2.93, lane: -.06, size: .92, beat: 3.6 },
    { trail: 3.83, lane: .23, size: .98, beat: 4.8 }
  ];

  for (const duck of flock) {
    duck.angle = 0.48 - duck.trail * .115;
    duck.phase = duck.beat;
    duck.speed = 0;
  }

  function duckX(duck) {
    return w * (.5 + .35 * Math.sin(duck.angle));
  }

  function duckY(duck) {
    return swimY + length * (.33 * Math.cos(duck.angle) + duck.lane);
  }

  function resetLake() {
    length = small ? Math.min(34,w*.085) : Math.min(57,Math.max(36,w*.039));
    dx = length/cells;
    dy = dx*projection;
    cols = Math.ceil(w/dx)+2;
    rows = Math.ceil(Math.min(h-water,swimY-water+length*.6)/dy)+2;
    sheet.width=cols;
    sheet.height=rows;
    pixels=waveContext.createImageData(cols,rows);
    elevation=new Float32Array(cols*rows);
    velocity=new Float32Array(cols*rows);
    damping=new Float32Array(cols*rows);
    for (let i=0;i<damping.length;i++) {
      const x=i%cols, y=Math.floor(i/cols);
      const edge=Math.min(x,y,cols-x-1,rows-y-1);
      damping[i]=.990-.24*Math.max(0,1-edge/10)**2;
    }
  }

  // Localized displacement with a compensating outer ring to conserve volume.
  function impulse(x,y,r,strength) {
    const cx=x/dx, cy=(y-water)/dy;
    for (let j=Math.max(1,Math.floor(cy-3*r)); j<=Math.min(rows-2,cy+3*r); j++) {
      for (let i=Math.max(1,Math.floor(cx-3*r)); i<=Math.min(cols-2,cx+3*r); i++) {
        const d=((i-cx)**2+(j-cy)**2)/(2*r*r);
        velocity[j*cols+i]+=strength*(1-d)*Math.exp(-d);
      }
    }
  }
  function disturb(e) {
    if (!playing || !velocity || e.target.closest('input,select,button,a,.hero-topbar,.hero-content')) return;
    const rect=sky.getBoundingClientRect();
    const py=e.clientY-rect.top;
    if (py<water || py>h || clock-lastRipple<.13) return;
    lastRipple=clock;
    impulse(e.clientX-rect.left,py,2.6,2.2);
  }
  hero.addEventListener('pointerdown',disturb,{passive:true});
  hero.addEventListener('pointermove',disturb,{passive:true});

  function simulate() {
    elapsed+=step;
    for (const duck of flock) {
      const pace = .72 + duck.beat * .05 + .09 * Math.sin(elapsed * .8 + duck.beat);
      const previousPhase = duck.phase;
      duck.phase += pace * tau * step;
      const kick = Math.floor(duck.phase / Math.PI) !== Math.floor(previousPhase / Math.PI);
      duck.speed *= Math.exp(-2.2 * step);
      if (kick) duck.speed += .017 + duck.size * .004;

      const route = .072 + elapsed * .061 - duck.trail * .115;
      duck.angle += step * Math.max(.026, .052 + duck.speed + .34 * (route - duck.angle));
      if (!ready) continue;

      const px = duckX(duck), py = duckY(duck);
      const heading = Math.cos(duck.angle);
      const projectedSpeed = Math.abs(heading) * (.6 + 7 * duck.speed);
      impulse(px + .17 * length * heading, py, 2.3, .085 * projectedSpeed ** 2);
      impulse(px - .17 * length * heading, py, 2.6, -.057 * projectedSpeed ** 2);
      if (kick) {
        impulse(px - .15 * length * heading, py + Math.cos(duck.phase) * length * .1, 1.6, -.19 - 2 * duck.speed);
      }
    }
    // Semi-implicit Euler. Courant number is 0.28 * 34 / 60, below 1/sqrt(2).
    const courant2=(.28*cells*step)**2;
    for (let y=1;y<rows-1;y++) {
      const end=(y+1)*cols-1;
      for (let i=y*cols+1;i<end;i++) {
        const lap=elevation[i-1]+elevation[i+1]+elevation[i-cols]+elevation[i+cols]-4*elevation[i];
        velocity[i]=(velocity[i]+courant2*lap)*damping[i];
      }
    }
    for (let i=0;i<elevation.length;i++) elevation[i]+=velocity[i];
  }
  function sample(x,y) {
    const col=Math.max(0,Math.min(cols-1,Math.round(x/dx)));
    const row=Math.max(0,Math.min(rows-1,Math.round((y-water)/dy)));
    return elevation[row*cols+col];
  }

  function lake(t) {
    const data=pixels.data;
    // The local normal determines whether a facet reflects sky or the dark bank.
    for (let j=1;j<rows-1;j++) {
      for (let i=j*cols+1;i<(j+1)*cols-1;i++) {
        const slope=elevation[i+cols]-elevation[i-cols]+.3*(elevation[i+1]-elevation[i-1]);
        const k=i*4;
        const lit=slope>0;
        data[k]=lit?255-84*night:10;
        data[k+1]=lit?217:12;
        data[k+2]=lit?159+96*night:21;
        data[k+3]=118*Math.abs(slope)/(.85+Math.abs(slope));
      }
    }
    waveContext.putImageData(pixels,0,0);
    ctx.drawImage(sheet,0,water,cols*dx,rows*dy);
    if (ready) for (const duck of flock) {
      const px = duckX(duck), baseY = duckY(duck);
      const front=sample(px+.32*length,baseY), back=sample(px-.32*length,baseY);
      const py=baseY-Math.tanh((front+back)*.17)*dy;
      const pitch=.009*Math.tanh(back-front)-.012*Math.sin(duck.phase);
      const height=length*222/640;
      ctx.save();
      ctx.translate(px,py);
      const heading = Math.cos(duck.angle);
      const profile = .57 + .43 * Math.abs(heading);
      const nearScale = .6 * duck.size * (.92 + .08 * Math.cos(duck.angle));
      ctx.scale(profile * nearScale, nearScale);
      ctx.fillStyle='#16101655';
      ctx.beginPath();
      ctx.ellipse(-length*.035,0,length*.41,length*.029,0,0,tau);
      ctx.fill();
      // Reflect the same plumage in strips displaced by the simulated wave slopes.
      for(let j=0;j<height*.85;j++) {
        const gradient=sample(px,py+j+dy)-sample(px,py+j-dy);
        const offset=2.2*Math.tanh(gradient)+.06*j*Math.sin(2.8*t+j);
        const sy=Math.max(0,Math.min(218,218-(j*1.13+offset)*640/length));
        ctx.globalAlpha=.27*(1-j/(height*.85));
        const facing = .5 + .5 * Math.tanh(heading * 9);
        const opacity = ctx.globalAlpha;
        ctx.globalAlpha = opacity * facing;
        ctx.drawImage(birdImage,0,sy,640,4,-length/2+offset,j-2,length,1.2);
        ctx.scale(-1,1);
        ctx.globalAlpha = opacity * (1-facing);
        ctx.drawImage(birdImage,0,sy,640,4,-length/2-offset,j-2,length,1.2);
        ctx.scale(-1,1);
      }
      const facing = .5 + .5 * Math.tanh(heading * 9);
      const opacity = .92;
      ctx.rotate(pitch);
      ctx.filter='brightness('+(1-.35*night)+') blur(.42px)';
      ctx.globalAlpha = opacity * facing;
      ctx.drawImage(birdImage,-length/2,-height+1,length,height);
      ctx.scale(-1,1);
      ctx.globalAlpha = opacity * (1-facing);
      ctx.drawImage(birdImage,-length/2,-height+1,length,height);
      ctx.restore();
    }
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

  const auroraCanvas = document.createElement('canvas');
  auroraCanvas.width = 800;
  auroraCanvas.height = 220;
  const aurora = auroraCanvas.getContext('2d');

  function drawAurora(time, intensity) {
    if (intensity <= 0 || !aurora) return;
    aurora.clearRect(0, 0, 800, 220);
    aurora.globalCompositeOperation = 'lighter';

    for (let ribbon = 0; ribbon < 3; ribbon++) {
      for (let column = 0; column < 800; column += 2) {
        const u = column / 800;
        const fold = Math.sin(u * 13 + time * .19 + ribbon);
        const shimmer = .65 + .35 * Math.sin(u * 59 - time * .64 + ribbon);
        const edge = 113 + ribbon * 26 - u * 65 + fold * 28 + 8 * Math.sin(u * 29 - time * .34);
        const height = 39 + 38 * (.5 + .5 * fold);
        const fade = Math.sin(Math.PI * u) ** .7 * shimmer;
        const gradient = aurora.createLinearGradient(0, edge - height, 0, edge + 5);
        gradient.addColorStop(0, 'transparent');
        gradient.addColorStop(.29, 'rgba(151,76,231,.22)');
        gradient.addColorStop(.66, 'rgba(49,225,180,.43)');
        gradient.addColorStop(.89, 'rgba(115,255,159,.8)');
        gradient.addColorStop(1, 'transparent');
        aurora.globalAlpha = fade * (1 - ribbon * .17);
        aurora.fillStyle = gradient;
        aurora.fillRect(column, edge - height, 2, height + 5);
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = intensity;
    ctx.drawImage(auroraCanvas, 0, 0, w, h * .48);
    ctx.beginPath();
    ctx.rect(0, water, w, h - water);
    ctx.clip();

    // Mirror the current sky texture. Surface slopes break it into shifting bands.
    const reflectionDepth = h - water;
    for (let row = 0; row < reflectionDepth; row += 2) {
      const distance = row / reflectionDepth;
      const y = water + row;
      const slope = sample(w * .55, y + dy) - sample(w * .55, y - dy);
      const offset = Math.sin(row * .39 - time * 2.1) * (2 + distance * 11) + 7 * Math.tanh(slope);
      const sourceY = Math.max(0, 217 - distance * 220);
      ctx.globalAlpha = intensity * (.46 - .27 * distance) * (.6 + .4 * Math.sin(row * .9 + time * 2) ** 2);
      ctx.drawImage(auroraCanvas, 0, sourceY, 800, 2, offset, y, w, 2);
    }
    ctx.restore();
  }

  function draw() {
    if (!w || !h || !pixels) return;
    const t = clock;
    if (!manual) {
      skyLevel = 62.5 - 62.5 * Math.cos(cycle*tau/52);
      if (Number(slider.value) !== Math.round(skyLevel)) slider.value = Math.round(skyLevel);
    }
    night = Math.min(1, skyLevel / 100);
    const northernLights = skyLevel >= 105;
    const name = northernLights ? 'Northern lights' : night < .28 ? 'Golden hour' :
      night < .64 ? 'Twilight' : night < .9 ? 'Blue hour' : 'Starlight';
    if (controls.firstElementChild.textContent !== name) {
      controls.firstElementChild.textContent = name;
      slider.setAttribute('aria-valuetext',name);
    }
    veil.style.opacity = night;
    nightWater.style.opacity = Math.min(1, Math.max(0, (night - .35) / .58));
    ctx.clearRect(0,0,w,h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const warmth = 1-night;
    const auroraStrength = northernLights ? .62 + .38 * (skyLevel - 105) / 20 : 0;
    drawAurora(t, auroraStrength);
    glow(sunX,sunY,radius*5,'rgba(255,124,39,'+(.2*warmth)+')');
    glow(x*w,y*h,Math.min(w,h)*.32,'rgba(255,199,151,.14)');
    // A cool lunar disc replaces the warm glare at the same point on the ridge.
    ctx.globalAlpha = northernLights ? 0 : night ** 2;
    glow(sunX,sunY,radius*3,'#a1cbff99');
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(moon,sunX-radius,sunY-radius,2*radius,2*radius);
    ctx.globalCompositeOperation = 'lighter';

    const poleX = w*(.73 + (x-.72)*.07), poleY = h*(.21 + (y-.3)*.07);
    const reach = Math.hypot(w*.75,h*.46);
    if (!northernLights) for (const star of stars) {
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
    ctx.fillStyle = `rgb(${255-81*night-42*auroraStrength},${213-6*night+39*auroraStrength},${138+117*night-28*auroraStrength})`;
    for (const wave of waves) {
      if (night > .98) break;
      const pulse = Math.sin(t*(1.4+wave.width)+wave.phase);
      const spread = .045 + wave.y*.13;
      const wx = sunX + (wave.x*spread + pulse*.006 + (x-.72)*wave.y*.035)*h;
      const wy = water + wave.y*(h-water) + pulse*1.6;
      ctx.globalAlpha = (.5+.5*pulse)**3 * (1-Math.abs(wave.x)) * .8 * (1-night);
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
    accumulator+=dt;
    while (accumulator>=step) {
      simulate();
      accumulator-=step;
    }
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
    skyLevel=Number(slider.value);
    draw();
  });
  button.addEventListener('click',()=>{
    playing=!playing;
    if (playing && manual) {
      cycle=Math.acos(1-2*skyLevel/125)*52/tau;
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