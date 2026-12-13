import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const root=process.argv[2];if(!root)throw new Error('Dossier du modèle requis');
const manifest=JSON.parse(readFileSync(join(root,'manifest.json'),'utf8'));
if(manifest.movables.length!==6)throw new Error('Les six ascenseurs sont requis');
const counts={overview:0,detail:0},colors=new Set();
for(const entry of [...manifest.chunks,...manifest.movables.map(m=>m.asset)]){
  const raw=readFileSync(join(root,entry.file));
  if(raw.readUInt32LE(0)!==0x46546c67||raw.readUInt32LE(4)!==2||raw.readUInt32LE(8)!==raw.length||raw.length!==entry.bytes)throw new Error(`GLB invalide : ${entry.file}`);
  const jsonLength=raw.readUInt32LE(12),doc=JSON.parse(raw.subarray(20,20+jsonLength).toString());
  const binStart=28+jsonLength;if(raw.readUInt32LE(20+jsonLength)!==doc.buffers[0].byteLength)throw new Error(`Taille binaire incorrecte : ${entry.file}`);
  let triangles=0,vertices=0;
  for(const primitive of doc.meshes[0].primitives){
    const position=doc.accessors[primitive.attributes.POSITION],indices=doc.accessors[primitive.indices],view=doc.bufferViews[indices.bufferView];
    if(indices.componentType!==5125||indices.count%3)throw new Error(`Indices invalides : ${entry.file}`);
    for(let i=0;i<indices.count;i++){if(raw.readUInt32LE(binStart+(view.byteOffset||0)+i*4)>=position.count)throw new Error(`Indice hors limites : ${entry.file}`);}
    triangles+=indices.count/3;vertices+=position.count;colors.add(doc.materials[primitive.material].name);
  }
  if(triangles!==entry.triangles||vertices!==entry.vertices)throw new Error(`Comptage incorrect : ${entry.file}`);
  if(entry.quality)counts[entry.quality]+=triangles;
}
if(manifest.movables.some(m=>!m.asset.triangles))throw new Error('Cabine sans géométrie');
const mobileTriangles=manifest.movables.reduce((sum,m)=>sum+m.asset.triangles,0);
if(counts.detail+mobileTriangles!==manifest.sourceTriangles)throw new Error('Triangles manquants dans le modèle détaillé');
const result={validated:true,sourceGroups:manifest.sourceGroups,sourceTriangles:manifest.sourceTriangles,chunks:manifest.chunks.length,movables:manifest.movables.length,triangles:counts,materials:colors.size};
writeFileSync(join(root,'validation-couleur.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
