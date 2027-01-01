import { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface AmbientSignalCanvasProps {
  variant?: 'login' | 'dashboard';
  className?: string;
}

/**
 * Restrained monochrome Three.js topographic dot-field.
 * Matte zinc palette — zero neon, zero glowing wireframes.
 * Respects `prefers-reduced-motion`, pauses when hidden, caps DPR at 1.5.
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
        antialias: false,
        powerPreference: 'low-power',
      });
    } catch {
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(0, variant === 'login' ? 3.8 : 5.2, variant === 'login' ? 9.5 : 12.5);
    camera.lookAt(0, 0, 0);

    const cols = variant === 'login' ? 46 : 38;
    const rows = variant === 'login' ? 46 : 30;
    const spacing = variant === 'login' ? 0.42 : 0.62;
    const count = cols * rows;

    const positions = new Float32Array(count * 3);
    const baseXZ = new Float32Array(count * 2);
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * spacing;
        const z = (r - (rows - 1) / 2) * spacing;
        positions[idx * 3] = x;
        positions[idx * 3 + 1] = 0;
        positions[idx * 3 + 2] = z;
        baseXZ[idx * 2] = x;
        baseXZ[idx * 2 + 1] = z;
        idx++;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.PointsMaterial({
      color: variant === 'login' ? 0x71717a : 0x52525b,
      size: variant === 'login' ? 0.05 : 0.042,
      transparent: true,
      opacity: variant === 'login' ? 0.55 : 0.28,
      depthWrite: false,
    });

    const mesh = new THREE.Points(geometry, material);
    scene.add(mesh);

    let mouseX = 0;
    let mouseY = 0;
    const onMove = (e: MouseEvent) => {
      mouseX = (e.clientX / window.innerWidth) * 2 - 1;
      mouseY = (e.clientY / window.innerHeight) * 2 - 1;
    };
    if (variant === 'login') {
      window.addEventListener('mousemove', onMove, { passive: true });
    }

    let rafId = 0;
    let paused = document.hidden;
    const clock = new THREE.Clock();
    const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;

    const render = () => {
      if (paused) return;
      const t = clock.getElapsedTime();
      const speed = variant === 'login' ? 0.55 : 0.35;

      for (let i = 0; i < count; i++) {
        const x = baseXZ[i * 2];
        const z = baseXZ[i * 2 + 1];
        const y =
          Math.sin(x * 0.42 + t * speed) * 0.28 +
          Math.cos(z * 0.38 + t * speed * 0.7) * 0.26;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;

      if (variant === 'login') {
        mesh.rotation.y += (mouseX * 0.14 - mesh.rotation.y) * 0.03;
        mesh.rotation.x += (mouseY * 0.06 - mesh.rotation.x) * 0.03;
      }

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
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      geometry.dispose();
      material.dispose();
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
