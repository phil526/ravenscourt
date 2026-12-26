// Put Blender's skin weights (optional) and animation clips onto the original game model, keeping its compact mesh.
// usage: node graft.mjs original.glb blender.glb out.glb [--weights]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const [orig, src, out] = process.argv.slice(2), weights = process.argv.includes('--weights');
const A = await io.read(orig), B = await io.read(src);
for (const e of A.getRoot().listExtensionsUsed()) if (e.extensionName === 'EXT_meshopt_compression' || e.extensionName === 'KHR_mesh_quantization') e.dispose();
const nodeA = new Map(A.getRoot().listNodes().map(n => [n.getName(), n]));
const buf = A.getRoot().listBuffers()[0];
if (weights) {
  const pa = A.getRoot().listMeshes()[0].listPrimitives()[0], pb = B.getRoot().listMeshes()[0].listPrimitives()[0];
  if (pa.getAttribute('POSITION').getCount() !== pb.getAttribute('POSITION').getCount()) throw new Error('vertex count differs');
  const ja = A.getRoot().listSkins()[0].listJoints().map(j => j.getName()), jb = B.getRoot().listSkins()[0].listJoints().map(j => j.getName());
  const remap = jb.map(n => { const i = ja.indexOf(n); if (i < 0) throw new Error('joint ' + n); return i; });
  const J = pb.getAttribute('JOINTS_0'), W = pb.getAttribute('WEIGHTS_0'), n = J.getCount();
  const jo = new Uint8Array(n * 4), wo = new Float32Array(n * 4), j = [], w = [];
  for (let i = 0; i < n; i++) { J.getElement(i, j); W.getElement(i, w); for (let k = 0; k < 4; k++) { jo[i * 4 + k] = remap[j[k]]; wo[i * 4 + k] = w[k]; } }
  pa.getAttribute('JOINTS_0').setArray(jo); pa.getAttribute('WEIGHTS_0').setArray(wo).setNormalized(false);
}
for (const a of A.getRoot().listAnimations()) a.dispose();
for (const ab of B.getRoot().listAnimations()) {
  const an = A.createAnimation(ab.getName());
  for (const c of ab.listChannels()) {
    const tgt = nodeA.get(c.getTargetNode().getName()); if (!tgt) continue;
    const s = c.getSampler(), path = c.getTargetPath();
    // keep only what moves: rotations that change, and the hips' translation (scale and the other bones' offsets are fixed)
    if (path === 'scale' || path === 'weights') continue;
    if (path === 'translation' && !/hips$/i.test(tgt.getName())) continue;
    { const o = s.getOutput().getArray(), n = s.getOutput().getElementSize(); let moves = false;
      for (let i = n; i < o.length && !moves; i++) if (Math.abs(o[i] - o[i % n]) > 2e-4) moves = true;
      if (!moves && path === 'rotation') { // a still bone: keep it only if it differs from the bind pose (one key)
        const r = tgt.getRotation(); if (Math.abs(r[0]-o[0]) + Math.abs(r[1]-o[1]) + Math.abs(r[2]-o[2]) + Math.abs(r[3]-o[3]) < 1e-3) continue; } }
    const cp = acc => A.createAccessor().setType(acc.getType()).setArray(acc.getArray().slice()).setBuffer(buf);
    const sm = A.createAnimationSampler().setInput(cp(s.getInput())).setOutput(cp(s.getOutput())).setInterpolation(s.getInterpolation());
    an.addSampler(sm).addChannel(A.createAnimationChannel().setTargetNode(tgt).setTargetPath(c.getTargetPath()).setSampler(sm));
  }
}
await io.write(out, A);
console.log('ok', A.getRoot().listAnimations().length, 'clips');
