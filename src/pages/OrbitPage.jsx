import React, { useRef, useEffect, useState, useMemo } from "react";
import * as THREE from "three";
import Icon from "../components/ui/Icon.jsx";

const PRIORITY_CONFIG = {
  High: {
    color: 0xff6464,
    emissive: 0x991111,
    emissiveIntensity: 0.4,
    size: 0.85,
    speed: 0.014,
    orbitFactor: 2.0,
    ringColor: 0xff8888,
    hasRing: true,
  },
  Medium: {
    color: 0xf0a36e,
    emissive: 0x7a4000,
    emissiveIntensity: 0.25,
    size: 0.62,
    speed: 0.007,
    orbitFactor: 3.2,
    ringColor: null,
    hasRing: false,
  },
  Low: {
    color: 0x6bd8cb,
    emissive: 0x003330,
    emissiveIntensity: 0.2,
    size: 0.42,
    speed: 0.003,
    orbitFactor: 4.2,
    ringColor: null,
    hasRing: false,
  },
};

function buildStarfield() {
  const geo1 = new THREE.BufferGeometry();
  const count1 = 1400;
  const pos1 = new Float32Array(count1 * 3);
  for (let i = 0; i < count1 * 3; i++) pos1[i] = (Math.random() - 0.5) * 200;
  geo1.setAttribute("position", new THREE.BufferAttribute(pos1, 3));

  const geo2 = new THREE.BufferGeometry();
  const count2 = 500;
  const pos2 = new Float32Array(count2 * 3);
  for (let i = 0; i < count2 * 3; i++) pos2[i] = (Math.random() - 0.5) * 120;
  geo2.setAttribute("position", new THREE.BufferAttribute(pos2, 3));

  const geo3 = new THREE.BufferGeometry();
  const count3 = 120;
  const pos3 = new Float32Array(count3 * 3);
  for (let i = 0; i < count3 * 3; i++) pos3[i] = (Math.random() - 0.5) * 60;
  geo3.setAttribute("position", new THREE.BufferAttribute(pos3, 3));

  return {
    stars: [
      new THREE.Points(geo1, new THREE.PointsMaterial({ size: 0.07, color: 0xaac8ee, transparent: true, opacity: 0.55 })),
      new THREE.Points(geo2, new THREE.PointsMaterial({ size: 0.14, color: 0x6bd8cb, transparent: true, opacity: 0.35 })),
      new THREE.Points(geo3, new THREE.PointsMaterial({ size: 0.22, color: 0xffffff, transparent: true, opacity: 0.25 })),
    ],
  };
}

function buildSun(scene, sunSize = 1) {
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x6bd8cb,
    emissive: 0x229980,
    emissiveIntensity: 1.2 * sunSize,
    roughness: 0.0,
    metalness: 0.0,
  });
  const core = new THREE.Mesh(new THREE.SphereGeometry(2.0 * sunSize, 32, 32), coreMat);
  scene.add(core);

  const halo1Mat = new THREE.MeshBasicMaterial({
    color: 0x4ae0d5,
    transparent: true,
    opacity: 0.18,
    side: THREE.BackSide,
  });
  const halo1 = new THREE.Mesh(new THREE.SphereGeometry(2.7 * sunSize, 32, 32), halo1Mat);
  scene.add(halo1);

  const halo2Mat = new THREE.MeshBasicMaterial({
    color: 0x00ffe0,
    transparent: true,
    opacity: 0.07,
    side: THREE.BackSide,
  });
  const halo2 = new THREE.Mesh(new THREE.SphereGeometry(3.8 * sunSize, 32, 32), halo2Mat);
  scene.add(halo2);

  const sunLight = new THREE.PointLight(0x88ffe8, 2.0 * sunSize, 80);
  sunLight.position.set(0, 0, 0);
  scene.add(sunLight);

  return { core, halo1, halo2 };
}

function buildOrbitRing(scene, radius) {
  const points = [];
  const segments = 96;
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(theta) * radius, 0, Math.sin(theta) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const mat = new THREE.LineBasicMaterial({
    color: 0x3a4a6a,
    transparent: true,
    opacity: 0.35,
  });
  const ring = new THREE.Line(geo, mat);
  scene.add(ring);
  return ring;
}

function safeThreeColor(rawColor, fallbackHex) {
  if (typeof rawColor === "string" && rawColor.startsWith("#")) {
    try {
      return new THREE.Color(rawColor);
    } catch {
      return new THREE.Color(fallbackHex);
    }
  }
  return new THREE.Color(fallbackHex);
}

function buildPlanet(scene, task, index, planetScale = 1, simplified = false) {
  const cfg = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.Medium;
  const orbitRadius = 6.0 + index * cfg.orbitFactor;
  const startAngle = Math.random() * Math.PI * 2;
  const segments = simplified ? 16 : 24;

  const orbitRing = buildOrbitRing(scene, orbitRadius);

  const planetMat = new THREE.MeshStandardMaterial({
    color: safeThreeColor(task.color, cfg.color),
    emissive: cfg.emissive,
    emissiveIntensity: cfg.emissiveIntensity,
    roughness: 0.45,
    metalness: 0.3,
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(cfg.size, segments, segments), planetMat);
  planet.position.set(Math.cos(startAngle) * orbitRadius, 0, Math.sin(startAngle) * orbitRadius);
  planet.scale.multiplyScalar(planetScale);
  scene.add(planet);

  if (!simplified) {
    const atmosMat = new THREE.MeshBasicMaterial({
      color: safeThreeColor(task.color, cfg.color),
      transparent: true,
      opacity: 0.12,
      side: THREE.BackSide,
    });
    const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(cfg.size * 1.35, segments, segments), atmosMat);
    planet.add(atmosphere);
  }

  let saturnRing = null;
  if (cfg.hasRing) {
    const ringGeo = new THREE.RingGeometry(cfg.size * 1.5, cfg.size * 2.4, simplified ? 20 : 32);
    ringGeo.rotateX(-Math.PI / 2.8);
    const ringMat = new THREE.MeshBasicMaterial({
      color: cfg.ringColor || 0xff8888,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
    });
    saturnRing = new THREE.Mesh(ringGeo, ringMat);
    planet.add(saturnRing);
  }

  return {
    mesh: planet,
    ring: orbitRing,
    radius: orbitRadius,
    speed: cfg.speed,
    angle: startAngle,
    taskId: task.id,
    taskTitle: task.title,
    priority: task.priority,
  };
}

/**
 * Recursively disposes an Object3D hierarchy (geometries and materials)
 * to completely eliminate WebGL memory leaks.
 */
function disposeHierarchy(obj) {
  if (!obj) return;
  obj.traverse((child) => {
    if (child.geometry) {
      child.geometry.dispose();
    }
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m && m.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}

export default function OrbitPage({ taskList, settings = {}, onBackToDashboard }) {
  const mountRef = useRef(null);
  const rendererRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const sunRef = useRef(null);
  const planetsRef = useRef([]);
  const starLayersRef = useRef([]);
  const [hoveredTask, setHoveredTask] = useState(null);

  const sunSize = parseFloat(settings.orbitSunSize || 100) / 100;
  const planetScale = parseFloat(settings.orbitPlanetSize || 1);
  const opacityVal = parseFloat(settings.orbitOpacity || 0.75);

  // 1. One-time Scene & Renderer initialization on mount
  useEffect(() => {
    if (!mountRef.current) return;
    const el = mountRef.current;
    const width = el.clientWidth || window.innerWidth;
    const height = el.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(0x070a12);

    const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 1000);
    camera.position.set(0, 20, 28);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    el.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    scene.add(new THREE.AmbientLight(0x1a2a4a, 0.8));

    // Soft directional key light + sun point light for genuine 3D lit-hemisphere shading
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(18, 28, 22);
    scene.add(keyLight);

    const sunLight = new THREE.PointLight(0x38e8d5, 1.1, 45);
    sunLight.position.set(0, 0, 0);
    scene.add(sunLight);

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    const { stars } = buildStarfield();
    stars.forEach(s => scene.add(s));
    starLayersRef.current = stars;

    const { core: sunCore, halo1, halo2 } = buildSun(scene, sunSize);
    sunRef.current = { core: sunCore, halo1, halo2 };

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let mouseDirty = false;
    let lastHoveredId = null;

    const handleMouseMove = (e) => {
      const rect = el.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      mouseDirty = true;
    };

    el.addEventListener("mousemove", handleMouseMove, { passive: true });

    // 30 FPS Throttled Delta-Time Render Loop with visibility pause
    let animId = null;
    let lastFrameTime = performance.now();
    const TARGET_FPS = 30;
    const FRAME_INTERVAL = 1000 / TARGET_FPS;

    const renderLoop = (timestamp) => {
      animId = requestAnimationFrame(renderLoop);
      const elapsed = timestamp - lastFrameTime;
      if (elapsed < FRAME_INTERVAL) return;

      const dt = Math.min(elapsed / 1000, 0.1);
      lastFrameTime = timestamp - (elapsed % FRAME_INTERVAL);

      if (mouseDirty && cameraRef.current) {
        mouseDirty = false;
        raycaster.setFromCamera(mouse, cameraRef.current);
        const meshes = planetsRef.current.map(p => p.mesh).filter(Boolean);
        const intersects = raycaster.intersectObjects(meshes);
        const found = intersects.length > 0
          ? planetsRef.current.find(p => p.mesh === intersects[0].object)
          : null;
        const nextId = found ? found.taskId : null;
        if (nextId !== lastHoveredId) {
          lastHoveredId = nextId;
          setHoveredTask(found ? { title: found.taskTitle, priority: found.priority } : null);
          el.style.cursor = found ? "pointer" : "default";
        }
      }

      const pulse = 1 + Math.sin(timestamp * 0.0015) * 0.04;
      if (sunRef.current) {
        sunRef.current.core.rotation.y += 0.24 * dt;
        sunRef.current.halo1.scale.setScalar(pulse);
        sunRef.current.halo2.scale.setScalar(pulse * 1.06);
      }

      starLayersRef.current.forEach((s, i) => {
        s.rotation.y += (0.01 * (i + 1)) * dt;
      });

      planetsRef.current.forEach((p) => {
        p.angle += p.speed * 60 * dt;
        p.mesh.position.x = Math.cos(p.angle) * p.radius;
        p.mesh.position.z = Math.sin(p.angle) * p.radius;
        p.mesh.rotation.y += 1.0 * dt;
      });

      // Gentle spatial mouse parallax (reuses existing mouse coordinates; disabled under reduced motion)
      if (!prefersReducedMotion && cameraRef.current) {
        const targetX = mouse.x * 2.2;
        const targetY = 20 + mouse.y * 1.4;
        cameraRef.current.position.x += (targetX - cameraRef.current.position.x) * 0.06;
        cameraRef.current.position.y += (targetY - cameraRef.current.position.y) * 0.06;
        cameraRef.current.lookAt(0, 0, 0);
      }

      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    };

    const startLoop = () => {
      if (animId === null) {
        lastFrameTime = performance.now();
        animId = requestAnimationFrame(renderLoop);
      }
    };

    const stopLoop = () => {
      if (animId !== null) {
        cancelAnimationFrame(animId);
        animId = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    if (!document.hidden) startLoop();

    const handleResize = () => {
      if (!el || !rendererRef.current || !cameraRef.current) return;
      const w = el.clientWidth || window.innerWidth;
      const h = el.clientHeight || window.innerHeight;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    return () => {
      stopLoop();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("resize", handleResize);
      el.removeEventListener("mousemove", handleMouseMove);
      if (rendererRef.current && el.contains(rendererRef.current.domElement)) {
        el.removeChild(rendererRef.current.domElement);
      }
      if (sceneRef.current) {
        sceneRef.current.traverse((obj) => {
          disposeHierarchy(obj);
        });
      }
      if (rendererRef.current) {
        rendererRef.current.dispose();
      }
    };
  }, []);

  // Stable key so unrelated taskList reference churn doesn't rebuild Three.js meshes
  const cappedTasks = useMemo(() => {
    const rank = { High: 3, Medium: 2, Low: 1 };
    return taskList
      .filter((t) => !t.is_completed)
      .sort((a, b) => (rank[b.priority] || 0) - (rank[a.priority] || 0))
      .slice(0, 50);
  }, [taskList]);

  const planetGeometryKey = useMemo(
    () => cappedTasks.map((t) => `${t.id}:${t.priority}:${t.color || ""}`).join("|"),
    [cappedTasks]
  );

  // 2. Separate Dynamic Effect: Rebuild ONLY planets and orbit rings when geometry key or planetScale changes
  useEffect(() => {
    if (!sceneRef.current) return;
    const scene = sceneRef.current;

    planetsRef.current.forEach((p) => {
      if (p.mesh) {
        scene.remove(p.mesh);
        disposeHierarchy(p.mesh);
      }
      if (p.ring) {
        scene.remove(p.ring);
        disposeHierarchy(p.ring);
      }
    });
    planetsRef.current = [];

    const simplified = cappedTasks.length > 20;
    planetsRef.current = cappedTasks.map((task, idx) =>
      buildPlanet(scene, task, idx, planetScale, simplified)
    );
  }, [planetGeometryKey, planetScale]);

  // 3. Update container opacity dynamically
  useEffect(() => {
    if (mountRef.current) {
      mountRef.current.style.opacity = opacityVal;
    }
  }, [opacityVal]);

  const PRIORITY_COLORS = { High: "text-red-400", Medium: "text-orange-400", Low: "text-teal-400" };

  return (
    <div className="w-full h-full relative overflow-hidden" style={{ background: "#070a12" }}>

      <div ref={mountRef} className="w-full h-full absolute inset-0 z-0" />

      <div
        style={{ WebkitAppRegion: "drag" }}
        className="absolute top-0 left-0 right-0 z-50 h-10 flex items-center justify-between px-3"
      >
        <div className="flex items-center gap-2 opacity-50" style={{ WebkitAppRegion: "no-drag" }}>
          <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />
          <span className="font-mono-num text-xs text-teal-300 font-semibold">
            Orbit Mode
          </span>
        </div>

        <div style={{ WebkitAppRegion: "no-drag" }}>
          <button
            type="button"
            onClick={onBackToDashboard}
            className="flex items-center gap-1.5 text-[11px] font-bold text-teal-200 bg-teal-900/60 hover:bg-teal-600/60 border border-teal-500/40 hover:border-teal-400/70 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
            title="Back to Tasks"
          >
            <Icon name="arrow_back" size={14} />
            Back to Tasks
          </button>
        </div>
      </div>

      {hoveredTask && (
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-40 pointer-events-none animate-fade-in">
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl border border-white/10 backdrop-blur-md"
               style={{ background: "rgba(13,18,32,0.88)" }}>
            <span className={`font-mono-num text-xs font-semibold ${PRIORITY_COLORS[hoveredTask.priority] || "text-teal-400"}`}>
              {hoveredTask.priority}
            </span>
            <span className="w-px h-3 bg-white/20" />
            <span className="text-[13px] font-semibold text-white/90 max-w-[200px] truncate">
              {hoveredTask.title}
            </span>
          </div>
        </div>
      )}

      {taskList.filter(t => !t.is_completed).length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
          <div className="text-center opacity-40">
            <p className="text-teal-400 text-sm font-mono-num">No active tasks</p>
            <p className="text-white/40 text-xs mt-1">Add tasks in Dashboard Mode</p>
          </div>
        </div>
      )}
    </div>
  );
}
