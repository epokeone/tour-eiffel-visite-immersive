import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js';
import { TowerModel } from './tower-model.js?v=frises20261213';
import { Lift } from './lift-scene.js?v=20261204h';
import { readFollowOffset, writeFollowOffset } from './follow-camera.js?v=20261204h';

const canvas = document.querySelector('#scene');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, .01, 400);
const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: 'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.4));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
scene.add(new THREE.HemisphereLight(0xe4e9f1, 0x393e47, 1.6));
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-12, 35, 18); scene.add(key);
const rim = new THREE.DirectionalLight(0xb9cce0, 1.1); rim.position.set(12, 22, -15); scene.add(rim);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = .09;
controls.minDistance = .12;
controls.maxDistance = 150;
controls.maxPolarAngle = Math.PI * .92;
controls.autoRotate = document.querySelector('#orbit').classList.contains('active');
controls.autoRotateSpeed = .35;
controls.target.set(0, 16, 0);
camera.position.set(22, 23, 65);
const modelNote = document.querySelector('.stage-note span:last-child');
const tower = new TowerModel(scene, message => { modelNote.textContent = message; });
let lift = null;
const lifts = new Map();
let selectedLiftId = 'east';
const follow = document.querySelector('#liftFollow');
const followOffset = new THREE.Vector3(...readFollowOffset(localStorage));
const views = {
  global: {caption: 'Tour Eiffel 3 · vue d’ensemble', height: 'Du sol au sommet', zone: null,
    min: [-6.25, 0, -6.25], max: [6.25, 33.1037, 6.25], theta: .4, phi: 1.4},
  first: {caption: 'Le premier étage', height: '57 m', zone: 'first',
    min: [-3.8, 4.7, -3.8], max: [3.8, 7.6, 3.8], theta: .35, phi: 1.38},
  second: {caption: 'Le deuxième étage', height: '115 m', zone: 'first',
    min: [-2.2, 10.5, -2.2], max: [2.2, 12.8, 2.2], theta: .4, phi: 1.35},
  summit: {caption: 'Le sommet', height: 'Galerie et antennes', zone: 'summit',
    min: [-1.4, 27.1, -1.4], max: [1.4, 33.1037, 1.4], theta: .4, phi: 1.4}
};
let activeView = 'global';
function frameView(name) {
  if (name === 'lift') { frameLift(false); return; }
  const view = views[name];
  const box = new THREE.Box3(new THREE.Vector3(...view.min), new THREE.Vector3(...view.max));
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const distance = 1.15 * (Math.max(size.y / (2*tan), size.x / (2*tan*camera.aspect)) + size.z / 2);
  controls.target.copy(center);
  camera.position.copy(center).add(new THREE.Vector3(
    distance*Math.sin(view.phi)*Math.sin(view.theta), distance*Math.cos(view.phi), distance*Math.sin(view.phi)*Math.cos(view.theta)));
  controls.update();
}
function applyView(name) {
  follow.checked = false;
  if (lift) lift.route.visible = false;
  activeView = name;
  document.querySelector('.stage').classList.toggle('detail-view', name !== 'global');
  document.querySelectorAll('.view-card').forEach(button => button.classList.toggle('selected', button.dataset.view === name));
  document.querySelector('#viewCaption').textContent = views[name].caption;
  document.querySelector('.caption-height').textContent = views[name].height;
  document.querySelector('.caption-number').textContent = String(Object.keys(views).indexOf(name)+1).padStart(2,'0');
  document.querySelector('.step-count').innerHTML = `${String(Object.keys(views).indexOf(name)+1).padStart(2,'0')} <b>/</b> 04`;
  frameView(name);
  void tower.showZone(views[name].zone);
}
function resize() {
  const bounds = canvas.getBoundingClientRect();
  renderer.setSize(bounds.width, bounds.height, false);
  camera.aspect = bounds.width / bounds.height;
  camera.updateProjectionMatrix();
  // A window resize must not reset the user's follow distance or viewing angle.
  if (activeView !== 'lift') frameView(activeView);
}
new ResizeObserver(resize).observe(canvas);
resize();
document.querySelectorAll('.view-card').forEach(button => button.onclick = () => applyView(button.dataset.view));
function zoom(factor) {
  camera.position.sub(controls.target).multiplyScalar(factor).clampLength(controls.minDistance, controls.maxDistance).add(controls.target);
  controls.update();
  rememberFollowView();
}
document.querySelector('#zoomIn').onclick = () => zoom(.85);
document.querySelector('#zoomOut').onclick = () => zoom(1.15);
document.querySelector('#orbit').onclick = event => {
  controls.autoRotate = event.currentTarget.classList.toggle('active');
};
document.querySelector('#fullscreen').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
const status = document.querySelector('#liftStatus');
const position = document.querySelector('#liftPosition');
const liftList = document.querySelector('#liftList');
const play = document.querySelector('#liftPlay');
const playAll = document.querySelector('#liftPlayAll');
const cabinButton = document.querySelector('#liftView');
const resetButton = document.querySelector('#liftReset');
let speed = 1;
play.disabled = playAll.disabled = cabinButton.disabled = resetButton.disabled = true;
status.textContent = 'Chargement';
function setPlaying(value) {
  if (!lift) return;
  lift.playing = value;
  status.textContent = value ? 'En mouvement' : 'À l’arrêt';
  status.parentElement.classList.toggle('moving', value);
  play.innerHTML = value ? '<span>Ⅱ</span> Mettre en pause' : '<span>▶</span> Lancer l’ascenseur';
  updateLiftReadout();
}
function updateLiftReadout() {
  if (!lift) return;
  const state = lift.state;
  for (const [id, item] of lifts) {
    const row=liftList.querySelector(`[data-lift-id="${id}"]`);
    const input=row.querySelector('input');
    input.value=item.state.heightMm;
    input.setAttribute('aria-valuetext', `${item.state.heightMm.toLocaleString('fr-FR',{maximumFractionDigits:1})} mètres`);
    row.querySelector('output').textContent=`${item.state.heightMm.toLocaleString('fr-FR',{maximumFractionDigits:1})} m`;
    row.classList.toggle('selected',id===selectedLiftId);
    row.querySelector('.lift-row-play').textContent=item.playing?'Ⅱ':'▶';
    row.querySelector('.lift-row-play').setAttribute('aria-label',`${item.playing?'Mettre en pause':'Lancer'} ${item.specification.name}`);
  }
  position.textContent = `${state.heightMm.toLocaleString('fr-FR',{maximumFractionDigits:1})} m · ${lift.playing ? state.direction : 'À l’arrêt'}`;
  document.querySelector('#liftSelectedLabel').textContent=lift.specification.name.toUpperCase();
  status.textContent=lift.playing?state.direction:'À l’arrêt';
  status.parentElement.classList.toggle('moving', !!lift.playing);
  play.innerHTML=lift.playing?'<span>Ⅱ</span> Mettre en pause':'<span>▶</span> Lancer l’ascenseur';
  const allPlaying=lifts.size>0 && [...lifts.values()].every(item=>item.playing);
  playAll.textContent=allPlaying?'Ⅱ  Mettre tous en pause':'▶  Lancer tous les ascenseurs';
  playAll.setAttribute('aria-pressed',String(allPlaying));
}
function rememberFollowView() {
  if (!lift || activeView !== 'lift') return;
  followOffset.copy(camera.position).sub(controls.target);
  const offset = followOffset.toArray();
  writeFollowOffset(localStorage, offset);
  canvas.dataset.followCameraOffset = JSON.stringify(offset);
}
let followSaveTimer;
controls.addEventListener('end', () => {
  clearTimeout(followSaveTimer);
  followSaveTimer = setTimeout(rememberFollowView, 250);
});
function frameLift(captureCurrent = true) {
  if (!lift) return;
  if (captureCurrent && activeView === 'lift') rememberFollowView();
  activeView = 'lift';
  follow.checked = true;
  controls.autoRotate = false;
  document.querySelector('#orbit').classList.remove('active');
  controls.target.copy(lift.position);
  camera.position.copy(lift.position).add(followOffset);
  canvas.dataset.followCameraOffset = JSON.stringify(followOffset.toArray());
  controls.update();
  document.querySelector('.stage').classList.add('detail-view');
  document.querySelectorAll('.view-card').forEach(button => button.classList.remove('selected'));
  document.querySelector('#viewCaption').textContent = lift.specification.name;
  document.querySelector('.caption-height').textContent = lift.specification.kind==='vertical'?'Deuxième étage ↔ sommet':'Sol ↔ deuxième étage';
  document.querySelector('.caption-number').textContent = '↕';
  document.querySelector('.step-count').textContent = 'ASCENSEUR';
  lift.route.visible = true;
  void tower.showZone(lift.specification.kind==='vertical'?'shaft':'base');
}
function selectLift(id) {
  if (!lifts.has(id)) return;
  if (lift) lift.route.visible=false;
  selectedLiftId=id;
  lift=lifts.get(id);
  updateLiftReadout();
  if (follow.checked && activeView==='lift') frameLift(false);
}
play.onclick = () => {
  if (!lift) return;
  if (!lift.playing && follow.checked) frameLift();
  setPlaying(!lift.playing);
  updateLiftReadout();
};
playAll.onclick = () => {
  if (!lifts.size) return;
  const start=![...lifts.values()].every(item=>item.playing);
  follow.checked=false;
  for (const item of lifts.values()) {
    item.route.visible=false;
    item.playing=start;
  }
  updateLiftReadout();
};
document.querySelector('#liftPause').onclick = () => setPlaying(false);
cabinButton.onclick = () => frameLift();
resetButton.onclick = () => { if (!lift) return; rememberFollowView(); setPlaying(false); lift.reset(); updateLiftReadout(); if (follow.checked) frameLift(false); };
follow.onchange = () => { if (!lift) return; lift.route.visible = follow.checked; if (follow.checked) frameLift(); };
document.querySelectorAll('[data-speed]').forEach(button => button.onclick = () => {
  speed=Number(button.dataset.speed);
  document.querySelectorAll('[data-speed]').forEach(option => option.classList.toggle('chosen', option === button));
});
document.querySelector('#sound').hidden = true;
let previous = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  if (now-previous < 1000/30) return;
  const delta = Math.min((now-previous)/1000,.1); previous=now;
  let changed=false;
  for (const item of lifts.values()) if(item.playing) { item.advance(delta*speed); changed=true; }
  if(changed) updateLiftReadout();
  if(lift && follow.checked && activeView === 'lift') {
    camera.position.add(new THREE.Vector3().subVectors(lift.position,controls.target));
    controls.target.copy(lift.position);
  }
  controls.update(delta);
  renderer.render(scene,camera);
}
requestAnimationFrame(animate);
applyView('global');
tower.load().then(() => {
  for (const [id, mobile] of tower.movables) {
    const item=new Lift(mobile.anchor,mobile.specification,tower.root);
    item.playing=false;
    lifts.set(id,item);
    const row=document.createElement('div'); row.className='lift-row'; row.dataset.liftId=id;
    const title=document.createElement('button'); title.className='lift-row-name'; title.textContent=mobile.specification.name;
    title.onclick=()=>selectLift(id);
    const output=document.createElement('output');
    const input=document.createElement('input'); input.type='range'; input.min=mobile.specification.stopsMm[0]; input.max=mobile.specification.stopsMm.at(-1); input.step='.01'; input.setAttribute('aria-label',`Position de ${mobile.specification.name}`);
    input.addEventListener('input',()=>{const height=Number(input.value); selectLift(id); item.playing=false; item.seek(height); updateLiftReadout();});
    const toggle=document.createElement('button'); toggle.className='lift-row-play'; toggle.onclick=()=>{selectLift(id);setPlaying(!item.playing);};
    row.append(title,output,input,toggle);liftList.append(row);
  }
  if (!lifts.has('east')) throw new Error('Cabine Est absente du manifeste');
  selectLift('east');
  play.disabled = playAll.disabled = cabinButton.disabled = resetButton.disabled = false;
  follow.checked = true;
  status.textContent = 'À l’arrêt';
  updateLiftReadout();
}).catch(error => {
  modelNote.textContent='Chargement interrompu · actualisez pour réessayer';
  console.error('Tour Eiffel 3',error);
});



