/* ==========================================================================
   SCROLLYTELLING 3D — MOOD CARIOCA (GSAP ScrollTrigger + Three.js)
   0%–25%: Ateliê / Costura Rosa Choque (#E6196E) + Fios Champagne (#FFD166)
   25%–55%: Vôo das Peças 3D (Vestido, Cropped, Saia) com Balanço de Tecido
   55%–80%: Encaixe nos Cabides Dourados (#FFD166) e Vitrine Metalon (#140910)
   80%–100%: Zoom da Câmera e Transição Suave para #vitrine
   ========================================================================== */
(function () {
  "use strict";

  var section = document.getElementById("scrolly-atelie");
  var canvas = document.getElementById("scrollyCanvas");
  if (!section || !canvas || !window.THREE || !window.gsap || !window.ScrollTrigger) return;

  gsap.registerPlugin(ScrollTrigger);

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var phaseLabel = document.getElementById("scrollyPhaseLabel");
  var progressFill = document.getElementById("scrollyProgressFill");
  var atelieScene = document.getElementById("atelieScene");
  var step1 = document.getElementById("scrollyStep1");
  var step2 = document.getElementById("scrollyStep2");
  var step3 = document.getElementById("scrollyStep3");
  var vitrineSection = document.getElementById("produtos");

  /* ---------- Cena Three.js ---------- */
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 40);
  camera.position.set(0, 0.2, 6.2);

  /* Iluminação Estúdio Mood Carioca */
  scene.add(new THREE.AmbientLight(0xfff7fa, 1.15));

  var keyLight = new THREE.DirectionalLight(0xfff7fa, 1.6);
  keyLight.position.set(2.5, 4.2, 4.5);
  scene.add(keyLight);

  var goldRim = new THREE.DirectionalLight(0xffd166, 1.45);
  goldRim.position.set(-3.2, 2.6, 2.5);
  scene.add(goldRim);

  var pinkBounce = new THREE.PointLight(0xe6196e, 2.2, 12);
  pinkBounce.position.set(0, -1.8, 2.8);
  scene.add(pinkBounce);

  /* ---------- Partículas de Fios e Faíscas Champagne (#FFD166) ---------- */
  var PARTICLE_COUNT = 220;
  var pGeo = new THREE.BufferGeometry();
  var pPos = new Float32Array(PARTICLE_COUNT * 3);
  var pSeed = new Float32Array(PARTICLE_COUNT);

  for (var i = 0; i < PARTICLE_COUNT; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 7.5;
    pPos[i * 3 + 1] = (Math.random() - 0.5) * 5.2;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 3.5;
    pSeed[i] = Math.random() * Math.PI * 2;
  }
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));

  var pMat = new THREE.PointsMaterial({
    color: 0xffd166,
    size: 0.055,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  var goldSparks = new THREE.Points(pGeo, pMat);
  scene.add(goldSparks);

  /* ---------- Cabide Dourado Champagne (#FFD166) ---------- */
  function createChampagneHanger(span) {
    var g = new THREE.Group();
    var mat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      metalness: 0.88,
      roughness: 0.18
    });
    var hook = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.14, 0),
      new THREE.Vector3(-0.07, 0.24, 0),
      new THREE.Vector3(0.04, 0.32, 0),
      new THREE.Vector3(0.08, 0.22, 0)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(hook, 24, 0.013, 8, false), mat));

    var bar = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, 0),
      new THREE.Vector3(-span, -0.22, 0),
      new THREE.Vector3(-span * 0.92, -0.28, 0),
      new THREE.Vector3(span * 0.92, -0.28, 0),
      new THREE.Vector3(span, -0.22, 0),
      new THREE.Vector3(0, -0.02, 0)
    ], true);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(bar, 40, 0.014, 8, true), mat));
    return g;
  }

  /* ---------- Construtor de Peças 3D com Tecido Ondulante ---------- */
  function createClothGarment(opts) {
    var holder = new THREE.Group();
    var geo = new THREE.PlaneGeometry(opts.w, opts.h, 28, 36);
    var pos = geo.attributes.position;
    var baseZ = new Float32Array(pos.count);

    for (var v = 0; v < pos.count; v++) {
      var x = pos.getX(v);
      var y = pos.getY(v);
      var nx = (x / opts.w) + 0.5;
      var ny = (y / opts.h) + 0.5;

      /* Silhueta esculpida (vestido, cropped ou saia) */
      var waistPinch = 1 - 0.16 * Math.sin(ny * Math.PI);
      if (opts.type === "vestido" && ny > 0.78) waistPinch *= 0.84;
      if (opts.type === "cropped" && ny > 0.72) waistPinch *= 0.86;
      if (opts.type === "saia" && ny > 0.82) waistPinch *= 0.90;

      pos.setX(v, x * waistPinch);
      var arch = Math.sin(nx * Math.PI) * 0.16;
      pos.setZ(v, arch);
      baseZ[v] = arch;
    }
    geo.computeVertexNormals();

    var mat = new THREE.MeshStandardMaterial({
      color: opts.color,
      roughness: 0.44,
      metalness: 0.08,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0
    });

    /* Tenta aplicar textura real da pasta assets/produtos/ se disponível */
    if (opts.imgUrl) {
      var loader = new THREE.TextureLoader();
      loader.load(opts.imgUrl, function (tex) {
        tex.colorSpace = THREE.SRGBColorSpace;
        mat.map = tex;
        mat.color.setHex(0xffffff);
        mat.alphaTest = 0.12;
        mat.needsUpdate = true;
      });
    }

    var mesh = new THREE.Mesh(geo, mat);
    holder.add(mesh);

    /* Detalhe aviamento dourado champagne (#FFD166) */
    var trim = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.011, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.9, roughness: 0.18, transparent: true, opacity: 0 })
    );
    trim.position.set(opts.type === "vestido" ? 0.14 : 0, opts.h * 0.12, 0.17);
    holder.add(trim);

    /* Cabide que desce e encaixa na etapa 55%–80% */
    var hanger = createChampagneHanger(opts.w * 0.46);
    hanger.position.set(0, opts.h * 0.5 + 1.8, 0);
    hanger.visible = false;
    holder.add(hanger);

    return {
      group: holder,
      mesh: mesh,
      mat: mat,
      trimMat: trim.material,
      hanger: hanger,
      hangerTargetY: opts.h * 0.5 + 0.24,
      baseZ: baseZ,
      w: opts.w,
      phase: opts.phase
    };
  }

  var garments = [
    /* Esquerda: Cropped Branco Pérola / Rosa */
    createClothGarment({
      type: "cropped",
      w: 0.92,
      h: 0.95,
      color: 0xfff7fa,
      imgUrl: "assets/produtos/cropped-torcido.png",
      phase: 0.4
    }),
    /* Centro: Vestido Midi Rosa Choque (#E6196E) */
    createClothGarment({
      type: "vestido",
      w: 1.05,
      h: 1.72,
      color: 0xe6196e,
      imgUrl: "assets/produtos/vestido-fenda-argola.png",
      phase: 1.7
    }),
    /* Direita: Saia / Conjunto Framboesa (#B80F56) */
    createClothGarment({
      type: "saia",
      w: 0.95,
      h: 1.25,
      color: 0xb80f56,
      imgUrl: "assets/produtos/conj-coqueiros.png",
      phase: 3.0
    })
  ];

  garments.forEach(function (g) { scene.add(g.group); });

  /* ---------- Vitrine de Vidro & Metalon Escuro (#140910) ---------- */
  var showcase = new THREE.Group();
  var metalonMat = new THREE.MeshStandardMaterial({
    color: 0x140910,
    metalness: 0.72,
    roughness: 0.28,
    transparent: true,
    opacity: 0
  });
  var railGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    metalness: 0.9,
    roughness: 0.16,
    transparent: true,
    opacity: 0
  });
  var glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xfff7fa,
    transparent: true,
    opacity: 0,
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.45
  });

  var boxW = 4.3, boxH = 2.65, boxD = 1.1;
  /* Arara superior em Ouro Champagne (#FFD166) */
  var topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, boxW - 0.18, 16), railGoldMat);
  topRail.rotation.z = Math.PI / 2;
  topRail.position.set(0, boxH * 0.5 - 0.16, 0);
  showcase.add(topRail);

  /* Estrutura Metalon Escuro (#140910) */
  var postPositions = [
    [-boxW / 2, 0, boxD / 2], [boxW / 2, 0, boxD / 2],
    [-boxW / 2, 0, -boxD / 2], [boxW / 2, 0, -boxD / 2]
  ];
  postPositions.forEach(function (pos) {
    var post = new THREE.Mesh(new THREE.BoxGeometry(0.06, boxH, 0.06), metalonMat);
    post.position.set(pos[0], pos[1], pos[2]);
    showcase.add(post);
  });

  [boxH / 2, -boxH / 2].forEach(function (by) {
    var beamF = new THREE.Mesh(new THREE.BoxGeometry(boxW + 0.06, 0.07, 0.07), metalonMat);
    beamF.position.set(0, by, boxD / 2);
    showcase.add(beamF);

    var beamB = new THREE.Mesh(new THREE.BoxGeometry(boxW + 0.06, 0.07, 0.07), metalonMat);
    beamB.position.set(0, by, -boxD / 2);
    showcase.add(beamB);
  });

  /* Painel de Vidro da Vitrine */
  var glassPane = new THREE.Mesh(new THREE.PlaneGeometry(boxW, boxH), glassMat);
  glassPane.position.set(0, 0, boxD / 2 + 0.01);
  showcase.add(glassPane);

  showcase.position.set(0, 5.2, 0);
  scene.add(showcase);

  /* ---------- Estado Controlado pelo GSAP ScrollTrigger ---------- */
  var state = {
    progress: 0,
    flyMix: 0,
    hangerMix: 0,
    showcaseMix: 0,
    zoomMix: 0
  };

  function isMobile() {
    return window.innerWidth <= 860;
  }

  function updateFromScroll() {
    var p = state.progress;
    var mobile = isMobile();
    var spreadX = mobile ? 0.92 : 1.38;

    if (progressFill) progressFill.style.width = (p * 100).toFixed(1) + "%";

    /* Atualiza rótulo da etapa */
    if (phaseLabel) {
      if (p < 0.25) phaseLabel.textContent = "01 · O Ateliê & Corte";
      else if (p < 0.55) phaseLabel.textContent = "02 · Vôo das Peças 3D";
      else if (p < 0.80) phaseLabel.textContent = "03 · Encaixe na Vitrine";
      else phaseLabel.textContent = "04 · Catálogo Interativo";
    }

    /* Etapa 1 (0% -> 25%): Fade out suave do ateliê conforme começa o vôo */
    var atelierAlpha = 1 - Math.min(1, Math.max(0, (p - 0.18) / 0.14));
    if (atelieScene) {
      atelieScene.style.opacity = atelierAlpha.toFixed(3);
      atelieScene.style.transform = "translate3d(0," + (-p * 90).toFixed(1) + "px,0) scale(" + (1 + p * 0.12).toFixed(3) + ")";
    }
    if (step1) {
      step1.style.opacity = atelierAlpha.toFixed(3);
      step1.style.transform = "translate3d(0," + (-p * 75).toFixed(1) + "px,0)";
      step1.style.pointerEvents = atelierAlpha > 0.3 ? "auto" : "none";
    }

    /* Etapa 2 (25% -> 55%): Headline do vôo das peças */
    var s2In = Math.min(1, Math.max(0, (p - 0.24) / 0.08));
    var s2Out = 1 - Math.min(1, Math.max(0, (p - 0.48) / 0.08));
    var s2Op = s2In * s2Out;
    if (step2) {
      step2.style.opacity = s2Op.toFixed(3);
      step2.style.transform = "translate3d(0," + ((1 - s2In) * 28).toFixed(1) + "px,0)";
    }

    /* Etapa 3 (55% -> 80%): Headline da chegada na vitrine */
    var s3In = Math.min(1, Math.max(0, (p - 0.54) / 0.08));
    var s3Out = 1 - Math.min(1, Math.max(0, (p - 0.78) / 0.08));
    var s3Op = s3In * s3Out;
    if (step3) {
      step3.style.opacity = s3Op.toFixed(3);
      step3.style.transform = "translate3d(0," + ((1 - s3In) * 24).toFixed(1) + "px,0)";
    }

    /* Posicionamento 3D das 3 peças */
    var xSlots = [-spreadX, 0, spreadX];
    garments.forEach(function (g, idx) {
      /* Surgem a partir de 15% e voam até 55% */
      var emerge = Math.min(1, Math.max(0, (p - 0.14) / 0.16));
      var fly = Math.min(1, Math.max(0, (p - 0.22) / 0.33));
      var dock = Math.min(1, Math.max(0, (p - 0.55) / 0.23));

      /* Origem na máquina de costura (direita/baixo) -> arco aéreo -> posição na arara */
      var startX = mobile ? 0.1 : 1.35;
      var startY = -0.65;
      var arcX = xSlots[idx] * (0.65 + 0.35 * dock);
      var arcY = (idx === 1 ? 0.22 : 0.35) + Math.sin(fly * Math.PI) * (0.55 - idx * 0.12);
      var finalY = idx === 1 ? 0.06 : 0.24;

      g.group.position.x = THREE.MathUtils.lerp(startX, arcX, fly);
      g.group.position.y = THREE.MathUtils.lerp(startY, THREE.MathUtils.lerp(arcY, finalY, dock), fly);
      g.group.position.z = Math.sin(fly * Math.PI) * (idx === 1 ? 0.85 : 0.45) * (1 - dock);

      var sc = THREE.MathUtils.lerp(0.12, mobile ? 0.74 : 0.96, emerge);
      g.group.scale.setScalar(sc);

      /* Rotação 360 durante o vôo e alinhamento frontal na vitrine */
      var spin = (1 - dock) * fly * Math.PI * 2 * (idx === 1 ? 1 : -1);
      g.group.rotation.y = spin;
      g.group.rotation.z = (1 - dock) * Math.sin(fly * Math.PI * 2 + idx) * 0.18;

      var fadeOutEnd = 1 - Math.min(1, Math.max(0, (p - 0.86) / 0.14));
      g.mat.opacity = emerge * fadeOutEnd;
      g.trimMat.opacity = emerge * fadeOutEnd;

      /* Encaixe nos Cabides Dourados Champagne (55% - 80%) */
      if (dock > 0.02) {
        g.hanger.visible = true;
        g.hanger.position.y = THREE.MathUtils.lerp(g.hangerTargetY + 1.6, g.hangerTargetY, dock);
      } else {
        g.hanger.visible = false;
      }
    });

    /* Vitrine Iluminada de Vidro e Metalon Escuro (#140910) */
    var vitIn = Math.min(1, Math.max(0, (p - 0.56) / 0.22));
    var vitZoom = Math.min(1, Math.max(0, (p - 0.80) / 0.20));
    showcase.position.y = THREE.MathUtils.lerp(4.4, 0.18, vitIn);
    showcase.scale.setScalar(THREE.MathUtils.lerp(0.92, 1.48, vitZoom));

    var frameOp = vitIn * (1 - vitZoom);
    metalonMat.opacity = frameOp * 0.92;
    railGoldMat.opacity = frameOp;
    glassMat.opacity = frameOp * 0.22;

    /* Etapa 4 (80% -> 100%): Zoom da Câmera e revelação suave do #vitrine real */
    camera.position.z = THREE.MathUtils.lerp(mobile ? 7.1 : 6.2, 3.6, vitZoom);
    canvas.style.opacity = (1 - vitZoom * 0.92).toFixed(3);
  }

  /* Timeline vinculada ao ScrollTrigger */
  var tl = gsap.timeline({
    scrollTrigger: {
      trigger: section,
      start: "top top",
      end: "bottom bottom",
      scrub: 0.65,
      onUpdate: function (self) {
        state.progress = self.progress;
        updateFromScroll();
      }
    }
  });
  tl.to(state, { progress: 1, ease: "none" });

  /* Alinhamento suave com a vitrine existente (#produtos) */
  if (vitrineSection && !reduce) {
    gsap.fromTo(
      vitrineSection,
      { opacity: 0.25, y: 36 },
      {
        opacity: 1,
        y: 0,
        ease: "power2.out",
        scrollTrigger: {
          trigger: vitrineSection,
          start: "top 88%",
          end: "top 35%",
          scrub: 0.5
        }
      }
    );
  }

  /* ---------- Loop Contínuo: Balanço de Tecido 3D + Partículas Douradas ---------- */
  function animate(time) {
    requestAnimationFrame(animate);
    var t = (time || 0) * 0.001;

    if (!reduce) {
      /* Ondulação realista do tecido nas 3 roupas */
      garments.forEach(function (g) {
        var pos = g.mesh.geometry.attributes.position;
        var waveAmp = 0.032 * (1 - Math.min(1, Math.max(0, (state.progress - 0.65) / 0.25)) * 0.6);
        for (var v = 0; v < pos.count; v++) {
          var x = pos.getX(v);
          var y = pos.getY(v);
          var ripple = Math.sin(x * 4.5 + y * 3.2 + t * 3.1 + g.phase) * waveAmp;
          pos.setZ(v, g.baseZ[v] + ripple);
        }
        pos.needsUpdate = true;
      });

      /* Movimento suave das faíscas de costura douradas */
      var arr = goldSparks.geometry.attributes.position.array;
      for (var i = 0; i < PARTICLE_COUNT; i++) {
        arr[i * 3 + 1] += Math.sin(t * 1.4 + pSeed[i]) * 0.0022;
        arr[i * 3] += Math.cos(t * 1.1 + pSeed[i]) * 0.0015;
      }
      goldSparks.geometry.attributes.position.needsUpdate = true;
      goldSparks.rotation.y = t * 0.06;
    }

    renderer.render(scene, camera);
  }

  window.addEventListener("resize", function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    updateFromScroll();
  });

  updateFromScroll();
  animate(0);
})();
