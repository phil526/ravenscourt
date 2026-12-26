import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(2)) { const d = await io.read(f); const r = d.getRoot();
 console.log(f, 'tex', r.listTextures().map(t => t.getMimeType() + ':' + t.getImage().byteLength + ':' + t.getSize()), 'anims', r.listAnimations().length, 'meshes', r.listMeshes().map(m=>m.listPrimitives().map(p=>p.getAttribute('POSITION').getCount())), 'ext', r.listExtensionsUsed().map(e=>e.extensionName)); }
