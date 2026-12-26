import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const d = await io.read(process.argv[2]); let tot = 0;
for (const a of d.getRoot().listAnimations()) { let b = 0, n = 0, paths = {};
  for (const c of a.listChannels()) { const s = c.getSampler(); const k = s.getInput().getCount(); b += s.getOutput().getByteLength() + s.getInput().getByteLength(); n++; paths[c.getTargetPath()] = (paths[c.getTargetPath()]||0)+1; }
  tot += b; console.log(a.getName(), n, JSON.stringify(paths), (b/1024).toFixed(0)+'k'); }
console.log('total', (tot/1024).toFixed(0)+'k');
