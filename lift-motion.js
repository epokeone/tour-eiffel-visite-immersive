// Millimetres in the original 1:1000 model. Ported from AscenseursAnimes/motion.py.
export const LEVELS = [[4,50.10],[18,43.81],[31,37.98],[43,32.60],[50,29.46],
  [57.63,26.15],[66.5,22.94],[76,20],[86,17.28],[96,14.90],[106,12.70],[115.73,10.645]];
export const STOPS = [6.5,57.63,113.7200];
export function liftPosition(heightMm) {
  if (!Number.isFinite(heightMm) || heightMm < STOPS[0] || heightMm > STOPS[2]) throw new RangeError('Height outside inclined lift travel');
  for (let i=1;i<LEVELS.length;i++) {
    const [z0,r0]=LEVELS[i-1], [z1,r1]=LEVELS[i];
    if (heightMm<=z1) {
      const radius=r0+(r1-r0)*(heightMm-z0)/(z1-z0);
      return [radius/10,heightMm/10,-radius/10];
    }
  }
}
const SIGNS = {east:[1,-1], north:[-1,-1], west:[-1,1], south:[1,1]};
/** Preserve the actual exported location; the trajectory supplies displacement. */
export function positionForLift(heightMm, specification) {
  const {origin, initialHeightMm, id, kind} = specification;
  if (kind === 'vertical') return [origin[0], heightMm/10, origin[2]];
  const signs = SIGNS[id];
  if (!signs) throw new Error(`Unknown lift ${id}`);
  const radius = liftPosition(heightMm)[0], initialRadius = liftPosition(initialHeightMm)[0];
  const delta = radius - initialRadius;
  return [origin[0]+signs[0]*delta, heightMm/10, origin[2]+signs[1]*delta];
}
const ease = t => t*t*(3-2*t);

export class LiftJourney {
  constructor(initialHeightMm, stops=STOPS) {
    this.stops=stops;
    this.segments=[];
    const add=(a,b,seconds)=>this.segments.push({a,b,seconds});
    const last=stops.length-1, duration=last===1?19:24;
    add(stops[0],stops[0],1.2);
    for(let i=1;i<stops.length;i++) {
      add(stops[i-1],stops[i],duration*(stops[i]-stops[i-1])/(stops[last]-stops[0]));
      add(stops[i],stops[i],i===last?1.5:1);
    }
    for(let i=last;i>0;i--) {
      add(stops[i],stops[i-1],duration*(stops[i]-stops[i-1])/(stops[last]-stops[0]));
      if(i!==1)add(stops[i-1],stops[i-1],.9);
    }
    this.period=this.segments.reduce((total,segment)=>total+segment.seconds,0);
    this.phase=this.findPhase(initialHeightMm);
  }

  findPhase(heightMm) {
    let offset=0;
    for(const {a,b,seconds} of this.segments) {
      if(b>a && heightMm>=a && heightMm<=b) {
        const target=(heightMm-a)/(b-a);
        let low=0,high=1;
        for(let i=0;i<45;i++) {
          const middle=(low+high)/2;
          if(ease(middle)<target)low=middle;else high=middle;
        }
        return offset+seconds*(low+high)/2;
      }
      offset+=seconds;
    }
    throw new RangeError('Initial cabin height outside travel');
  }

  sample(elapsed) {
    if(!Number.isFinite(elapsed)||elapsed<0)throw new RangeError('Invalid elapsed time');
    let time=(this.phase+elapsed)%this.period;
    for(const {a,b,seconds} of this.segments) {
      if(time<=seconds) {
        const heightMm=a+(b-a)*ease(time/seconds);
        return {heightMm,position:this.stops[0]===STOPS[0]?liftPosition(heightMm):undefined,direction:a===b?'Pause':b>a?'Montée':'Descente',
          progress:(heightMm-this.stops[0])/(this.stops.at(-1)-this.stops[0])};
      }
      time-=seconds;
    }
    throw new Error('Journey segment missing');
  }
}

