import * as THREE from "three";

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function createProceduralWoodTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#5c3b24";
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y++) {
    const wave = Math.sin(y * 0.045) * 14 + Math.cos(y * 0.015) * 8;
    const tone = 58 + Math.floor(Math.sin((y + wave) * 0.12) * 18);
    ctx.fillStyle = `rgb(${tone + 34}, ${tone + 6}, ${Math.max(18, tone - 16)})`;
    ctx.fillRect(0, y, 512, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function initScrollStory() {
  const heroSection = document.getElementById("inicio");
  const container = document.getElementById("canvasContainer");
  const stageCard = document.getElementById("stageCard");
  const progressBar = document.getElementById("storyProgressBar");
  const stepBadges = Array.from(document.querySelectorAll(".story-step"));
  const actCopies = Array.from(document.querySelectorAll("[data-act-copy]"));

  if (!heroSection || !container) return;

  // 1. Setup Three.js (reaproveita #canvasContainer sem conflitar com outros canvases)
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.1, 100);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.domElement.dataset.storyCanvas = "true";
  container.prepend(renderer.domElement);

  // Iluminação Dramática de Estúdio
  scene.add(new THREE.AmbientLight(0xfff4e4, 0.65));
  const keyLight = new THREE.DirectionalLight(0xffdfba, 2.4);
  keyLight.position.set(4, 6, 5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xc9a266, 1.8);
  rimLight.position.set(-5, 3, -4);
  scene.add(rimLight);

  const woodTex = createProceduralWoodTexture();
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.42,
    metalness: 0.08
  });
  const metalonMat = new THREE.MeshStandardMaterial({
    color: 0x161615,
    roughness: 0.35,
    metalness: 0.82
  });
  const goldAccentMat = new THREE.MeshStandardMaterial({
    color: 0xc9a266,
    emissive: 0x6e5124,
    emissiveIntensity: 0.6,
    roughness: 0.25,
    metalness: 0.9
  });

  const assemblyGroup = new THREE.Group();
  scene.add(assemblyGroup);

  // Ato 1: Tora / Bloco maciço de madeira nobre
  const rawBlock = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 2.35, 32), woodMat);
  rawBlock.rotation.z = Math.PI * 0.06;
  assemblyGroup.add(rawBlock);

  // Ato 2: Feixe de corte a laser dourado (#c9a266)
  const laserGeo = new THREE.PlaneGeometry(3.2, 0.035);
  const laserMat = new THREE.MeshBasicMaterial({
    color: 0xc9a266,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending
  });
  const laserBeam = new THREE.Mesh(laserGeo, laserMat);
  assemblyGroup.add(laserBeam);

  // Partículas douradas de serragem
  const dustCount = 160;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount * 3; i += 3) {
    dustPos[i] = (Math.random() - 0.5) * 4.5;
    dustPos[i + 1] = (Math.random() - 0.5) * 3.4;
    dustPos[i + 2] = (Math.random() - 0.5) * 3.2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ color: 0xc9a266, size: 0.03, transparent: true, opacity: 0 })
  );
  scene.add(dustPoints);

  // Painéis de 22 mm + Barras de metalon + Pontos de ferragem (Atos 2, 3 e 4)
  const panelsGroup = new THREE.Group();
  panelsGroup.visible = false;
  assemblyGroup.add(panelsGroup);

  const panelSpecs = [
    // [w, h, d, targetPos, floatOffset, isMetal]
    [2.1, 0.044, 0.95, [0, 0.72, 0], [0, 1.35, 0.4], false],     // Tampo superior 22mm
    [2.1, 0.044, 0.95, [0, -0.52, 0], [0, -1.1, -0.35], false],  // Base inferior 22mm
    [0.044, 1.24, 0.92, [-1.02, 0.1, 0], [-1.75, 0.35, 0.3], false], // Lateral esquerda
    [0.044, 1.24, 0.92, [1.02, 0.1, 0], [1.75, -0.25, -0.3], false], // Lateral direita
    [0.98, 1.16, 0.044, [-0.5, 0.1, 0.46], [-0.85, 0.45, 1.25], false], // Porta esquerda
    [0.98, 1.16, 0.044, [0.5, 0.1, 0.46], [0.85, -0.35, 1.25], false],  // Porta direita
    [0.05, 1.55, 0.05, [-1.03, -0.05, -0.45], [-1.5, -0.9, -1.1], true], // Metalon trás esq
    [0.05, 1.55, 0.05, [1.03, -0.05, -0.45], [1.5, -0.9, -1.1], true]    // Metalon trás dir
  ];

  const panels = panelSpecs.map(([w, h, d, target, floatOff, isMetal]) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      isMetal ? metalonMat : woodMat
    );
    mesh.userData.target = new THREE.Vector3(...target);
    mesh.userData.floatOff = new THREE.Vector3(...floatOff);
    panelsGroup.add(mesh);
    return mesh;
  });

  // Pontos dourados de dobradiças/parafusos (Ato 3)
  const hardwareDots = new THREE.Group();
  hardwareDots.visible = false;
  [
    [-0.96, 0.45, 0.44], [-0.96, -0.25, 0.44],
    [0.96, 0.45, 0.44], [0.96, -0.25, 0.44]
  ].forEach(([x, y, z]) => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 16), goldAccentMat);
    dot.position.set(x, y, z);
    hardwareDots.add(dot);
  });
  panelsGroup.add(hardwareDots);

  // Enquadramento responsivo para Desktop e Mobile (< 960px)
  function updateCameraFraming() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    const aspect = w / Math.max(1, h);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);

    const isMobile = w < 960;
    camera.position.set(isMobile ? 0 : -0.45, isMobile ? 0.35 : 0.45, isMobile ? 6.2 : 4.35);
    assemblyGroup.position.set(isMobile ? 0 : 0.72, isMobile ? 0.15 : -0.05, 0);
  }
  updateCameraFraming();
  window.addEventListener("resize", updateCameraFraming);

  function setActiveAct(actIndex) {
    stepBadges.forEach((el, i) => el.classList.toggle("is-active", i === actIndex));
    actCopies.forEach((el, i) => el.classList.toggle("is-visible", i === actIndex));
    if (stageCard) {
      stageCard.classList.toggle("is-locked", actIndex < 3);
    }
  }

  // Atualiza estado visual dos 4 atos conforme progress (0 -> 1)
  const storyState = { progress: prefersReducedMotion ? 1 : 0 };

  function applyStoryProgress(p) {
    if (progressBar) progressBar.style.width = `${Math.round(p * 100)}%`;

    if (p < 0.25) {
      // ATO 1: Matéria-prima (0% a 25%)
      setActiveAct(0);
      rawBlock.visible = true;
      panelsGroup.visible = false;
      laserMat.opacity = 0;
      dustPoints.material.opacity = 0.15;
      rawBlock.scale.setScalar(1);
    } else if (p < 0.55) {
      // ATO 2: Corte de precisão 22 mm (25% a 55%)
      setActiveAct(1);
      const t = (p - 0.25) / 0.30;
      rawBlock.visible = t < 0.65;
      rawBlock.scale.setScalar(1 - t * 0.25);
      panelsGroup.visible = t >= 0.45;
      laserMat.opacity = Math.sin(t * Math.PI) * 0.95;
      laserBeam.position.y = 1.1 - t * 2.2;
      dustPoints.material.opacity = 0.65;
      hardwareDots.visible = false;

      panels.forEach((m) => {
        m.position.copy(m.userData.target).lerp(m.userData.floatOff, t * 0.7);
        m.rotation.set(0, 0, 0);
      });
    } else if (p < 0.80) {
      // ATO 3: Flutuação e alinhamento 3D + ferragens (55% a 80%)
      setActiveAct(2);
      const t = (p - 0.55) / 0.25;
      rawBlock.visible = false;
      panelsGroup.visible = true;
      laserMat.opacity = 0;
      dustPoints.material.opacity = 0.35;
      hardwareDots.visible = true;

      panels.forEach((m, idx) => {
        const wave = Math.sin(t * Math.PI + idx) * 0.14;
        m.position.copy(m.userData.floatOff);
        m.position.y += wave;
        m.rotation.set(wave * 0.4, wave * 0.6, wave * 0.25);
      });
    } else {
      // ATO 4: Montagem magnética + Palco Interativo (80% a 100%)
      setActiveAct(3);
      const t = Math.min(1, (p - 0.80) / 0.16);
      const ease = 1 - Math.pow(1 - t, 3);
      rawBlock.visible = false;
      panelsGroup.visible = true;
      laserMat.opacity = 0;
      dustPoints.material.opacity = 0.12;
      hardwareDots.visible = t < 0.85;

      panels.forEach((m) => {
        m.position.lerpVectors(m.userData.floatOff, m.userData.target, ease);
        m.rotation.set(
          (1 - ease) * 0.15,
          (1 - ease) * 0.2,
          0
        );
      });
    }
  }

  // GSAP + ScrollTrigger
  if (window.gsap && window.ScrollTrigger && !prefersReducedMotion) {
    window.gsap.registerPlugin(window.ScrollTrigger);

    window.ScrollTrigger.create({
      trigger: heroSection,
      start: "top top",
      end: "bottom bottom",
      scrub: 0.65,
      onUpdate: (self) => {
        storyState.progress = self.progress;
        applyStoryProgress(self.progress);
      }
    });

    // Leque de lâminas de madeira na seção #engenharia
    const sheets = document.querySelectorAll(".veneer-sheet");
    if (sheets.length) {
      window.gsap.to(sheets, {
        rotate: (i) => (i - 2) * 14,
        x: (i) => (i - 2) * 18,
        y: (i) => Math.abs(i - 2) * 8,
        scrollTrigger: {
          trigger: "#engenharia",
          start: "top 75%",
          end: "bottom 35%",
          scrub: 0.7
        }
      });
    }

    // Parallax na faixa macro de madeira
    const macroBg = document.getElementById("macroWoodBg");
    if (macroBg) {
      window.gsap.fromTo(
        macroBg,
        { yPercent: -12 },
        {
          yPercent: 12,
          ease: "none",
          scrollTrigger: {
            trigger: ".macro-wood-band",
            start: "top bottom",
            end: "bottom top",
            scrub: true
          }
        }
      );
    }
  } else {
    applyStoryProgress(1);
  }

  // Staggered Reveal nos cards (.grid-3, .cat-grid, .work-card)
  const revealTargets = document.querySelectorAll(".grid-3 > *, .cat-grid > *, .work-card");
  revealTargets.forEach((el, idx) => {
    el.classList.add("reveal-item");
    el.style.transitionDelay = `${(idx % 3) * 90}ms`;
  });

  if ("IntersectionObserver" in window && !prefersReducedMotion) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14 }
    );
    revealTargets.forEach((el) => io.observe(el));
  } else {
    revealTargets.forEach((el) => el.classList.add("is-revealed"));
  }

  // Loop de renderização suave
  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = clock.getDelta();
    if (!prefersReducedMotion) {
      if (storyState.progress < 0.25) {
        rawBlock.rotation.y += dt * 0.45;
      } else {
        assemblyGroup.rotation.y = Math.sin(clock.elapsedTime * 0.35) * 0.28;
      }
      dustPoints.rotation.y += dt * 0.06;
    }
    renderer.render(scene, camera);
  }
  applyStoryProgress(storyState.progress);
  animate();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initScrollStory);
} else {
  initScrollStory();
}
