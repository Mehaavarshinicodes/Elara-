import * as THREE from 'three';

export interface StudioMaterialLibrary {
  ceramicWhite: THREE.MeshStandardMaterial;
  warmSlateBase: THREE.MeshStandardMaterial;
  slateSkirt: THREE.MeshStandardMaterial;
  brushedAluminum: THREE.MeshStandardMaterial;
  graphiteMetal: THREE.MeshStandardMaterial;
  darkLensHousing: THREE.MeshStandardMaterial;
  opticalLensGlass: THREE.MeshPhysicalMaterial;
  studioGlass: THREE.MeshPhysicalMaterial;
  accentBlue: THREE.MeshStandardMaterial;
  accentTeal: THREE.MeshStandardMaterial;
  accentViolet: THREE.MeshStandardMaterial;
  hitProxy: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createStudioMaterials(isSoftwareGl: boolean): StudioMaterialLibrary {
  const ceramicWhite = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.42,
    metalness: 0.08,
  });

  const warmSlateBase = new THREE.MeshStandardMaterial({
    color: 0xdbe3ee,
    roughness: 0.56,
    metalness: 0.14,
  });

  const slateSkirt = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.46,
    metalness: 0.32,
  });

  const brushedAluminum = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.82,
  });

  const graphiteMetal = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.36,
    metalness: 0.72,
  });

  const darkLensHousing = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.22,
    metalness: 0.82,
  });

  const opticalLensGlass = new THREE.MeshPhysicalMaterial({
    color: 0x0284c7,
    roughness: 0.08,
    metalness: 0.1,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.65 : 0.92,
    ior: 1.52,
    thickness: 0.4,
    clearcoat: 1.0,
  });

  const studioGlass = new THREE.MeshPhysicalMaterial({
    color: 0xc7d2fe,
    roughness: 0.08,
    metalness: 0.04,
    transmission: isSoftwareGl ? 0 : 0.78,
    transparent: true,
    opacity: isSoftwareGl ? 0.16 : 0.65,
    ior: 1.48,
    thickness: 0.28,
    clearcoat: 0.9,
    depthWrite: false,
  });

  const accentBlue = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    emissive: 0x2563eb,
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.2,
  });

  const accentTeal = new THREE.MeshStandardMaterial({
    color: 0x0d9488,
    emissive: 0x0d9488,
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.2,
  });

  const accentViolet = new THREE.MeshStandardMaterial({
    color: 0x4f46e5,
    emissive: 0x4f46e5,
    emissiveIntensity: 0.4,
    roughness: 0.26,
    metalness: 0.22,
  });

  const hitProxy = new THREE.MeshBasicMaterial({
    visible: false,
  });

  const all: THREE.Material[] = [
    ceramicWhite,
    warmSlateBase,
    slateSkirt,
    brushedAluminum,
    graphiteMetal,
    darkLensHousing,
    opticalLensGlass,
    studioGlass,
    accentBlue,
    accentTeal,
    accentViolet,
    hitProxy,
  ];

  return {
    ceramicWhite,
    warmSlateBase,
    slateSkirt,
    brushedAluminum,
    graphiteMetal,
    darkLensHousing,
    opticalLensGlass,
    studioGlass,
    accentBlue,
    accentTeal,
    accentViolet,
    hitProxy,
    dispose: () => {
      for (const mat of all) mat.dispose();
    },
  };
}
