import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(2)) { const d = await io.read(f);
 for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) console.log(f, p.listSemantics().map(s => s + ':' + p.getAttribute(s).getComponentType() + 'x' + p.getAttribute(s).getElementSize()).join(' '), 'idx', p.getIndices()?.getCount(), p.getIndices()?.getComponentType()); }
