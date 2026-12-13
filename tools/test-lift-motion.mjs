import assert from 'node:assert/strict';
import {LiftJourney, liftPosition, positionForLift} from '../lift-motion.mjs';

const cases = [
  ['east','inclined',[1.24,10.72,-1.24],107.2,[6.5,57.63,113.72]],
  ['north','inclined',[-4.6,1.3,-4.6],13,[6.5,57.63,109.25]],
  ['west','inclined',[-1.6,8.9,1.6],89,[6.5,57.63,109.25]],
  ['south','inclined',[4.2,2,4.2],20,[6.5,57.63,109.25]],
  ['summit-left','vertical',[.24,20.1,.08],201,[122.75,271.7]],
  ['summit-right','vertical',[.24,18.75,-.08],187.5,[122.75,271.7]],
];
for (const [id,kind,origin,initialHeightMm,stopsMm] of cases) {
  origin[1]=initialHeightMm/10;
  const spec={id,kind,origin,initialHeightMm,stopsMm};
  const journey=new LiftJourney(initialHeightMm,stopsMm);
  const initial=positionForLift(initialHeightMm,spec);
  initial.forEach((value,i)=>assert.ok(Math.abs(value-origin[i])<1e-10,`${id} initial position`));
  assert.ok(Math.abs(journey.sample(0).heightMm-initialHeightMm)<1e-8);
  for (const z of stopsMm) {
    const position=positionForLift(z,spec);
    assert.ok(Math.abs(position[1]*10-z)<1e-8);
    if(kind==='vertical') assert.deepEqual([position[0],position[2]],[origin[0],origin[2]]);
    assert.ok(Math.abs(journey.sample((journey.findPhase(z)-journey.phase+journey.period)%journey.period).heightMm-z)<1e-7);
  }
  for(let t=0;t<journey.period;t+=.037){const state=journey.sample(t);assert.ok(state.progress>=0&&state.progress<=1);}
  assert.ok(Math.abs(journey.sample(journey.period).heightMm-initialHeightMm)<1e-8);
}
assert.throws(()=>liftPosition(4),RangeError);
assert.throws(()=>liftPosition(116),RangeError);
console.log(`Six trajets et positionnements vérifiés`);
