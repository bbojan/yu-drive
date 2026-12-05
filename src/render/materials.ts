import * as pc from 'playcanvas';
import * as S from './shaders';

const ATTR_WORLD = { aPosition: pc.SEMANTIC_POSITION, aUv: pc.SEMANTIC_TEXCOORD0, aColor: pc.SEMANTIC_COLOR };

const ADDITIVE = () => new pc.BlendState(true, pc.BLENDEQUATION_ADD, pc.BLENDMODE_ONE, pc.BLENDMODE_ONE, pc.BLENDEQUATION_ADD, pc.BLENDMODE_ZERO, pc.BLENDMODE_ONE);
const ALPHA_KEEP_DST_A = () => new pc.BlendState(true, pc.BLENDEQUATION_ADD, pc.BLENDMODE_SRC_ALPHA, pc.BLENDMODE_ONE_MINUS_SRC_ALPHA, pc.BLENDEQUATION_ADD, pc.BLENDMODE_ZERO, pc.BLENDMODE_ONE);

export function worldMaterial(tex: pc.Texture, alphaTest = 0, doubleSided = false, emit = 0) {
  const m = new pc.ShaderMaterial({ uniqueName: 'ps2world', vertexGLSL: S.worldVS, fragmentGLSL: S.worldFS, attributes: ATTR_WORLD });
  m.setParameter('u_tex', tex);
  m.setParameter('u_alphaTest', alphaTest);
  m.setParameter('u_emit', emit);
  m.cull = doubleSided ? pc.CULLFACE_NONE : pc.CULLFACE_BACK;
  m.update();
  return m;
}

export function roadMaterial(tex: pc.Texture) {
  const m = new pc.ShaderMaterial({ uniqueName: 'ps2road', vertexGLSL: S.worldVS, fragmentGLSL: S.roadFS, attributes: ATTR_WORLD });
  m.setParameter('u_tex', tex);
  m.cull = pc.CULLFACE_BACK;
  m.update();
  return m;
}

export function carMaterial(paint: number[], atlas?: pc.Texture) {
  const m = new pc.ShaderMaterial({
    uniqueName: 'ps2car', vertexGLSL: S.carVS, fragmentGLSL: S.carFS,
    attributes: { aPosition: pc.SEMANTIC_POSITION, aNormal: pc.SEMANTIC_NORMAL, aColor: pc.SEMANTIC_COLOR },
  });
  m.setParameter('u_paint', paint);
  m.setParameter('u_shade', 1);
  m.setParameter('u_brake', 0);
  if (atlas) m.setParameter('u_atlas', atlas);
  m.cull = pc.CULLFACE_BACK;
  m.update();
  return m;
}

export function skyMaterial(clouds: pc.Texture) {
  const m = new pc.ShaderMaterial({ uniqueName: 'ps2sky', vertexGLSL: S.skyVS, fragmentGLSL: S.skyFS, attributes: { aPosition: pc.SEMANTIC_POSITION } });
  m.setParameter('u_cloudTex', clouds);
  m.cull = pc.CULLFACE_FRONT;
  m.depthWrite = false;
  m.update();
  return m;
}

export function shaftMaterial() {
  const m = new pc.ShaderMaterial({
    uniqueName: 'ps2shaft', vertexGLSL: S.shaftVS, fragmentGLSL: S.shaftFS,
    attributes: { aPosition: pc.SEMANTIC_POSITION, aNormal: pc.SEMANTIC_NORMAL, aUv: pc.SEMANTIC_TEXCOORD0 },
  });
  m.blendState = ADDITIVE();
  m.depthWrite = false;
  m.cull = pc.CULLFACE_NONE;
  m.update();
  return m;
}

export function rainMaterial() {
  const m = new pc.ShaderMaterial({
    uniqueName: 'ps2rain', vertexGLSL: S.rainVS, fragmentGLSL: S.rainFS,
    attributes: { aPosition: pc.SEMANTIC_POSITION, aUv: pc.SEMANTIC_TEXCOORD0 },
  });
  m.blendState = ADDITIVE();
  m.depthWrite = false;
  m.cull = pc.CULLFACE_NONE;
  m.update();
  return m;
}

export function blobMaterial() {
  const m = new pc.ShaderMaterial({
    uniqueName: 'ps2blob', vertexGLSL: S.blobVS, fragmentGLSL: S.blobFS,
    attributes: { aPosition: pc.SEMANTIC_POSITION, aUv: pc.SEMANTIC_TEXCOORD0 },
  });
  m.blendState = ALPHA_KEEP_DST_A();
  m.depthWrite = false;
  m.depthBias = -1;
  m.slopeDepthBias = -1;
  m.update();
  return m;
}

export function postMaterial() {
  const m = new pc.ShaderMaterial({ uniqueName: 'ps2post', vertexGLSL: S.postVS, fragmentGLSL: S.postFS, attributes: { aPosition: pc.SEMANTIC_POSITION } });
  m.depthTest = false;
  m.depthWrite = false;
  m.cull = pc.CULLFACE_NONE;
  m.update();
  return m;
}

export function waterMaterial(ripples: pc.Texture) {
  const m = new pc.ShaderMaterial({ uniqueName: 'ps2water', vertexGLSL: S.worldVS, fragmentGLSL: S.waterFS, attributes: ATTR_WORLD });
  m.setParameter('u_tex', ripples);
  m.cull = pc.CULLFACE_NONE;
  m.update();
  return m;
}

export function glowMaterial() {
  const m = new pc.ShaderMaterial({ uniqueName: 'ps2glow', vertexGLSL: S.worldVS, fragmentGLSL: S.glowFS, attributes: ATTR_WORLD });
  m.blendState = ADDITIVE();
  m.depthWrite = false;
  m.cull = pc.CULLFACE_NONE;
  m.update();
  return m;
}
