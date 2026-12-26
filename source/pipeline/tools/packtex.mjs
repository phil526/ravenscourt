// Pack a character GLB for the game with its textures resized: usage: node packtex.mjs in.glb out.glb [size=2048]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { resample, prune, dedup, quantize, meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]);
const size = Number(process.argv[4] || 2048);
for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'KHR_materials_specular') e.dispose();
await doc.transform(resample({ tolerance: Number(process.env.TOL || 1e-3) }), dedup(), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [size, size], quality: 86 }),
  quantize(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(process.argv[3], doc);
console.log('ok');
