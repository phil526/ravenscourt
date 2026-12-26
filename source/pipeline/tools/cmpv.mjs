import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const [a, b] = await Promise.all(process.argv.slice(2).map(f => io.read(f)));
const pa = a.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('POSITION'), pb = b.getRoot().listMeshes()[0].listPrimitives()[0].getAttribute('POSITION');
let worst = 0; const x = [], y = [];
for (let i = 0; i < pa.getCount(); i += 97) { pa.getElement(i, x); pb.getElement(i, y); worst = Math.max(worst, Math.hypot(x[0]-y[0], x[1]-y[1], x[2]-y[2])); }
const ia = a.getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getArray(), ib = b.getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getArray();
let same = 0; for (let i = 0; i < ia.length; i++) if (ia[i] === ib[i]) same++;
console.log('worst pos diff', worst, 'indices same', same / ia.length);
console.log(a.getRoot().listSkins()[0].listJoints().slice(0,5).map(j=>j.getName()), b.getRoot().listSkins()[0].listJoints().slice(0,5).map(j=>j.getName()));
