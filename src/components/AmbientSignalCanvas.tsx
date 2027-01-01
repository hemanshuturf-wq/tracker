import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface AmbientSignalCanvasProps {
  variant?: 'login' | 'dashboard';
  className?: string;
}

/**
 * Lightweight, GPU-accelerated Three.js telemetry background.
 * - Caps DPR at 1.5 for smooth 60fps on laptops & phones.
 * - Auto-pauses when tab is hidden or prefers-reduced-motion is set.
 * - Properly disposes geometry, materials, and WebGL renderer on unmount.
 */
export function AmbientSignalCanvas({
  variant = 'dashboard',
  className = '',
}: AmbientSignalCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: variant === 'login',
        powerPreference: 'low-power',
      });
    } catch {
      // Gracefully fall back to CSS grid if WebGL is unavailable.
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 100);
    camera.position.set(0, variant === 'login' ? 0.2 : 2.6, variant === 'login' ? 6.2 : 8.5);

    const disposables: Array<{ dispose: () => void }> = [];

    // Root group for smooth mouse parallax
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    if (variant === 'login') {
      // Precision wireframe core + dual orbital telemetry rings
      const icoGeo = new THREE.IcosahedronGeometry(1.75, 1);
      const wireGeo = new THREE.WireframeGeometry(icoGeo);
      const wireMat = new THREE.LineBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.28,
      });
      const wireMesh = new THREE.LineSegments(wireGeo, wireMat);
      rootGroup.add(wireMesh);

      const innerGeo = new THREE.OctahedronGeometry(0.92, 0);
      const innerWireGeo = new THREE.WireframeGeometry(innerGeo);
      const innerMat = new THREE.LineBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.34,
      });
      const innerMesh = new THREE.LineSegments(innerWireGeo, innerMat);
      rootGroup.add(innerMesh);

      const ringGeo1 = new THREE.TorusGeometry(2.45, 0.012, 8, 96);
      const ringMat1 = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.22,
      });
      const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
      ring1.rotation.x = Math.PI * 0.42;
      rootGroup.add(ring1);

      const ringGeo2 = new THREE.TorusGeometry(2.85, 0.008, 8, 120);
      const ringMat2 = new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0.16,
      });
      const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
      ring2.rotation.y = Math.PI * 0.35;
      ring2.rotation.x = Math.PI * 0.18;
      rootGroup.add(ring2);

      // Sparse telemetry nodes
      const count = 140;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const radius = 2.6 + Math.random() * 2.8;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = radius * Math.cos(phi);
      }
      const ptsGeo = new THREE.BufferGeometry();
      ptsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const ptsMat = new THREE.PointsMaterial({
        color: 0x67e8f9,
        size: 0.038,
        transparent: true,
        opacity: 0.65,
      });
      const pts = new THREE.Points(ptsGeo, ptsMat);
      rootGroup.add(pts);

      disposables.push(
        icoGeo,
        wireGeo,
        wireMat,
        innerGeo,
        innerWireGeo,
        innerMat,
        ringGeo1,
        ringMat1,
        ringGeo2,
        ringMat2,
        ptsGeo,
        ptsMat,
      );

      let mouseX = 0;
      let mouseY = 0;
      const handleMove = (e: MouseEvent) => {
        mouseX = (e.clientX / window.innerWidth) * 2 - 1;
        mouseY = (e.clientY / window.innerHeight) * 2 - 1;
      };
      window.addEventListener('mousemove', handleMove, { passive: true });

      let rafId = 0;
      let paused = document.hidden;
      const clock = new THREE.Clock();

      const render = () => {
        if (paused) return;
        const t = clock.getElapsedTime();
        wireMesh.rotation.y = t * 0.14;
        wireMesh.rotation.x = t * 0.06;
        innerMesh.rotation.y = -t * 0.24;
        innerMesh.rotation.z = t * 0.12;
        ring1.rotation.z = t * 0.1;
        ring2.rotation.z = -t * 0.06;
        pts.rotation.y = t * 0.04;

        rootGroup.rotation.y += (mouseX * 0.25 - rootGroup.rotation.y) * 0.04;
        rootGroup.rotation.x += (mouseY * 0.16 - rootGroup.rotation.x) * 0.04;

        renderer.render(scene, camera);
        if (!prefersReducedMotion) {
          rafId = requestAnimationFrame(render);
        }
      };

      const onVisibility = () => {
        paused = document.hidden;
        if (!paused && !prefersReducedMotion) {
          rafId = requestAnimationFrame(render);
        }
      };
      document.addEventListener('visibilitychange', onVisibility);

      const onResize = () => {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', onResize, { passive: true });

      render();

      return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('mousemove', handleMove);
        window.removeEventListener('resize', onResize);
        document.removeEventListener('visibilitychange', onVisibility);
        disposables.forEach((d) => d.dispose());
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }

    // Dashboard variant: ultra-subtle drifting telemetry field + horizon grid
    const grid = new THREE.GridHelper(32, 32, 0x22d3ee, 0x1e293b);
    grid.position.y = -2.4;
    const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMaterials.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.14;
      disposables.push(m);
    });
    disposables.push(grid.geometry);
    rootGroup.add(grid);

    const nodeCount = 120;
    const nodePositions = new Float32Array(nodeCount * 3);
    for (let i = 0; i < nodeCount; i++) {
      nodePositions[i * 3] = (Math.random() - 0.5) * 22;
      nodePositions[i * 3 + 1] = (Math.random() - 0.5) * 10 + 1;
      nodePositions[i * 3 + 2] = (Math.random() - 0.5) * 14 - 2;
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute('position', new THREE.BufferAttribute(nodePositions, 3));
    const ptsMat = new THREE.PointsMaterial({
      color: 0x22d3ee,
      size: 0.045,
      transparent: true,
      opacity: 0.34,
    });
    const points = new THREE.Points(ptsGeo, ptsMat);
    rootGroup.add(points);
    disposables.push(ptsGeo, ptsMat);

    let rafId = 0;
    let paused = document.hidden;
    const clock = new THREE.Clock();

    const render = () => {
      if (paused) return;
      const t = clock.getElapsedTime();
      points.rotation.y = t * 0.02;
      grid.position.z = (t * 0.25) % 1;
      camera.position.x = Math.sin(t * 0.12) * 0.35;
      renderer.render(scene, camera);
      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused && !prefersReducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize, { passive: true });

    render();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden ${className}`}
    />
  );
}
