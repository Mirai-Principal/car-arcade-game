import { Injectable } from '@angular/core';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

@Injectable({ providedIn: 'root' })
export class AssetLoaderService {
  private readonly loader = new GLTFLoader();
  private readonly baseUrl = '/kenney_racing-kit/Models/GLTF%20format/';
  private readonly cache = new Map<string, Promise<THREE.Group | null>>();

  private loadRaw(filename: string): Promise<THREE.Group | null> {
    const existing = this.cache.get(filename);
    if (existing) return existing;

    const promise = new Promise<THREE.Group | null>((resolve) => {
      this.loader.load(
        `${this.baseUrl}${filename}`,
        (gltf) => {
          resolve(gltf.scene);
        },
        undefined,
        (err) => {
          console.warn(`[AssetLoader] Could not load ${filename}:`, err);
          resolve(null);
        },
      );
    });

    this.cache.set(filename, promise);
    return promise;
  }

  async loadCarModel(filename: string, tintHex?: number): Promise<THREE.Group> {
    const raw = await this.loadRaw(filename);
    const wrapper = new THREE.Group();

    if (!raw) {
      // Clean fallback kart box in case a model fails to load
      const geom = new THREE.BoxGeometry(2.0, 0.9, 3.3);
      geom.userData['disposeGeometry'] = true;
      const mat = new THREE.MeshStandardMaterial({ color: tintHex ?? 0xef4444, roughness: 0.35, metalness: 0.2 });
      mat.userData['disposeMaterial'] = true;
      const body = new THREE.Mesh(geom, mat);
      body.position.y = 0.65;
      body.castShadow = true;
      wrapper.add(body);
      return wrapper;
    }

    const clone = raw.clone(true);

    // Optional tint for AI-only variants
    if (tintHex !== undefined) {
      const tintColor = new THREE.Color(tintHex);
      clone.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => this.tintBodyMaterial(m, tintColor));
          } else if (mesh.material) {
            mesh.material = this.tintBodyMaterial(mesh.material, tintColor);
          }
        }
      });
    }

    // Enable shadows
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    // Normalize orientation & scale so longest horizontal axis is ~3.6 units and rests at y=0
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const center = new THREE.Vector3();
    box.getCenter(center);

    clone.position.set(-center.x, -box.min.y, -center.z);

    const inner = new THREE.Group();
    inner.add(clone);

    const maxHoriz = Math.max(size.x, size.z) || 1;
    const scale = 3.65 / maxHoriz;
    inner.scale.setScalar(scale);

    // Kenney raceCar*.glb face along -Z or +Z depending on export.
    // Ensure car length runs along Z axis (nose facing +Z).
    if (size.x > size.z) {
      inner.rotation.y = Math.PI * 0.5;
    } else {
      // Kenney GLTF race cars face +Z by default (rear wing at -Z, front nose at +Z)
      inner.rotation.y = 0;
    }

    wrapper.add(inner);
    return wrapper;
  }

  private tintBodyMaterial(material: THREE.Material, tintColor: THREE.Color): THREE.Material {
    const cloned = material.clone();
    cloned.userData['disposeMaterial'] = true;
    if (cloned instanceof THREE.MeshStandardMaterial) {
      const matName = (cloned.name || '').toLowerCase();
      // Only tint bright/white body panels so tires, windows, and chrome stay natural
      const luminance = cloned.color.r * 0.299 + cloned.color.g * 0.587 + cloned.color.b * 0.114;
      if (matName.includes('body') || matName.includes('car') || (luminance > 0.65 && !matName.includes('glass') && !matName.includes('window'))) {
        cloned.color.copy(tintColor);
      }
    }
    return cloned;
  }

  async loadPropModel(filename: string, scale = 1): Promise<THREE.Group | null> {
    const raw = await this.loadRaw(filename);
    if (!raw) return null;

    const clone = raw.clone(true);
    clone.scale.setScalar(scale);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return clone;
  }

  disposeObjectResources(root: THREE.Object3D): void {
    root.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      if (mesh.geometry?.userData?.['disposeGeometry']) {
        mesh.geometry.dispose();
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const mat of mats) {
        if (mat.userData?.['disposeMaterial']) {
          mat.dispose();
        }
      }
    });
  }
}
