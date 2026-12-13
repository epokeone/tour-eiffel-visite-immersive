import {createReadStream, readFileSync, mkdirSync, writeFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {MeshoptSimplifier} from 'meshoptimizer';

const [source, mtlPath, previousDir, output, exclusionsPath] = process.argv.slice(2);
if (!output) throw new Error('Usage: node convert-color-high.mjs model.obj materials.mtl previous-assets output');
mkdirSync(output,{recursive:true});
await MeshoptSimplifier.ready;
const previous=JSON.parse(readFileSync(join(previousDir,'manifest.json'),'utf8'));
const oldGroups=JSON.parse(readFileSync(join(previousDir,'conversion-report.json'),'utf8')).groups;
const exclusions=exclusionsPath?JSON.parse(readFileSync(exclusionsPath,'utf8')):null;
const omitted=new Set(exclusions?.matched.map(x=>x.id)??[]);let omittedTriangles=0,omittedGroups=0;
const owner=new Map();
for(const movable of previous.movables) for(const id of movable.sourceGroupIds) {
  if(owner.has(id)) throw new Error(`Duplicate movable group ${id}`);
  owner.set(id,movable);
}
const materials=new Map();let materialName='';
for(const line of readFileSync(mtlPath,'utf8').split(/\r?\n/)) {
  if(line.startsWith('newmtl ')) { materialName=line.slice(7).trim(); materials.set(materialName,[.6,.6,.6]); }
  if(line.startsWith('Kd ') && materialName) materials.set(materialName,line.slice(3).trim().split(/\s+/).map(Number));
}
const srgb=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
const chunks=[], buckets=new Map(), mobileParts=new Map();
let globalVertices=0, globalNormals=0, vertexStart=0, normalStart=0, position=[], normals=[], name='', currentMaterial='', faces=new Map(), groupIndex=-1, triangles=0, sourceBytes=0, lastReport=Date.now();
const size=statSync(source).size;

function bounds(p){let min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<p.length;i++){let k=i%3;min[k]=Math.min(min[k],p[i]);max[k]=Math.max(max[k],p[i]);}return{min,max};}
function glb(parts,file,origin=null) {
  const grouped=new Map();
  for(const part of parts){if(!grouped.has(part.material))grouped.set(part.material,[]);grouped.get(part.material).push(part);}
  const views=[],accessors=[],primitives=[],mats=[],buffers=[];let offset=0;
  function addBuffer(typed,target){let raw=Buffer.from(typed.buffer,typed.byteOffset,typed.byteLength);let pad=(4-raw.length%4)%4;views.push({buffer:0,byteOffset:offset,byteLength:raw.length,target});buffers.push(raw);if(pad)buffers.push(Buffer.alloc(pad));offset+=raw.length+pad;return views.length-1;}
  let totalVertices=0,totalTriangles=0,wholeMin=[Infinity,Infinity,Infinity],wholeMax=[-Infinity,-Infinity,-Infinity];
  for(const [material,items] of grouped){
    let nv=items.reduce((n,x)=>n+x.positions.length/3,0),ni=items.reduce((n,x)=>n+x.indices.length,0);
    const p=new Float32Array(nv*3),n=new Float32Array(nv*3),ix=new Uint32Array(ni);let v=0,j=0;
    for(const item of items){for(let k=0;k<item.positions.length;k++)p[v*3+k]=item.positions[k]-(origin?origin[k%3]:0);n.set(item.normals,v*3);for(const index of item.indices)ix[j++]=index+v;v+=item.positions.length/3;}
    let b=bounds(p);for(let k=0;k<3;k++){wholeMin[k]=Math.min(wholeMin[k],b.min[k]);wholeMax[k]=Math.max(wholeMax[k],b.max[k]);}
    const pi=addBuffer(p,34962),nn=addBuffer(n,34962),ii=addBuffer(ix,34963),base=accessors.length;
    accessors.push({bufferView:pi,componentType:5126,count:nv,type:'VEC3',...b},{bufferView:nn,componentType:5126,count:nv,type:'VEC3'},{bufferView:ii,componentType:5125,count:ni,type:'SCALAR'});
    const color=(materials.get(material)||[.6,.6,.6]).map(srgb),glass=/verre|vitrage/i.test(material);
    mats.push({name:material,pbrMetallicRoughness:{baseColorFactor:[...color,glass?.48:1],metallicFactor:glass?0:.12,roughnessFactor:glass?.25:.78},doubleSided:true,...(glass?{alphaMode:'BLEND'}:{})});
    primitives.push({attributes:{POSITION:base,NORMAL:base+1},indices:base+2,material:mats.length-1});totalVertices+=nv;totalTriangles+=ni/3;
  }
  const binary=Buffer.concat(buffers),doc={asset:{version:'2.0',generator:'Eiffel couleur haute'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives}],materials:mats,buffers:[{byteLength:binary.length}],bufferViews:views,accessors};
  let payload=Buffer.from(JSON.stringify(doc));payload=Buffer.concat([payload,Buffer.alloc((4-payload.length%4)%4,32)]);
  const head=Buffer.alloc(20);head.writeUInt32LE(0x46546c67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(28+payload.length+binary.length,8);head.writeUInt32LE(payload.length,12);head.writeUInt32LE(0x4e4f534a,16);
  const bh=Buffer.alloc(8);bh.writeUInt32LE(binary.length,0);bh.writeUInt32LE(0x004e4942,4);writeFileSync(join(output,file),Buffer.concat([head,payload,bh,binary]));
  return{file,vertices:totalVertices,triangles:totalTriangles,bytes:28+payload.length+binary.length,bounds:{min:wholeMin,max:wholeMax}};
}
function flush(key){const bucket=buckets.get(key);if(!bucket?.parts.length)return;const file=`${key}-${String(chunks.filter(c=>c.key===key).length+1).padStart(3,'0')}.glb`;chunks.push({...glb(bucket.parts,file),key,zone:bucket.zone,quality:bucket.quality});bucket.parts=[];bucket.indices=0;}
function finish(){
  if(!position.length&&!faces.size)return;
  if(groupIndex<0||!faces.size)throw new Error(`Empty group ${name}`);
  if(omitted.has(groupIndex)){if(owner.has(groupIndex))throw Error('Exclusion intersects cabin');omittedTriangles+=[...faces.values()].reduce((s,refs)=>s+refs.length/6,0);omittedGroups++;position=[];normals=[];faces=new Map();return;}
  const movable=owner.get(groupIndex);
  if(movable && (!oldGroups[groupIndex] || oldGroups[groupIndex].name!==name))throw new Error(`Cabin group changed at ${groupIndex}: ${name}`);
  const objBounds=bounds(new Float32Array(position));
  if(movable){const previousBounds=movable.asset.bounds;for(let k=0;k<3;k++)if(objBounds.min[k]<movable.origin[k]+previousBounds.min[k]-.005||objBounds.max[k]>movable.origin[k]+previousBounds.max[k]+.005)throw Error(`Cabin geometry outside verified bounds: ${movable.id} / ${name}`);}const center=(objBounds.min[1]+objBounds.max[1])/2;const zone=center<5.4?'base':center<12.5?'first':center<27.4?'shaft':'summit';
  for(const [mat,refs] of faces){
    const map=new Map(),p=[],n=[],raw=[];
    for(let i=0;i<refs.length;i+=2){const vi=refs[i],ni=refs[i+1],key=vi+':'+ni;let index=map.get(key);if(index===undefined){index=p.length/3;map.set(key,index);p.push(position[vi*3],position[vi*3+1],position[vi*3+2]);n.push(normals[ni*3],normals[ni*3+1],normals[ni*3+2]);}raw.push(index);}
    const vertices=new Float32Array(p),normal=new Float32Array(n),original=new Uint32Array(raw);triangles+=original.length/3;
    for(const quality of movable?['mobile']:['overview','detail']){
      let simplified=original;
      if(quality==='overview'&&original.length>96)[simplified]=MeshoptSimplifier.simplify(original,vertices,3,Math.max(36,Math.floor(original.length*.08/3)*3),.005,['ErrorAbsolute']);
      const ix=new Uint32Array(simplified),[remap,count]=MeshoptSimplifier.compactMesh(ix),cp=new Float32Array(count*3),cn=new Float32Array(count*3);
      for(let i=0;i<remap.length;i++)if(remap[i]!==0xffffffff){cp.set(vertices.subarray(i*3,i*3+3),remap[i]*3);cn.set(normal.subarray(i*3,i*3+3),remap[i]*3);}
      const part={material:mat,positions:cp,normals:cn,indices:ix};
      if(movable){if(!mobileParts.has(movable.id))mobileParts.set(movable.id,[]);mobileParts.get(movable.id).push(part);}
      else {const key=`${quality}-${zone}`;if(!buckets.has(key))buckets.set(key,{parts:[],indices:0,zone,quality});const b=buckets.get(key);b.parts.push(part);b.indices+=ix.length;if(b.indices>=750000)flush(key);}
    }
  }
  position=[];normals=[];faces=new Map();
}
function line(s){
  if(s.startsWith('g ')){finish();groupIndex++;name=Buffer.from(s.slice(2).trim()).toString('utf8');vertexStart=globalVertices;normalStart=globalNormals;}
  else if(s.startsWith('v ')){const [x,y,z]=s.slice(2).trim().split(/\s+/).map(Number);position.push(x,z,-y);globalVertices++;}
  else if(s.startsWith('vn ')){const [x,y,z]=s.slice(3).trim().split(/\s+/).map(Number);normals.push(x,z,-y);globalNormals++;}
  else if(s.startsWith('usemtl '))currentMaterial=s.slice(7).trim();
  else if(s.startsWith('f ')){
    const face=s.slice(2).trim().split(/\s+/);if(face.length!==3)throw new Error(`Non-triangle in ${name}`);if(!faces.has(currentMaterial))faces.set(currentMaterial,[]);const out=faces.get(currentMaterial);
    for(const token of face){const fields=token.split('/'),v=Number(fields[0])-vertexStart-1,n=Number(fields[2])-normalStart-1;if(v<0||v>=position.length/3||n<0||n>=normals.length/3)throw new Error(`Cross-group index in ${name}: ${token}`);out.push(v,n);}
  }
}
let pending='';
for await(const buffer of createReadStream(source,{encoding:'utf8',highWaterMark:1024*1024})){
  sourceBytes+=Buffer.byteLength(buffer);pending+=buffer;let from=0,to;while((to=pending.indexOf('\n',from))!==-1){line(pending.slice(from,to).trimEnd());from=to+1;}pending=pending.slice(from);
  if(Date.now()-lastReport>10000){global.gc?.();console.log(JSON.stringify({percent:Math.round(sourceBytes/size*100),groups:groupIndex,triangles,rssMiB:Math.round(process.memoryUsage().rss/1048576)}));lastReport=Date.now();}
}
if(pending.trim())line(pending.trimEnd());finish();for(const key of buckets.keys())flush(key);
const movables=previous.movables.map(m=>{const parts=mobileParts.get(m.id);if(!parts?.length)throw new Error(`Missing movable ${m.id}`);return{...m,asset:glb(parts,`lift-${m.id}.glb`,m.origin)};});
if(omittedGroups!==omitted.size)throw Error('Not all exclusions applied');
const highSource=source.includes('haute-couleur');
const manifest={source:`Tour Eiffel 3 — export qualité ${highSource?'haute':'moyenne'} couleur`,sourceRefinement:highSource?'high':'medium',sourceBytes:size,sourceGroups:groupIndex+1,sourceTriangles:triangles,qualities:[{name:'overview',ratio:.08},{name:'detail',ratio:1}],chunks,movables,bounds:previous.bounds,created:new Date().toISOString(),excludedGroups:omittedGroups,excludedTriangles:omittedTriangles,revision:exclusions?.revision??'couleur-haute-20261212'};
writeFileSync(join(output,'manifest.json'),JSON.stringify(manifest,null,2));
console.log(JSON.stringify({complete:true,groups:groupIndex+1,sourceTriangles:triangles,chunks:chunks.length,movables:movables.length,overviewTriangles:chunks.filter(x=>x.quality==='overview').reduce((n,x)=>n+x.triangles,0),detailTriangles:chunks.filter(x=>x.quality==='detail').reduce((n,x)=>n+x.triangles,0)}));


