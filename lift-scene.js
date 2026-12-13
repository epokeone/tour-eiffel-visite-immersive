import * as THREE from 'three';
import { LiftJourney, positionForLift, LEVELS } from './lift-motion.js?v=20261204h';

/** Move the extracted original cabin as one rigid assembly, keeping it horizontal. */
export class Lift {
  constructor(anchor, specification, sceneRoot) {
    this.anchor=anchor;
    this.specification=specification;
    this.journey=new LiftJourney(specification.initialHeightMm, specification.stopsMm);
    this.elapsed=0;
    this.state=this.journey.sample(0);
    const stops=specification.stopsMm;
    const heights=[stops[0],...(specification.kind==='vertical'?[]:LEVELS.map(level=>level[0]).filter(height=>height>stops[0]&&height<stops.at(-1))),stops.at(-1)];
    const geometry=new THREE.BufferGeometry().setFromPoints(heights.map(height=>new THREE.Vector3(...positionForLift(height,specification))));
    this.route=new THREE.Line(geometry,new THREE.LineBasicMaterial({color:0xc2a576}));
    this.route.visible=false;
    sceneRoot.add(this.route);
    this.apply();
  }
  apply() {
    this.state=this.journey.sample(this.elapsed);
    this.anchor.position.set(...positionForLift(this.state.heightMm,this.specification));
    return this.state;
  }
  advance(delta) { this.elapsed+=delta; return this.apply(); }
  reset() { this.elapsed=0; return this.apply(); }
  seek(heightMm) {
    const phase=this.journey.findPhase(heightMm);
    this.elapsed=(phase-this.journey.phase+this.journey.period)%this.journey.period;
    return this.apply();
  }
  get position() { return this.anchor.position; }
}

