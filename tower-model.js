import * as THREE from 'three';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';

const assetRoot = './assets/tour-complete-couleur-haute-20261213-frises/';

/** Load every exported object at overview quality, then replace one zone on demand. */
export class TowerModel {
  constructor(scene, notify) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.notify = notify;
    this.loader = new GLTFLoader();
    this.overview = new Map();
    this.detail = null;
    this.request = 0;
    this.desiredZone = null;
    this.movables = new Map();
  }

  async load() {
    const response = await fetch(`${assetRoot}manifest.json`);
    if (!response.ok) throw new Error(`Manifest HTTP ${response.status}`);
    this.manifest = await response.json();
    const overviewChunks = this.manifest.chunks.filter(chunk => chunk.quality === 'overview');
    let loaded = 0;
    for (const chunk of overviewChunks) {
      const object = await this.loadChunk(chunk);
      if (!this.overview.has(chunk.zone)) {
        const zone = new THREE.Group();
        this.root.add(zone);
        this.overview.set(chunk.zone, zone);
      }
      this.overview.get(chunk.zone).add(object);
      this.notify(`Chargement de la tour · ${Math.round(++loaded / overviewChunks.length * 100)} %`);
    }
    for (const specification of this.manifest.movables ?? []) {
      const anchor = new THREE.Group();
      anchor.name = specification.name;
      anchor.position.set(...specification.origin);
      anchor.add(await this.loadChunk(specification.asset));
      this.root.add(anchor);
      this.movables.set(specification.id, {anchor, specification});
    }
    this.ready = true;
    await this.showZone(this.desiredZone);
    return this.manifest;
  }

  async loadChunk(chunk) {
    const {scene} = await this.loader.loadAsync(assetRoot + chunk.file);
    scene.traverse(child => {
      if (!child.isMesh) return;
      for (const material of (Array.isArray(child.material)?child.material:[child.material])) {
        material.side=THREE.DoubleSide;
        if(material.transparent) material.depthWrite=false;
      }
    });
    return scene;
  }

  disposeGroup(group) {
    group.traverse(child => { if (child.isMesh) { child.geometry.dispose(); for(const material of (Array.isArray(child.material)?child.material:[child.material])) material.dispose(); } });
    group.removeFromParent();
    group.clear();
  }

  async showZone(zone) {
    this.desiredZone = zone;
    if (!this.ready) return;
    if (zone && this.detail?.userData.zone === zone) {
      this.notify('TOUR EIFFEL 3 · DÉTAILS RAPPROCHÉS');
      return;
    }
    const request = ++this.request;
    if (this.detail) { this.disposeGroup(this.detail); this.detail = null; }
    for (const group of this.overview.values()) group.visible = true;
    if (!zone) { this.notify('TOUR EIFFEL 3 · MODÈLE COMPLET'); return; }
    const detail = new THREE.Group();
    const chunks = this.manifest.chunks.filter(chunk => chunk.quality === 'detail' && chunk.zone === zone);
    try {
      for (let i=0; i<chunks.length; i++) {
        const object = await this.loadChunk(chunks[i]);
        if (request !== this.request) {
          this.disposeGroup(object); this.disposeGroup(detail); return;
        }
        detail.add(object);
        this.notify(`Affinage des détails · ${Math.round((i+1) / chunks.length * 100)} %`);
        // Yield between chunks so controls stay responsive during loading.
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      if (chunks.length) {
        this.overview.get(zone).visible = false;
        detail.userData.zone = zone;
        this.detail = detail;
        this.root.add(detail);
      }
      this.notify('TOUR EIFFEL 3 · DÉTAILS RAPPROCHÉS');
    } catch (error) {
      this.disposeGroup(detail);
      if (request === this.request) this.notify('Tour visible · détails indisponibles, cliquez pour réessayer');
      console.error('Chargement du détail', error);
    }
  }
}


