import * as THREE from './assets/three.module.js';
const $=s=>document.querySelector(s),reduced=matchMedia('(prefers-reduced-motion:reduce)').matches,small=matchMedia('(max-width:819px), (orientation:portrait) and (max-width:1100px)'),TAU=Math.PI*2,STEP=TAU/36,D=()=>small.matches ? .14+.9*STEP : .14;
const memories = [...new Map((window.cloudinaryAlbums || []).flatMap((album) =>
  album.photos.map((photo) => [photo.id, {
    id: photo.id,
    title: album.title,
    place: "The Random Clicks",
    note: "From the " + album.title + " collection.",
    thumbnail: photo.thumbnail,
    url: photo.url,
    source: "collection.html?" + new URLSearchParams({ collection: album.id }),
  }])
)).values()];

for (let i = memories.length - 1; i > 0; i--) {
  const selected = Math.floor(Math.random() * (i + 1));
  [memories[i], memories[selected]] = [memories[selected], memories[i]];
}

const count = memories.length;
const positionLabel = (index) => String(index + 1).padStart(2, "0") + " / " + String(count).padStart(2, "0");
const wrap = (index) => ((index % count) + count) % count;
let view='gallery',current=0,onlySaved=false,saved=new Set();try{saved=new Set(JSON.parse(localStorage.getItem('light-form-cloudinary-favorites')||'[]'))}catch{}let renderer,scene,camera,raycaster,planes=[],groups=[],focus=null,glide=null,pose={th:D()+.16,r:15.25,yaw:-.30,y:1.92,pitch:-.12},target=D(),last=performance.now(),drag=null,moved=false,frame=0;
function notify(text){$('#toast').textContent=text;$('#toast').classList.add('on');clearTimeout(notify.timer);notify.timer=setTimeout(()=>$('#toast').classList.remove('on'),2500)}
function walkPose(th){return{th,r:small.matches?15.4:15.6,yaw:small.matches?-.42:-.30,y:small.matches?1.9:1.92,pitch:small.matches?-.1:-.12}}
function easePose(to, acrossWall=false){glide={from:{...pose},to,start:performance.now(),duration:reduced?0:acrossWall?760:950,acrossWall}}
function stepBack(){if(!focus)return;clearTimeout(focusedWheelSettle);focusedWheelTarget=null;let th=pose.th+D();focus=null;target=th;easePose(walkPose(th));$('#focused-open').hidden=true;$('#hint').innerHTML='SCROLL OR DRAG TO WANDER<br>CLICK A PHOTO TO COME CLOSER'}
function step(d) {
  hideDuringWalk();
  if (!focus) {
    target = (Math.round((target - D()) / STEP) - d) * STEP + D();
    return;
  }
  const side = focus.userData.side;
  const wall = groups.filter((group) => group.userData.side === side);
  const start = wall.indexOf(focus);
  const direction = side === 'outer' ? d : -d;
  for (let offset = 1; offset < wall.length; offset++) {
    const candidate = wall[(start + direction * offset + wall.length) % wall.length];
    if (candidate.userData.art.material.map) {
      focusFrame(candidate, true);
      return;
    }
  }
}
function focusFrame(group, acrossWall=false){let th=group.userData.theta;while(th-pose.th>Math.PI)th-=TAU;while(th-pose.th<-Math.PI)th+=TAU;focus=group;current=group.userData.index;let side=group.userData.side;easePose({th,r:side==='outer'?(small.matches?12.8:13.74):(small.matches?17.4:16.46),yaw:side==='outer'?Math.PI/2:-Math.PI/2,y:small.matches ? .9 : 1.43,pitch:0},acrossWall);$('#hint').innerHTML='SWIPE LEFT OR RIGHT FOR MORE PHOTOS<br>SWIPE UP OR DOWN TO RETURN · CLICK TO ENLARGE';$('#focused-open').hidden=false;$('#memory-counter').textContent=positionLabel(current)}
function gradient(stops,radial=false){const c=document.createElement('canvas');c.width=radial?512:4;c.height=radial?512:256;const x=c.getContext('2d'),g=radial?x.createRadialGradient(256,256,256*12.2/18,256,256,256):x.createLinearGradient(0,0,0,256);stops.forEach(([p,v])=>g.addColorStop(p,v));x.fillStyle=g;x.fillRect(0,0,c.width,c.height);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}
function labelTexture(m,index){const c=document.createElement('canvas');c.width=768;c.height=270;const x=c.getContext('2d');x.fillStyle='#44353f';x.font='500 45px Newsreader,Georgia';x.fillText(m.title,25,90);x.font='italic 35px Newsreader,Georgia';x.fillStyle='#75656a';x.fillText(m.place,25,150);x.font='22px "DM Mono",monospace';x.fillStyle='#9b7979';x.fillText('The Random Clicks',25,211);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}
function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 144;
  canvas.height = 224;
  const ctx = canvas.getContext('2d');

  // Bake the light into the wall so every frame can have its own light pool.
  ctx.save();
  ctx.translate(72, 101);
  ctx.scale(1, 1.48);
  const pool = ctx.createRadialGradient(0, -10, 4, 0, 0, 68);
  pool.addColorStop(0, 'rgba(255,243,212,.92)');
  pool.addColorStop(.41, 'rgba(255,235,199,.66)');
  pool.addColorStop(.72, 'rgba(255,220,173,.27)');
  pool.addColorStop(1, 'rgba(255,216,160,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(-72, -72, 144, 144);
  ctx.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
function addOakFloor(scene, renderer) {
  const geometry = new THREE.CircleGeometry(18, 160);
  const material = new THREE.MeshBasicMaterial({
    map: gradient([[0, '#a38567'], [.55, '#c1a284'], [1, '#ad8e71']], true),
  });
  const floor = new THREE.Mesh(geometry, material);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  new THREE.TextureLoader().load('gallery-oak.jpg', (oak) => {
    oak.colorSpace = THREE.SRGBColorSpace;
    oak.wrapS = oak.wrapT = THREE.MirroredRepeatWrapping;
    oak.repeat.set(14, 14);
    oak.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 12);
    material.map.dispose();
    material.map = oak;
    material.color.set('#c2a98c');
    material.needsUpdate = true;
  });

  // Keep the light fixed in world space so it moves naturally with the camera.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const paint = canvas.getContext('2d');
  const middle = canvas.width / 2;
  const contact = paint.createRadialGradient(middle, middle, middle * 12.2 / 18, middle, middle, middle);
  contact.addColorStop(0, '#24170873');
  contact.addColorStop(.14, '#24170816');
  contact.addColorStop(.39, '#24170800');
  contact.addColorStop(.74, '#24170806');
  contact.addColorStop(1, '#2417087a');
  paint.fillStyle = contact;
  paint.fillRect(0, 0, canvas.width, canvas.height);

  for (const [frames, radius, offset] of [[36, 16.5, 0], [24, 13.35, .5]]) {
    for (let index = 0; index < frames; index++) {
      const angle = (index + offset) * TAU / frames;
      const distance = radius / 18 * middle;
      paint.save();
      paint.translate(middle + Math.cos(angle) * distance, middle + Math.sin(angle) * distance);
      paint.rotate(angle);
      paint.scale(1.6, .85);
      const pool = paint.createRadialGradient(0, 0, 0, 0, 0, 29);
      pool.addColorStop(0, '#ffe1ae50');
      pool.addColorStop(.42, '#ffe1ae27');
      pool.addColorStop(1, '#ffe1ae00');
      paint.fillStyle = pool;
      paint.fillRect(-30, -30, 60, 60);
      paint.restore();
    }
  }
  const lighting = new THREE.CanvasTexture(canvas);
  lighting.colorSpace = THREE.SRGBColorSpace;
  lighting.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 12);
  const reflection = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    map: lighting,
    transparent: true,
    depthWrite: false,
  }));
  reflection.rotation.x = -Math.PI / 2;
  reflection.position.y = .009;
  scene.add(reflection);
}

async function init(){try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor('#bcaa92');$('#gallery').append(renderer.domElement);scene=new THREE.Scene();scene.background=new THREE.Color('#bcaa92');scene.fog=new THREE.Fog('#bcaa92',10,46);camera=new THREE.PerspectiveCamera(56,1,.05,100);raycaster=new THREE.Raycaster();
const outer=new THREE.Mesh(new THREE.CylinderGeometry(18,18,6.2,160,1,true),new THREE.MeshBasicMaterial({map:gradient([[0,'#9a826a'],[.2,'#bcaa92'],[.65,'#bcaa92'],[1,'#9b8067']]),side:THREE.BackSide}));outer.position.y=3.1;scene.add(outer);const inner=new THREE.Mesh(new THREE.CylinderGeometry(12.2,12.2,6.2,120,1,true),new THREE.MeshBasicMaterial({map:gradient([[0,'#a58b73'],[.3,'#d7c4a8'],[.8,'#c5af92'],[1,'#9b8069']])}));inner.position.y=3.1;scene.add(inner);addOakFloor(scene, renderer);
const ceiling=new THREE.Mesh(new THREE.CircleGeometry(18,160),new THREE.MeshBasicMaterial({color:'#ad9982',side:THREE.BackSide}));ceiling.rotation.x=-Math.PI/2;ceiling.position.y=6.2;scene.add(ceiling);
await document.fonts.ready;const halo=haloTexture(),PW=1.36,PH=PW*4/3;
const fixtureBody = new THREE.BoxGeometry(.23,.075,.12);
const fixtureMetal = new THREE.MeshBasicMaterial({color:'#5c4835'});
const fixtureLens = new THREE.MeshBasicMaterial({color:'#ffedc8'});
function makeFrame(theta,r,index,side){const g=new THREE.Group();g.position.set(r*Math.cos(theta),0,r*Math.sin(theta));g.lookAt(side==='outer'?new THREE.Vector3(0,0,0):new THREE.Vector3(g.position.x*2,0,g.position.z*2));g.userData={theta,index,side,requested:null};const glow=new THREE.Mesh(new THREE.PlaneGeometry(PW*2.2,PH*2.2),new THREE.MeshBasicMaterial({map:halo,transparent:true,depthWrite:false,opacity:.92,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));glow.position.set(0,2.12,.018);g.add(glow);
const fixture = new THREE.Mesh(fixtureBody, fixtureMetal);
fixture.position.set(0, 3.14, .085);
g.add(fixture);
const lens = new THREE.Mesh(new THREE.PlaneGeometry(.17, .038), fixtureLens);
lens.position.set(0, 3.12, .15);
g.add(lens);const frame=new THREE.Mesh(new THREE.BoxGeometry(PW+.11,PH+.11,.065),new THREE.MeshBasicMaterial({color:index%3===0?'#c7a17a':'#e4c9a7'}));frame.position.set(0,1.95,.045);g.add(frame);const mat=new THREE.Mesh(new THREE.PlaneGeometry(PW+.055,PH+.055),new THREE.MeshBasicMaterial({color:'#fffaf3'}));mat.position.set(0,1.95,.081);g.add(mat);const art=new THREE.Mesh(new THREE.PlaneGeometry(PW-.035,PH-.035),new THREE.MeshBasicMaterial({color:'#d8c8b4'}));art.position.set(0,1.95,.083);art.userData.group=g;g.add(art);planes.push(art);const label=new THREE.Mesh(new THREE.PlaneGeometry(1.12,1.12*270/768),new THREE.MeshBasicMaterial({map:labelTexture(memories[index],index),transparent:true,depthWrite:false}));label.position.set(-PW/2+.56,1.95-PH/2-.36,.025);g.add(label);g.userData.art=art;g.userData.label=label;scene.add(g);groups.push(g)}
for(let i=0;i<36;i++)makeFrame(i*STEP,17.98,wrap(i),'outer');for(let i=0;i<24;i++)makeFrame((i+.5)*TAU/24,12.22,wrap(i+3),'inner');resize();setTimeout(()=>document.body.classList.add('loaded'),100);easePose(walkPose(D()));tick();}catch(e){console.warn('Gallery fallback:',e);$('#loading').hidden=true;$('#room-fallback').hidden=false;setView('list')}}
function resize(){if(!renderer)return;const r=$('#gallery').getBoundingClientRect();renderer.setSize(r.width,r.height);camera.aspect=r.width/r.height;camera.fov=r.width<r.height?70:56;camera.updateProjectionMatrix()}
const wallTextureLoader = new THREE.TextureLoader();

function syncWallPhotos(angle) {
  for (const group of groups) {
    const data = group.userData;
    if (group === focus) continue;
    const nearestAngle = data.theta + Math.round((angle - data.theta) / TAU) * TAU;
    const index = wrap(-Math.round(nearestAngle / STEP) + (data.side === "inner" ? 19 : 0));
    if (data.requested === index) continue;
    data.requested = index;
    const photo = memories[index];
    wallTextureLoader.load(photo.thumbnail.replace("w_800/", "w_480/"), (texture) => {
      if (data.requested !== index) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const ratio = texture.image.width / texture.image.height;
      if (ratio > .75) {
        texture.repeat.x = .75 / ratio;
        texture.offset.x = (1 - texture.repeat.x) / 2;
      } else {
        texture.repeat.y = ratio / .75;
        texture.offset.y = (1 - texture.repeat.y) / 2;
      }
      data.art.material.map?.dispose();
      data.art.material.map = texture;
      data.art.material.color.set("#ffffff");
      data.art.material.needsUpdate = true;
      data.label.material.map.dispose();
      data.label.material.map = labelTexture(photo, index);
      data.index = index;
    }, undefined, () => {});
  }
}

const cameraDial = $('.camera-dial-wheel');
let previousDialAngle;
let lastDialPulse = -Infinity;
function turnCameraDial(angle) {
  const degrees = angle / STEP * 24;
  if (previousDialAngle !== undefined && Math.abs(degrees - previousDialAngle) < .05) return;
  const crossedNotch = previousDialAngle !== undefined &&
    Math.round(previousDialAngle / 24) !== Math.round(degrees / 24);
  previousDialAngle = degrees;
  cameraDial.style.setProperty('--dial-angle', degrees.toFixed(2) + 'deg');
  if (!reduced && crossedNotch && drag?.pointerType === 'touch' &&
      drag.axis === 'horizontal' && performance.now() - lastDialPulse > 70) {
    if (navigator.vibrate?.(9)) {
      lastDialPulse = performance.now();
      drag.feltNotch = true;
    }
  }
}

function tick(){frame=requestAnimationFrame(tick);if(document.hidden||view!=='gallery')return;const now=performance.now(),dt=Math.min((now-last)/1000,.1);last=now;if(glide){const t=glide.duration?Math.min(1,(now-glide.start)/glide.duration):1;for(const k of ['th','r','yaw','y','pitch']){const power=k==='th'?4:k==='yaw'?2:3,e=glide.acrossWall?t*t*(3-2*t):1-(1-t)**power;pose[k]=glide.from[k]+(glide.to[k]-glide.from[k])*e}if(glide.acrossWall)pose.r+=Math.sin(Math.PI*t)**2*(focus?.userData.side==='outer'?-.22:.22);if(t===1){glide=null;target=pose.th}}else if(focus&&!reduced&&((drag?.axis==='horizontal'&&drag.preview!==undefined)||focusedWheelTarget!==null)){
  const preview = drag?.preview ?? focusedWheelTarget;
  pose.th += (preview - pose.th) * (1 - Math.exp(-dt / .09));
}else if(!focus){pose.th+= (target-pose.th)*(reduced?1:1-Math.exp(-dt/.36));const w=walkPose(pose.th);pose.r=w.r;pose.y=w.y;pose.yaw=w.yaw;pose.pitch=w.pitch}
const {th,r,yaw,y,pitch}=pose;turnCameraDial(th);camera.position.set(r*Math.cos(th),y,r*Math.sin(th));const tangent=new THREE.Vector3(Math.sin(th),0,-Math.cos(th)),normal=new THREE.Vector3(Math.cos(th),0,Math.sin(th));const dir=tangent.multiplyScalar(Math.cos(yaw)).add(normal.multiplyScalar(Math.sin(yaw)));camera.lookAt(camera.position.clone().add(dir).add(new THREE.Vector3(0,pitch,0)));syncWallPhotos(th);renderer.render(scene,camera);if(!focus){const ix=wrap(Math.round(-pose.th/STEP));$('#memory-counter').textContent=positionLabel(ix);$('.progress-line i').style.width=(ix+1)/count*100+'%'}}
function hit(e){if(!camera)return null;const r=$('#gallery').getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);return raycaster.intersectObjects(planes,false).find(({object})=>object.material.map)?.object.userData.group}
let focusedWheelTime = -Infinity;
let wheelTravel = 0;
let wheelAxis;
let wheelUsed = false;
let focusedWheelTarget = null;
let focusedWheelSettle;

function settleFocusedPhoto(angle) {
  if (!focus) return;
  let closest = focus;
  let distance = Infinity;
  for (const group of groups) {
    if (group.userData.side !== focus.userData.side || !group.userData.art.material.map) continue;
    const delta = angle - group.userData.theta;
    const separation = Math.abs(delta - Math.round(delta / TAU) * TAU);
    if (separation < distance) {
      distance = separation;
      closest = group;
    }
  }
  focusFrame(closest, true);
}

$('#gallery').addEventListener('wheel', (event) => {
  if (view !== 'gallery' || event.ctrlKey) return;
  const unit = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? innerWidth : 1;
  const newGesture = event.timeStamp - focusedWheelTime > 160;
  focusedWheelTime = event.timeStamp;
  if (newGesture) {
    wheelTravel = 0;
    wheelAxis = undefined;
    wheelUsed = false;
  }
  event.preventDefault();
  if (wheelUsed) return;
  if (focus) {
    wheelAxis ??= event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) ? 'horizontal' : 'vertical';
    if (wheelAxis === 'vertical') {
      wheelTravel += event.deltaY * unit;
      if (Math.abs(wheelTravel) >= 30) {
        wheelUsed = true;
        clearTimeout(focusedWheelSettle);
        focusedWheelTarget = null;
        stepBack();
      }
      return;
    }
    const direction = focus.userData.side === 'outer' ? 1 : -1;
    focusedWheelTarget = (focusedWheelTarget ?? pose.th) + (event.deltaX || event.deltaY) * unit * direction * .0018;
    if (!reduced) glide = null;
    clearTimeout(focusedWheelSettle);
    focusedWheelSettle = setTimeout(() => {
      const angle = focusedWheelTarget;
      focusedWheelTarget = null;
      if (angle !== null) settleFocusedPhoto(angle);
    }, 150);
    return;
  }
  glide = null;
  target -= event.deltaY * unit * .0016;
}, { passive: false });

const gallery = $('#gallery');
const walkHeader = document.querySelector('header.nav');
let headerTimer;
function showWalkHeader() {
  clearTimeout(headerTimer);
  walkHeader.classList.remove('is-moving');
}
function hideDuringWalk() {
  walkHeader.classList.add('is-moving');
  clearTimeout(headerTimer);
  headerTimer = setTimeout(showWalkHeader, 450);
}
walkHeader.addEventListener('focusin', showWalkHeader);
gallery.addEventListener('wheel', hideDuringWalk, { passive: true });
gallery.addEventListener('pointermove', event => {
  if (drag && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 5) hideDuringWalk();
});
$('#list').addEventListener('scroll', hideDuringWalk, { passive: true });
walkHeader.querySelector('[aria-current="page"]').addEventListener('click', event => {
  event.preventDefault();
  if (view !== 'gallery') setView('gallery');
});
gallery.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !event.isPrimary) return;
  clearTimeout(focusedWheelSettle);
  focusedWheelTarget = null;
  drag = { x: event.clientX, y: event.clientY, th: target, focused: focus, origin: pose.th, pointerType: event.pointerType };
  moved = false;
  gallery.setPointerCapture(event.pointerId);
});

gallery.addEventListener('pointermove', (event) => {
  if (!event.isPrimary) return;
  if (!drag) {
    gallery.style.cursor = hit(event) ? 'pointer' : 'grab';
    return;
  }
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (Math.hypot(dx, dy) <= 6 && !moved) return;
  moved = true;
  drag.axis ??= Math.abs(dx) >= Math.abs(dy) ? 'horizontal' : 'vertical';
  if (drag.focused) {
    if (drag.axis === 'horizontal') {
      if (drag.preview === undefined) {
        drag.origin = pose.th;
        if (!reduced) glide = null;
      }
      const direction = drag.focused.userData.side === 'outer' ? 1 : -1;
      drag.preview = drag.origin - dx * direction * .0025;
    }
    return;
  }
  glide = null;
  target = drag.th + (Math.abs(dx) > Math.abs(dy) ? dx : dy) * (small.matches ? .0042 : .0022);
});

gallery.addEventListener('pointerup', (event) => {
  if (!drag || !event.isPrimary) return;
  const gesture = drag;
  drag = null;
  if (!reduced && gesture.pointerType === 'touch' && gesture.axis === 'horizontal' && !gesture.feltNotch && Math.abs(event.clientX - gesture.x) >= 28) {
    navigator.vibrate?.(12);
  }
  if (gesture.focused && moved) {
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (gesture.axis === 'vertical' && Math.abs(dy) >= 26) stepBack();
    else if (gesture.axis === 'horizontal') settleFocusedPhoto(gesture.preview ?? pose.th);
    else focusFrame(gesture.focused, true);
    return;
  }
  if (moved) return;
  const group = hit(event);
  if (group) {
    if (focus === group && !glide) openPhoto(group.userData.index, group);
    else focusFrame(group);
  } else stepBack();
});
gallery.addEventListener('pointercancel', () => {
  const previousFocus = drag?.focused;
  drag = null;
  if (previousFocus) focusFrame(previousFocus, true);
});
$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);$('#focused-open').onclick=()=>focus&&openPhoto(focus.userData.index,focus);
function card(index) {
  const m = memories[index];
  const button = document.createElement("button");
  button.className = "card";
  const frame = document.createElement("div");
  frame.className = "card-image";
  const image = document.createElement("img");
  image.src = m.thumbnail;
  image.alt = m.title;
  image.loading = "lazy";
  const title = document.createElement("h3");
  title.textContent = m.title;
  const place = document.createElement("p");
  place.textContent = m.place;
  frame.append(image);
  button.append(frame, title, place);
  button.onclick = () => openPhoto(index, image);
  return button;
}
function renderList(){const holder=$('#cards');holder.replaceChildren();const indexes=memories.map((_,i)=>i).filter(i=>!onlySaved||saved.has(memories[i].id));if(!indexes.length){const message=document.createElement('p');message.textContent=onlySaved?'Your shortlist is empty. Open a photograph and tap the heart to save it.':'No gallery photographs are available yet.';holder.append(message)}indexes.forEach(i=>holder.append(card(i)));$('#list-title').innerHTML=onlySaved?'Your saved<br>photographs.':'Selected work.<br>A closer look.'}
function setView(next){view=next;document.body.classList.toggle('shopping',next!=='gallery');$('#list').hidden=next!=='list';$('.gui').inert=next!=='gallery';$('#gallery').inert=next!=='gallery';document.querySelectorAll('.toggle [data-view]').forEach(button=>{const active=button.dataset.view===next;button.classList.toggle('on',active);button.setAttribute('aria-pressed',String(active))});if(next==='list')renderList();else{last=performance.now();resize();if(focus)focusFrame(focus)}}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{onlySaved=false;setView(b.dataset.view)});$('#favorites').onclick=()=>{onlySaved=true;setView('list')};
function updateSaved(){ $('#favorite-count').textContent=memories.filter(photo=>saved.has(photo.id)).length;$('#save-memory').textContent=saved.has(memories[current]?.id)?'♥':'♡';$('#save-memory').setAttribute('aria-pressed',saved.has(memories[current]?.id)?'true':'false');try{localStorage.setItem('light-form-cloudinary-favorites',JSON.stringify([...saved]))}catch{}}
let returnFocus=null;function sourceRect(source){if(source instanceof HTMLElement)return source.getBoundingClientRect();if(source?.isGroup&&camera){const art=source.children.find(x=>x.userData?.group),corners=[[-.6625,-.889],[-.6625,.889],[.6625,-.889],[.6625,.889]].map(([x,y])=>{const v=art.localToWorld(new THREE.Vector3(x,y,0)).project(camera),r=$('#gallery').getBoundingClientRect();return{x:(v.x+1)*r.width/2,y:(1-v.y)*r.height/2+r.top}});const left=Math.min(...corners.map(c=>c.x)),top=Math.min(...corners.map(c=>c.y));return{left,top,width:Math.max(...corners.map(c=>c.x))-left,height:Math.max(...corners.map(c=>c.y))-top}}return null}
function openPhoto(i,source=null){if (!count) return;current=wrap(i);const m=memories[current],dialog=$('#photo-viewer'),first=!dialog.open,r=sourceRect(source);$('#viewer-title').textContent=m.title;$('#viewer-index').textContent=positionLabel(current)+' · SELECTED PHOTOGRAPHS';$('#full-photo').src=m.url;$('#full-photo').alt='Selected photograph — '+m.title;$('#viewer-note').textContent=m.note;$('#viewer-place').textContent=m.place;$('#photo-source').href=m.source;updateSaved();if(first){returnFocus=document.activeElement;dialog.showModal();dialog.querySelector('.close').focus()}if(r&&!reduced&&r.width>0&&r.width<innerWidth*2){requestAnimationFrame(()=>{const dest=$('#full-photo').getBoundingClientRect(),fly=document.createElement('img');fly.src=m.url;fly.className='flyer';Object.assign(fly.style,{left:dest.left+'px',top:dest.top+'px',width:dest.width+'px',height:dest.height+'px'});document.body.append(fly);$('#full-photo').style.opacity='0';const anim=fly.animate([{transform:`translate(${r.left-dest.left}px,${r.top-dest.top}px) scale(${r.width/dest.width},${r.height/dest.height})`},{transform:'none'}],{duration:450,easing:'cubic-bezier(.25,.75,.25,1)'});anim.onfinish=()=>{fly.remove();$('#full-photo').style.opacity='1'}})}}
$('#save-memory').onclick=()=>{saved.has(memories[current]?.id)?saved.delete(memories[current].id):saved.add(memories[current].id);updateSaved();if(view==='list'&&onlySaved)renderList()};$('#photo-prev').onclick=()=>openPhoto(current-1);$('#photo-next').onclick=()=>openPhoto(current+1);$('#photo-viewer .close').onclick=()=>$('#photo-viewer').close();$('#photo-viewer').addEventListener('close',()=>returnFocus?.focus?.({preventScroll:true}));$('#story-dialog .close').onclick=()=>$('#story-dialog').close();document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}}));document.addEventListener('keydown',e=>{if(e.target.matches('textarea,input'))return;if($('#photo-viewer').open){if(e.key==='ArrowRight'){e.preventDefault();openPhoto(current+1)}if(e.key==='ArrowLeft'){e.preventDefault();openPhoto(current-1)}return}if(document.querySelector('dialog[open]'))return;if(e.key==='Escape'){if(focus)stepBack();else if(view!=='gallery')setView('gallery')}if(view==='gallery'&&['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key)){e.preventDefault();step(['ArrowRight','ArrowDown'].includes(e.key)?1:-1)}});addEventListener('resize',resize);document.addEventListener('visibilitychange',()=>last=performance.now());updateSaved();renderList();if(count){init()}else{$('#loading').hidden=true;setView('list')}
