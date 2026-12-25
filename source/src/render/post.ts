// The finishing pass on high quality: a soft bloom so windows, candles and the sun glow, then a gentle grade
// (warm lift, a little extra saturation, a vignette). On low quality (Xbox, phones) the scene is drawn straight
// to the screen with tone mapping and nothing else.

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const Grade = {
  uniforms: { tDiffuse: { value: null }, vignette: { value: 0.32 }, sat: { value: 1.08 }, warm: { value: new THREE.Vector3(1.03, 1.0, 0.96) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vignette; uniform float sat; uniform vec3 warm; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 col = c.rgb * warm; float l = dot(col, vec3(0.2126,0.7152,0.0722)); col = mix(vec3(l), col, sat);
      vec2 q = vUv - 0.5; col *= 1.0 - vignette * smoothstep(0.2, 0.75, dot(q,q) * 2.0); gl_FragColor = vec4(col, c.a); }`,
};

export class Post {
  private composer: EffectComposer | null = null;
  private render: RenderPass | null = null;
  private bloom: UnrealBloomPass | null = null;
  constructor(private renderer: THREE.WebGLRenderer, public enabled: boolean) {
    if (!enabled) return;
    const size = renderer.getSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer);
    this.render = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.28, 0.5, 0.92);
    this.composer.addPass(this.render);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new ShaderPass(Grade));
    this.composer.addPass(new OutputPass());
  }
  setSize(w: number, h: number): void { this.composer?.setSize(w, h); this.bloom?.setSize(w / 2, h / 2); }
  draw(scene: THREE.Scene, cam: THREE.Camera): void {
    if (!this.composer || !this.render) { this.renderer.render(scene, cam); return; }
    this.render.scene = scene; this.render.camera = cam;
    this.composer.render();
  }
}
