(function () {
  window.AradEmpire = window.AradEmpire || {};

  const TILE = 3.2;
  let mount = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let animId = null;

  let raycaster = null;
  let pointerVec = null;

  let exteriorRoot = null;
  let interiorRoot = null;

  let gridGroup = null;
  let buildingsGroup = null;
  let treesGroup = null;
  let beaconsGroup = null;
  let unitsGroup = null;
  let effectsGroup = null;

  let buildingMeshes = new Map();
  let patrolSoldiers = [];
  let treeColliders = [];
  let floatEffects = [];
  let expansionBeacons = [];

  let selectedUid = null;
  let placementMode = null; // { mode: 'build'|'move', type, uid?, rot }
  let ghostMesh = null;

  const orbit = {
    targetX: 0,
    targetZ: 0,
    yaw: 0.65,
    pitch: 0.84,
    dist: 34
  };

  let walkMode = false;
  let aradAvatar = null;
  const walker = {
    x: 0,
    z: 6.5,
    yaw: 0,
    pitch: -0.14,
    joyX: 0,
    joyY: 0,
    nearUid: null
  };

  // True Enterable 3D Interior State
  let interior = null; // { building, colliders: [], station: { x, z, label, action }, exitZ: 6.6, animItems: [] }
  const keys = {};

  let pointerDown = false;
  let pointerMoved = false;
  let downX = 0, downY = 0, lastX = 0, lastY = 0;
  let lastTs = 0;
  let clockTime = 0;

  function makeTextSprite(text, bgHex, borderHex, textHex) {
    const c = document.createElement("canvas");
    c.width = 360;
    c.height = 74;
    const cx = c.getContext("2d");
    cx.fillStyle = bgHex || "rgba(10,16,30,0.88)";
    cx.strokeStyle = borderHex || "#ffe17d";
    cx.lineWidth = 4;
    cx.beginPath();
    cx.roundRect(8, 8, 344, 58, 26);
    cx.fill();
    cx.stroke();
    cx.fillStyle = textHex || "#ffe17d";
    cx.font = "bold 24px Vazirmatn, sans-serif";
    cx.textAlign = "center";
    cx.textBaseline = "middle";
    cx.fillText(text, 180, 38);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(3.5, 0.74, 1);
    return sp;
  }

  function createPersonMesh(armorColor, cloakColor, hasSword) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.72, 8),
      new THREE.MeshStandardMaterial({ color: armorColor, roughness: 0.45, metalness: 0.4 })
    );
    body.position.y = 0.46;
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.6 })
    );
    head.position.y = 0.98;
    g.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0x1e1b18 })
    );
    hair.position.y = 1.02;
    g.add(hair);

    if (cloakColor) {
      const cloak = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.66, 0.08),
        new THREE.MeshStandardMaterial({ color: cloakColor, roughness: 0.8 })
      );
      cloak.position.set(0, 0.46, -0.22);
      g.add(cloak);
    }

    if (hasSword) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 0.72, 0.05),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 })
      );
      blade.position.set(0.32, 0.58, 0.16);
      blade.rotation.x = 0.4;
      g.add(blade);
    }
    return g;
  }

  function createBuildingMesh(b) {
    const g = new THREE.Group();
    const bodyGroup = new THREE.Group();
    const lvl = b.level || 1;
    const scaleBoost = 1 + (lvl - 1) * 0.08;
    let flameRef = null;
    let crystalRef = null;

    if (b.type !== "wall") {
      const padW = b.type === "townhall" ? TILE * 2.1 : TILE * 0.86;
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(padW, 0.24, padW),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 })
      );
      pad.position.y = 0.12;
      pad.receiveShadow = true;
      pad.castShadow = true;
      bodyGroup.add(pad);
    }

    if (b.type === "townhall") {
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 });
      const keep = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2 * scaleBoost, 3.4), wallMat);
      keep.position.y = 1.1 * scaleBoost + 0.2;
      keep.castShadow = true;
      bodyGroup.add(keep);

      const roofColor = lvl >= 4 ? 0xf59e0b : lvl >= 2 ? 0xd97706 : 0xb91c1c;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(2.7, 2.1, 4),
        new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.4, metalness: 0.25 })
      );
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 2.2 * scaleBoost + 1.15;
      roof.castShadow = true;
      bodyGroup.add(roof);

      [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]].forEach(([tx, tz]) => {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 2.6 * scaleBoost, 8), wallMat);
        t.position.set(tx, 1.3 * scaleBoost, tz);
        t.castShadow = true;
        bodyGroup.add(t);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.5 }));
        cap.position.set(tx, 2.6 * scaleBoost + 0.45, tz);
        bodyGroup.add(cap);
      });

      const door = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 1.4, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.7 })
      );
      door.position.set(0, 0.9, 1.72);
      bodyGroup.add(door);
    } else if (b.type === "armycamp") {
      const tentMat1 = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.75 });
      const tentMat2 = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.75 });
      const t1 = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.25, 4), tentMat1);
      t1.rotation.y = Math.PI / 4;
      t1.position.set(-0.75, 0.82, -0.55);
      t1.castShadow = true;
      bodyGroup.add(t1);

      const t2 = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.15, 4), tentMat2);
      t2.rotation.y = Math.PI / 4;
      t2.position.set(0.75, 0.78, -0.55);
      t2.castShadow = true;
      bodyGroup.add(t2);

      const pit = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.45, 0.18, 10), new THREE.MeshStandardMaterial({ color: 0x57534e }));
      pit.position.set(0, 0.28, 0.55);
      bodyGroup.add(pit);

      flameRef = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, 0.65, 6),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf59e0b, emissiveIntensity: 1.4 })
      );
      flameRef.position.set(0, 0.62, 0.55);
      bodyGroup.add(flameRef);

      const guard1 = createPersonMesh(0x3b82f6, 0x1e3a8a, true);
      guard1.scale.setScalar(0.68);
      guard1.position.set(-0.72, 0.2, 0.72);
      bodyGroup.add(guard1);
    } else if (b.type === "cafe") {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
      [[-1.05, -1.05], [1.05, -1.05], [-1.05, 1.05], [1.05, 1.05]].forEach(([px, pz]) => {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.65, 8), woodMat);
        pil.position.set(px, 1.02, pz);
        pil.castShadow = true;
        bodyGroup.add(pil);
      });

      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(1.85, 0.85, 4),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 })
      );
      canopy.rotation.y = Math.PI / 4;
      canopy.position.y = 2.25;
      canopy.castShadow = true;
      bodyGroup.add(canopy);

      const lantern = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: 1.5 })
      );
      lantern.position.set(0, 1.72, 1.02);
      bodyGroup.add(lantern);

      const counter = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 0.55), woodMat);
      counter.position.set(0, 0.52, -0.65);
      bodyGroup.add(counter);

      const guest = createPersonMesh(0x10b981, 0x065f46, false);
      guest.scale.setScalar(0.65);
      guest.position.set(0.45, 0.2, 0.48);
      bodyGroup.add(guest);
    } else if (b.type === "energyshrine") {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.7, 0.95, 0.9, 6),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.4 })
      );
      base.position.y = 0.65;
      base.castShadow = true;
      bodyGroup.add(base);

      crystalRef = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.58, 0),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.2, metalness: 0.3 })
      );
      crystalRef.position.y = 1.95;
      bodyGroup.add(crystalRef);
    } else if (b.type === "goldmine") {
      const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 }));
      mound.scale.set(1.1, 0.8, 1.1);
      mound.position.y = 0.65;
      mound.castShadow = true;
      bodyGroup.add(mound);
      const goldOre = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.55, metalness: 0.7 }));
      goldOre.position.set(0.35, 0.75, 0.65);
      bodyGroup.add(goldOre);
    } else if (b.type === "elixirwell") {
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.65, 12), new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.6 }));
      rim.position.y = 0.52;
      rim.castShadow = true;
      bodyGroup.add(rim);
      crystalRef = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.5, 12), new THREE.MeshStandardMaterial({ color: 0xd946ef, emissive: 0xa21caf, emissiveIntensity: 0.95 }));
      crystalRef.position.y = 0.68;
      bodyGroup.add(crystalRef);
    } else if (b.type === "barracks") {
      const hall = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.2 * scaleBoost, 1.8), new THREE.MeshStandardMaterial({ color: 0x64748b }));
      hall.position.y = 0.6 * scaleBoost + 0.2;
      hall.castShadow = true;
      bodyGroup.add(hall);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.65, 1.1, 4), new THREE.MeshStandardMaterial({ color: 0x991b1b }));
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 1.2 * scaleBoost + 0.75;
      bodyGroup.add(roof);
    } else if (b.type === "archertower") {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 2.5 * scaleBoost, 8), new THREE.MeshStandardMaterial({ color: 0x64748b }));
      shaft.position.y = 1.25 * scaleBoost + 0.2;
      shaft.castShadow = true;
      bodyGroup.add(shaft);
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.95, 8), new THREE.MeshStandardMaterial({ color: 0x1d4ed8 }));
      top.position.y = 2.5 * scaleBoost + 0.62;
      bodyGroup.add(top);
    } else if (b.type === "cannon") {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.98, 0.55, 10), new THREE.MeshStandardMaterial({ color: 0x44403c }));
      base.position.y = 0.48;
      bodyGroup.add(base);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.5, 10), new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.75 }));
      barrel.rotation.x = Math.PI / 2.6;
      barrel.position.set(0, 0.95, 0.2);
      bodyGroup.add(barrel);
    } else if (b.type === "market") {
      const stall = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.85, 1.7), new THREE.MeshStandardMaterial({ color: 0x92400e }));
      stall.position.y = 0.62;
      stall.castShadow = true;
      bodyGroup.add(stall);
      const tent = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.32, 1.9), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
      tent.position.y = 1.22;
      bodyGroup.add(tent);
    } else if (b.type === "wall") {
      const wallCol = lvl >= 4 ? 0xd4af37 : lvl >= 2 ? 0x94a3b8 : 0x78716c;
      const wallMesh = new THREE.Mesh(
        new THREE.BoxGeometry(TILE * 0.98, 1.35 + (lvl - 1) * 0.2, TILE * 0.44),
        new THREE.MeshStandardMaterial({ color: wallCol, roughness: 0.75 })
      );
      wallMesh.position.y = (1.35 + (lvl - 1) * 0.2) / 2;
      wallMesh.castShadow = true;
      wallMesh.receiveShadow = true;
      bodyGroup.add(wallMesh);
      // Crenellation merlons on top so wall looks unmistakably Clash-like!
      [-1.0, 0, 1.0].forEach(mx => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, TILE * 0.48), new THREE.MeshStandardMaterial({ color: 0x57534e }));
        m.position.set(mx, 1.35 + (lvl - 1) * 0.2 + 0.14, 0);
        bodyGroup.add(m);
      });
    }

    // Apply 90-degree rotation around Y!
    bodyGroup.rotation.y = ((b.rot || 0) * Math.PI) / 2;
    g.add(bodyGroup);

    let floatSprite = null;
    if (b.type !== "wall") {
      const def = window.AradEmpire.Data.BUILDING_DEFS[b.type];
      floatSprite = makeTextSprite(`${def.icon} ${def.name} (${lvl})`);
      floatSprite.position.y = b.type === "townhall" ? 4.8 : 3.2;
      g.add(floatSprite);
    }

    g.position.set(b.gx * TILE, 0, b.gz * TILE);
    g.userData = { uid: b.uid, type: b.type };
    return { group: g, data: b, floatSprite, flameRef, crystalRef };
  }

  function rebuildWorld() {
    if (!scene) return;
    const S = window.AradEmpire.State;
    const D = window.AradEmpire.Data;
    const st = S.get();
    if (!st) return;

    const cap = S.getCapitalDef();
    const half = S.getTerritoryHalfSize();

    const skyCol = st.capitalId === "frosthold" ? 0x1e2c3e : st.capitalId === "sunveil" ? 0x2b1d12 : 0x132238;
    scene.background = new THREE.Color(skyCol);
    scene.fog = new THREE.FogExp2(skyCol, 0.0085);

    [gridGroup, buildingsGroup, treesGroup, beaconsGroup, unitsGroup].forEach(grp => {
      while (grp.children.length) grp.remove(grp.children[0]);
    });
    buildingMeshes.clear();
    expansionBeacons = [];
    patrolSoldiers = [];
    treeColliders = [];

    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({ color: 0x18251c, roughness: 0.95 })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.05;
    outerGround.receiveShadow = true;
    gridGroup.add(outerGround);

    const matA = new THREE.MeshStandardMaterial({ color: cap.groundHex, roughness: 0.88 });
    const matB = new THREE.MeshStandardMaterial({ color: cap.groundAltHex, roughness: 0.88 });
    const tileGeo = new THREE.BoxGeometry(TILE - 0.06, 0.12, TILE - 0.06);

    for (let gx = -half; gx <= half; gx++) {
      for (let gz = -half; gz <= half; gz++) {
        const tile = new THREE.Mesh(tileGeo, (gx + gz) % 2 === 0 ? matA : matB);
        tile.position.set(gx * TILE, -0.06, gz * TILE);
        tile.receiveShadow = true;
        tile.userData = { isTile: true, gx, gz };
        gridGroup.add(tile);
      }
    }

    const borderSpan = (half * 2 + 1) * TILE;
    const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(borderSpan, 0.28, borderSpan));
    const borderLine = new THREE.LineSegments(borderGeo, new THREE.LineBasicMaterial({ color: 0xfbbf24 }));
    borderLine.position.y = 0.08;
    gridGroup.add(borderLine);

    const treeTrunk = new THREE.MeshStandardMaterial({ color: 0x5c3a21 });
    const treeLeaf = new THREE.MeshStandardMaterial({ color: st.capitalId === "frosthold" ? 0x94a3b8 : 0x166534 });
    for (let i = 0; i < 42; i++) {
      const ang = (i / 42) * Math.PI * 2;
      const dist = (half + 2.2 + (i % 3) * 1.4) * TILE;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      const tg = new THREE.Group();
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 1.1, 6), treeTrunk);
      tr.position.y = 0.55;
      const lf = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.2, 7), treeLeaf);
      lf.position.y = 1.9;
      tg.add(tr, lf);
      tg.position.set(tx, 0, tz);
      treesGroup.add(tg);
      treeColliders.push({ x: tx, z: tz, r: 0.7 });
    }

    const nextTier = D.TERRITORY_TIERS.find(t => t.tier === st.territoryTier + 1);
    if (nextTier) {
      const bDist = (half + 1.15) * TILE;
      [[0, -bDist], [0, bDist], [-bDist, 0], [bDist, 0]].forEach(([bx, bz]) => {
        const bg = new THREE.Group();
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.35, 0.45, 1.8, 8),
          new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x38bdf8, emissiveIntensity: 0.7 })
        );
        post.position.y = 0.9;
        bg.add(post);
        const sp = makeTextSprite(`🌍 گسترش (${nextTier.costGold}🪙)`, "rgba(12,74,110,0.9)", "#38bdf8", "#e0f2fe");
        sp.position.y = 2.6;
        bg.add(sp);
        bg.position.set(bx, 0, bz);
        bg.userData = { isExpansionBeacon: true };
        beaconsGroup.add(bg);
        expansionBeacons.push(bg);
      });
    }

    st.placedBuildings.forEach(b => {
      const built = createBuildingMesh(b);
      buildingsGroup.add(built.group);
      buildingMeshes.set(b.uid, built);
    });

    const numSoldiers = Math.min(12, Math.max(3, Math.floor(S.getTotalSoldiers() / 800)));
    for (let i = 0; i < numSoldiers; i++) {
      const p = createPersonMesh(i % 2 === 0 ? 0x3b82f6 : 0xf59e0b, 0x991b1b, true);
      p.scale.setScalar(0.75);
      unitsGroup.add(p);
      patrolSoldiers.push({
        mesh: p,
        ang: (i / numSoldiers) * Math.PI * 2,
        rad: 5 + (i % 3) * 3.5,
        spd: 0.35 + (i % 2) * 0.16
      });
    }

    if (!aradAvatar) {
      aradAvatar = createPersonMesh(0x1e293b, 0xb91c1c, true);
      const crown = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.22, 5),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.5 })
      );
      crown.position.y = 1.28;
      aradAvatar.add(crown);
    }
    aradAvatar.visible = walkMode && !interior;
    unitsGroup.add(aradAvatar);

    // Adjust camera distance automatically when territory gets huge!
    orbit.dist = Math.max(orbit.dist, 24 + half * 2.1);
  }

  function spawnCollectBurst(x, z, colorHex) {
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), new THREE.MeshBasicMaterial({ color: colorHex }));
      m.position.set(x, 1.8, z);
      effectsGroup.add(m);
      floatEffects.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 4,
        vy: 3 + Math.random() * 3,
        vz: (Math.random() - 0.5) * 4,
        life: 0.8
      });
    }
  }

  function collectBuildingByUid(uid) {
    const S = window.AradEmpire.State;
    const st = S.get();
    if (!st) return false;
    const b = st.placedBuildings.find(x => x.uid === uid);
    if (!b || !b.pending || b.pending < 10) return false;
    const amt = Math.floor(b.pending);
    if (b.type === "goldmine") {
      st.gold += amt;
      spawnCollectBurst(b.gx * TILE, b.gz * TILE, 0xfacc15);
      window.AradEmpire.Audio.coin();
    } else if (b.type === "elixirwell") {
      st.elixir += amt;
      spawnCollectBurst(b.gx * TILE, b.gz * TILE, 0xd946ef);
      window.AradEmpire.Audio.coin();
    } else if (b.type === "cafe") {
      st.energy = Math.min(S.getMaxEnergy(), st.energy + amt);
      spawnCollectBurst(b.gx * TILE, b.gz * TILE, 0x38bdf8);
      window.AradEmpire.Audio.energy();
    }
    b.pending = 0;
    S.save();
    window.AradEmpire.UI.refreshHUD();
    return true;
  }

  function collectAll() {
    const st = window.AradEmpire.State.get();
    if (!st) return 0;
    let count = 0;
    st.placedBuildings.forEach(b => {
      if (b.pending >= 10 && collectBuildingByUid(b.uid)) count++;
    });
    return count;
  }

  // ==================== PLACEMENT & 90-DEGREE ROTATION ====================
  function makeGhostForType(type, rot) {
    const isWall = type === "wall";
    const geo = isWall ? new THREE.BoxGeometry(TILE * 0.98, 1.5, TILE * 0.44) : new THREE.BoxGeometry(TILE * 0.9, 1.4, TILE * 0.9);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.6 }));
    mesh.rotation.y = (rot * Math.PI) / 2;
    return mesh;
  }

  function updateGhostAtPointer(clientX, clientY) {
    if (!placementMode || !mount) return null;
    const rect = mount.getBoundingClientRect();
    pointerVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerVec, camera);
    const hits = raycaster.intersectObjects(gridGroup.children, false);
    const tileHit = hits.find(h => h.object.userData && h.object.userData.isTile);
    if (!tileHit) return null;

    const { gx, gz } = tileHit.object.userData;
    const valid = window.AradEmpire.State.canPlaceAt(placementMode.type, gx, gz, placementMode.uid);
    if (!ghostMesh) {
      ghostMesh = makeGhostForType(placementMode.type, placementMode.rot || 0);
      effectsGroup.add(ghostMesh);
    }
    ghostMesh.position.set(gx * TILE, 0.75, gz * TILE);
    ghostMesh.rotation.y = ((placementMode.rot || 0) * Math.PI) / 2;
    ghostMesh.material.color.setHex(valid ? 0x34d399 : 0xef4444);
    return { gx, gz, valid };
  }

  function startBuildPlacement(type) {
    const D = window.AradEmpire.Data;
    const S = window.AradEmpire.State;
    const st = S.get();
    const def = D.BUILDING_DEFS[type];
    if (!def || !st) return;

    if (st.gold < def.baseGold || st.elixir < def.baseElixir) {
      alert(`منابع کافی نیست! هزینه ساخت ${def.name}: ${def.baseGold} طلا` + (def.baseElixir ? ` و ${def.baseElixir} اکسیر` : ""));
      return;
    }

    if (ghostMesh) { effectsGroup.remove(ghostMesh); ghostMesh = null; }
    placementMode = { mode: "build", type, rot: 0 };
    selectedUid = null;
    window.AradEmpire.UI.renderBuildingQuickCard(null);
    document.getElementById("placement-banner-text").textContent = `خانه خالی را لمس کن تا ${def.name} ساخته شود (${def.baseGold}🪙) — کلید R یا چرخش برای دوران`;
    document.getElementById("placement-banner").classList.remove("hidden");
  }

  function startMovePlacement(uid) {
    const st = window.AradEmpire.State.get();
    const b = st && st.placedBuildings.find(x => x.uid === uid);
    if (!b) return;
    if (ghostMesh) { effectsGroup.remove(ghostMesh); ghostMesh = null; }
    const def = window.AradEmpire.Data.BUILDING_DEFS[b.type];
    placementMode = { mode: "move", type: b.type, uid, rot: b.rot || 0 };
    window.AradEmpire.UI.renderBuildingQuickCard(null);
    document.getElementById("placement-banner-text").textContent = `محل جدید برای جابه‌جایی ${def.name} را لمس کن`;
    document.getElementById("placement-banner").classList.remove("hidden");
  }

  function rotatePlacementOrSelected() {
    if (placementMode) {
      placementMode.rot = ((placementMode.rot || 0) + 1) % 4;
      if (ghostMesh) ghostMesh.rotation.y = (placementMode.rot * Math.PI) / 2;
      window.AradEmpire.Audio.click();
      return;
    }
    if (selectedUid) {
      rotateBuilding(selectedUid);
    }
  }

  function rotateBuilding(uid) {
    const S = window.AradEmpire.State;
    const st = S.get();
    const b = st && st.placedBuildings.find(x => x.uid === uid);
    if (!b) return;
    b.rot = ((b.rot || 0) + 1) % 4;
    S.save();
    window.AradEmpire.Audio.click();
    rebuildWorld();
    window.AradEmpire.UI.renderBuildingQuickCard(uid);
  }

  function cancelPlacement() {
    placementMode = null;
    if (ghostMesh) {
      effectsGroup.remove(ghostMesh);
      ghostMesh = null;
    }
    document.getElementById("placement-banner").classList.add("hidden");
  }

  function handleTap(clientX, clientY) {
    if (!mount || walkMode) return;
    const rect = mount.getBoundingClientRect();
    pointerVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerVec, camera);

    if (placementMode) {
      const hitInfo = updateGhostAtPointer(clientX, clientY);
      if (hitInfo && hitInfo.valid) {
        const S = window.AradEmpire.State;
        const D = window.AradEmpire.Data;
        const st = S.get();
        if (placementMode.mode === "build") {
          const def = D.BUILDING_DEFS[placementMode.type];
          st.gold -= def.baseGold;
          st.elixir -= def.baseElixir;
          st.placedBuildings.push({
            uid: "b_" + Date.now() + "_" + Math.floor(Math.random() * 999),
            type: placementMode.type,
            gx: hitInfo.gx,
            gz: hitInfo.gz,
            level: 1,
            pending: 0,
            rot: placementMode.rot || 0
          });
          S.save();
          window.AradEmpire.Audio.build();
          rebuildWorld();
          window.AradEmpire.UI.refreshHUD();

          // Continuous placement for Walls if player still has gold!
          if (placementMode.type === "wall" && st.gold >= def.baseGold) {
            if (ghostMesh) { effectsGroup.remove(ghostMesh); ghostMesh = null; }
          } else {
            cancelPlacement();
          }
        } else if (placementMode.mode === "move") {
          const b = st.placedBuildings.find(x => x.uid === placementMode.uid);
          if (b) {
            b.gx = hitInfo.gx;
            b.gz = hitInfo.gz;
            b.rot = placementMode.rot || 0;
            S.save();
            window.AradEmpire.Audio.build();
            cancelPlacement();
            rebuildWorld();
          }
        }
      }
      return;
    }

    const beaconHits = raycaster.intersectObjects(beaconsGroup.children, true);
    if (beaconHits.length) {
      window.AradEmpire.Audio.click();
      window.AradEmpire.UI.openExpandModal();
      return;
    }

    const bHits = raycaster.intersectObjects(buildingsGroup.children, true);
    if (bHits.length) {
      let obj = bHits[0].object;
      while (obj && !obj.userData.uid && obj.parent) obj = obj.parent;
      if (obj && obj.userData.uid) {
        selectedUid = obj.userData.uid;
        collectBuildingByUid(selectedUid);
        window.AradEmpire.Audio.click();
        window.AradEmpire.UI.renderBuildingQuickCard(selectedUid);
        return;
      }
    }

    selectedUid = null;
    window.AradEmpire.UI.renderBuildingQuickCard(null);
  }

  // ==================== SOLID COLLISION PHYSICS (EXTERIOR + INTERIOR) ====================
  function getExteriorBuildingBox(b) {
    const def = window.AradEmpire.Data.BUILDING_DEFS[b.type];
    const cx = b.gx * TILE;
    const cz = b.gz * TILE;
    const rotated = ((b.rot || 0) % 2) === 1;
    const hw = rotated ? def.halfD : def.halfW;
    const hd = rotated ? def.halfW : def.halfD;
    return { cx, cz, hw, hd };
  }

  function collidesExterior(nx, nz, radius) {
    const st = window.AradEmpire.State.get();
    if (!st) return false;
    for (const b of st.placedBuildings) {
      const box = getExteriorBuildingBox(b);
      if (
        nx + radius > box.cx - box.hw &&
        nx - radius < box.cx + box.hw &&
        nz + radius > box.cz - box.hd &&
        nz - radius < box.cz + box.hd
      ) {
        return true;
      }
    }
    for (const tc of treeColliders) {
      if (Math.hypot(nx - tc.x, nz - tc.z) < tc.r + radius) return true;
    }
    return false;
  }

  function collidesInterior(nx, nz, radius) {
    if (!interior) return false;
    if (Math.abs(nx) > 7.4 || Math.abs(nz) > 7.4) return true;
    for (const c of interior.colliders) {
      if (
        nx + radius > c.cx - c.hw &&
        nx - radius < c.cx + c.hw &&
        nz + radius > c.cz - c.hd &&
        nz - radius < c.cz + c.hd
      ) {
        return true;
      }
    }
    return false;
  }

  function moveWalkerSafely(dx, dz) {
    const S = window.AradEmpire.State;
    const radius = 0.45;
    const maxBound = (S.getTerritoryHalfSize() + 0.6) * TILE;
    const check = interior ? collidesInterior : collidesExterior;

    const tryX = Math.max(-maxBound, Math.min(maxBound, walker.x + dx));
    if (!check(tryX, walker.z, radius)) walker.x = tryX;

    const tryZ = Math.max(-maxBound, Math.min(maxBound, walker.z + dz));
    if (!check(walker.x, tryZ, radius)) walker.z = tryZ;
  }

  // ==================== REAL ENTERABLE 3D INTERIORS ====================
  function enterInterior(building) {
    if (!building) return;
    const D = window.AradEmpire.Data;
    const def = D.BUILDING_DEFS[building.type];
    if (!def || !def.canVisit) return;

    while (interiorRoot.children.length) interiorRoot.remove(interiorRoot.children[0]);

    const colliders = [];
    const animItems = [];

    // Floor & Enclosed Walls (16x16 room)
    const floorMatColor = building.type === "cafe" ? 0x6b4226 : building.type === "townhall" ? 0x475569 : building.type === "energyshrine" ? 0x1e293b : 0x3b3a36;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(16.5, 16.5),
      new THREE.MeshStandardMaterial({ color: floorMatColor, roughness: 0.85 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    interiorRoot.add(floor);

    const wallCol = building.type === "cafe" ? 0x7c4a2d : building.type === "energyshrine" ? 0x312e81 : 0x52525b;
    const wallMat = new THREE.MeshStandardMaterial({ color: wallCol, roughness: 0.8 });
    [
      [0, 2.5, -8.1, 16.4, 5, 0.4],
      [-8.1, 2.5, 0, 0.4, 5, 16.4],
      [8.1, 2.5, 0, 0.4, 5, 16.4],
      [-4.6, 2.5, 8.1, 7.2, 5, 0.4],
      [4.6, 2.5, 8.1, 7.2, 5, 0.4]
    ].forEach(([x, y, z, w, h, d]) => {
      const wMesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      wMesh.position.set(x, y, z);
      interiorRoot.add(wMesh);
    });

    // Ceiling & Warm Interior Lantern Light
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(16.5, 16.5), new THREE.MeshStandardMaterial({ color: 0x1e1b18, side: THREE.DoubleSide }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 5.0;
    interiorRoot.add(ceil);

    const ptLight = new THREE.PointLight(0xffdf8e, 1.4, 24);
    ptLight.position.set(0, 4.1, 0);
    interiorRoot.add(ptLight);

    // Exit Door Frame & Green Glowing Portal at South Wall (z = +7.9)
    const exitDoor = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 2.8, 0.25),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.85 })
    );
    exitDoor.position.set(0, 1.4, 7.95);
    interiorRoot.add(exitDoor);
    const exitLbl = makeTextSprite("🚪 خروج به حیاط", "rgba(20,83,45,0.92)", "#4ade80", "#dcfce7");
    exitLbl.position.set(0, 3.2, 7.5);
    interiorRoot.add(exitLbl);

    let station = { x: 0, z: -4.2, title: def.name, desc: def.helpEffect, btnText: "تعامل با مکان" };

    if (building.type === "cafe") {
      // Bar Counter at North + Espresso Machine + Samovar + Barista + Tables + Soldiers!
      const bar = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.1, 1.2), new THREE.MeshStandardMaterial({ color: 0x5c3317 }));
      bar.position.set(0, 0.55, -5.2);
      interiorRoot.add(bar);
      colliders.push({ cx: 0, cz: -5.2, hw: 3.1, hd: 0.65 });

      const samovar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.9, 12), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 }));
      samovar.position.set(-1.1, 1.55, -5.2);
      interiorRoot.add(samovar);

      const barista = createPersonMesh(0xf59e0b, 0x78350f, false);
      barista.position.set(0, 0, -6.5);
      interiorRoot.add(barista);

      [[-3.6, -1.2], [3.6, -1.2], [-3.6, 2.4], [3.6, 2.4]].forEach(([tx, tz], idx) => {
        const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.12, 14), new THREE.MeshStandardMaterial({ color: 0x78350f }));
        tbl.position.set(tx, 0.85, tz);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.85, 8), new THREE.MeshStandardMaterial({ color: 0x451a03 }));
        leg.position.set(tx, 0.42, tz);
        interiorRoot.add(tbl, leg);
        colliders.push({ cx: tx, cz: tz, hw: 1.0, hd: 1.0 });

        if (idx < 3) {
          const guest = createPersonMesh(0x3b82f6, 0x1e3a8a, false);
          guest.position.set(tx + (idx % 2 === 0 ? 1.2 : -1.2), 0, tz);
          guest.rotation.y = idx % 2 === 0 ? -Math.PI / 2 : Math.PI / 2;
          interiorRoot.add(guest);
        }
      });

      station = {
        x: 0, z: -3.5,
        title: "☕ پیشخوان کافه آریانا",
        desc: "باریستای امپراتوری آماده سرو اسپرسو انرژی ⚡ و ضیافت تقویت افراد است!",
        btnText: "☕ سفارش نوشیدنی و تقویت سپاه"
      };
    } else if (building.type === "armycamp") {
      // Campfire + War Map Strategy Table + Weapon Racks + Guards
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ color: 0x7f1d1d }));
      rug.rotation.x = -Math.PI / 2;
      rug.position.y = 0.02;
      interiorRoot.add(rug);

      const mapTbl = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.95, 2.2), new THREE.MeshStandardMaterial({ color: 0x78350f }));
      mapTbl.position.set(0, 0.48, -3.5);
      interiorRoot.add(mapTbl);
      colliders.push({ cx: 0, cz: -3.5, hw: 1.85, hd: 1.15 });

      const mapTop = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 1.8), new THREE.MeshStandardMaterial({ color: 0x4d7c0f }));
      mapTop.rotation.x = -Math.PI / 2;
      mapTop.position.set(0, 0.98, -3.5);
      interiorRoot.add(mapTop);

      const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.4, 0.7, 10), new THREE.MeshStandardMaterial({ color: 0x44403c }));
      brazier.position.set(-4.5, 0.35, -2.0);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.9, 6), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf59e0b, emissiveIntensity: 1.4 }));
      flame.position.set(-4.5, 1.1, -2.0);
      interiorRoot.add(brazier, flame);
      colliders.push({ cx: -4.5, cz: -2.0, hw: 0.65, hd: 0.65 });
      animItems.push(flame);

      [[-3.2, -4.5], [3.2, -4.5], [4.5, 1.5]].forEach(([sx, sz]) => {
        const s = createPersonMesh(0x3b82f6, 0x991b1b, true);
        s.position.set(sx, 0, sz);
        interiorRoot.add(s);
        colliders.push({ cx: sx, cz: sz, hw: 0.45, hd: 0.45 });
      });

      station = {
        x: 0, z: -1.8,
        title: "⛺ میز فرماندهی کمپ نظامی",
        desc: "فرماندهان رزم منتظر دستور رژه، تمرین تقویت نیروها و تربیت سپاه هستند!",
        btnText: "⛺ رژه تقویت و تربیت سپاه"
      };
    } else if (building.type === "townhall") {
      // Royal Throne Room
      const carpet = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 13), new THREE.MeshStandardMaterial({ color: 0x991b1b }));
      carpet.rotation.x = -Math.PI / 2;
      carpet.position.y = 0.02;
      interiorRoot.add(carpet);

      const throne = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 1.6), new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.7 }));
      throne.position.set(0, 1.1, -5.8);
      interiorRoot.add(throne);
      colliders.push({ cx: 0, cz: -5.8, hw: 1.2, hd: 0.9 });

      [[-4.2, -3], [4.2, -3], [-4.2, 2], [4.2, 2]].forEach(([px, pz]) => {
        const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 5, 10), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
        pil.position.set(px, 2.5, pz);
        interiorRoot.add(pil);
        colliders.push({ cx: px, cz: pz, hw: 0.55, hd: 0.55 });
      });

      station = {
        x: 0, z: -3.5,
        title: "🏰 تخت شاهنشاهی تالار فرمانروایی",
        desc: "از اینجا می‌توانی کل امپراتوری را ارتقا دهی یا مرزهای قلمرو را گسترش دهی.",
        btnText: "🏰 مدیریت ارتقا و گسترش قلمرو"
      };
    } else if (building.type === "energyshrine") {
      const altar = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0x334155 }));
      altar.position.set(0, 0.55, -2.5);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.4 }));
      crystal.position.set(0, 2.3, -2.5);
      interiorRoot.add(altar, crystal);
      colliders.push({ cx: 0, cz: -2.5, hw: 1.6, hd: 1.6 });
      animItems.push(crystal);

      station = {
        x: 0, z: -0.2,
        title: "⚡ محراب انرژی آریانا",
        desc: "با لمس کریستال انرژی، قدرت جادویی آراد برای نبرد اول‌شخص کاملاً شارژ می‌شود!",
        btnText: "⚡ دریافت +۳۵ انرژی فوری"
      };
    } else {
      // Barracks, Market, Goldmine, Elixirwell, Watchtower clean interior
      const desk = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.0, 1.4), new THREE.MeshStandardMaterial({ color: 0x78350f }));
      desk.position.set(0, 0.5, -4.0);
      interiorRoot.add(desk);
      colliders.push({ cx: 0, cz: -4.0, hw: 1.95, hd: 0.75 });

      const npc = createPersonMesh(0xd97706, 0x1e3a8a, false);
      npc.position.set(0, 0, -5.3);
      interiorRoot.add(npc);

      station = {
        x: 0, z: -2.0,
        title: `${def.icon} فضای داخلی ${def.name}`,
        desc: def.helpEffect,
        btnText: building.type === "barracks" ? "⚔️ تربیت سپاه" : building.type === "market" ? "⚖️ تنظیم مالیات" : "✨ برداشت منابع / ارتقا"
      };
    }

    const stMarker = makeTextSprite(`✨ ${station.title}`, "rgba(12,74,110,0.9)", "#38bdf8", "#e0f2fe");
    stMarker.position.set(station.x, 2.5, station.z);
    interiorRoot.add(stMarker);

    interior = { building, colliders, station, exitZ: 6.4, animItems };
    exteriorRoot.visible = false;
    interiorRoot.visible = true;
    scene.background = new THREE.Color(0x0b0f19);

    walker.x = 0;
    walker.z = 5.0;
    walker.yaw = 0;
    walker.pitch = -0.05;
    walker.nearUid = null;

    document.getElementById("btn-exit-interior").classList.remove("hidden");
    document.getElementById("walk-loc-title").textContent = `🚪 داخل ${def.name} (به طرف پیشخوان یا در خروج حرکت کن)`;
    document.getElementById("walk-quick-locs").classList.add("hidden");
    window.AradEmpire.Audio.build();
  }

  function exitInterior() {
    if (!interior) return;
    const b = interior.building;
    interior = null;
    interiorRoot.visible = false;
    exteriorRoot.visible = true;

    const st = window.AradEmpire.State.get();
    const capCol = st && st.capitalId === "frosthold" ? 0x1e2c3e : st && st.capitalId === "sunveil" ? 0x2b1d12 : 0x132238;
    scene.background = new THREE.Color(capCol);

    const def = window.AradEmpire.Data.BUILDING_DEFS[b.type];
    const box = getExteriorBuildingBox(b);
    walker.x = box.cx;
    walker.z = box.cz + box.hd + 1.4;
    walker.yaw = Math.PI;
    walker.nearUid = null;

    document.getElementById("btn-exit-interior").classList.add("hidden");
    document.getElementById("walk-interact-card").classList.add("hidden");
    document.getElementById("walk-loc-title").textContent = `🚶 خارج از ${def.name} • پیاده‌روی در قلمرو`;
    document.getElementById("walk-quick-locs").classList.remove("hidden");
    window.AradEmpire.Audio.click();
  }

  // ==================== WALK MODE CONTROLLER ====================
  function enterWalkMode(targetUid, enterDirectly) {
    const st = window.AradEmpire.State.get();
    if (!st) return;
    cancelPlacement();
    selectedUid = null;
    window.AradEmpire.UI.renderBuildingQuickCard(null);

    walkMode = true;
    walker.nearUid = null;
    if (aradAvatar) aradAvatar.visible = true;

    document.getElementById("walk-mode-overlay").classList.remove("hidden");
    document.getElementById("village-toolbar").classList.add("hidden");
    document.getElementById("village-corner-status").classList.add("hidden");
    document.getElementById("walk-quick-locs").classList.remove("hidden");
    renderWalkQuickBar();

    if (targetUid) {
      const b = st.placedBuildings.find(x => x.uid === targetUid);
      if (b && enterDirectly) {
        enterInterior(b);
        return;
      }
      visitBuildingByUid(targetUid);
    } else {
      walker.x = 0;
      walker.z = 4.6;
      walker.yaw = Math.PI;
    }

    window.AradEmpire.Audio.horn();
  }

  function exitWalkMode() {
    if (interior) exitInterior();
    walkMode = false;
    if (aradAvatar) aradAvatar.visible = false;
    document.getElementById("walk-mode-overlay").classList.add("hidden");
    document.getElementById("walk-interact-card").classList.add("hidden");
    document.getElementById("village-toolbar").classList.remove("hidden");
    document.getElementById("village-corner-status").classList.remove("hidden");
    window.AradEmpire.Audio.click();
  }

  function visitBuildingByUid(uid) {
    if (interior) exitInterior();
    const st = window.AradEmpire.State.get();
    const b = st && st.placedBuildings.find(x => x.uid === uid);
    if (!b) return;
    walker.nearUid = null;
    const box = getExteriorBuildingBox(b);
    walker.x = box.cx;
    walker.z = box.cz + box.hd + 1.25;
    walker.yaw = 0;
    walker.pitch = -0.1;
  }

  function renderWalkQuickBar() {
    const st = window.AradEmpire.State.get();
    const D = window.AradEmpire.Data;
    const bar = document.getElementById("walk-quick-locs");
    if (!st || !bar) return;

    const visitable = [];
    const seen = new Set();
    ["cafe", "armycamp", "townhall", "barracks", "energyshrine", "market"].forEach(type => {
      const found = st.placedBuildings.find(b => b.type === type);
      if (found && !seen.has(found.uid)) {
        seen.add(found.uid);
        visitable.push(found);
      }
    });

    bar.innerHTML = visitable.map(b => {
      const def = D.BUILDING_DEFS[b.type];
      return `<button class="walk-loc-chip" data-visit="${b.uid}">${def.icon} ورود به ${def.name}</button>`;
    }).join("");

    bar.querySelectorAll("[data-visit]").forEach(btn => {
      btn.addEventListener("click", () => {
        const b = st.placedBuildings.find(x => x.uid === btn.dataset.visit);
        if (b) enterInterior(b);
      });
    });
  }

  function updateWalkMode(dt) {
    const S = window.AradEmpire.State;
    const D = window.AradEmpire.Data;
    const st = S.get();
    if (!st) return;

    let moveFwd = -walker.joyY;
    let moveRight = walker.joyX;
    if (keys["KeyW"] || keys["ArrowUp"]) moveFwd += 1;
    if (keys["KeyS"] || keys["ArrowDown"]) moveFwd -= 1;
    if (keys["KeyD"]) moveRight += 1;
    if (keys["KeyA"]) moveRight -= 1;
    if (keys["ArrowLeft"]) walker.yaw += 1.9 * dt;
    if (keys["ArrowRight"]) walker.yaw -= 1.9 * dt;

    const len = Math.hypot(moveFwd, moveRight);
    if (len > 0.05) {
      const nf = moveFwd / Math.max(1, len);
      const nr = moveRight / Math.max(1, len);
      const speed = interior ? 5.8 : 7.5;
      const sinY = Math.sin(walker.yaw);
      const cosY = Math.cos(walker.yaw);
      const dx = (-sinY * nf + cosY * nr) * speed * dt;
      const dz = (-cosY * nf - sinY * nr) * speed * dt;
      moveWalkerSafely(dx, dz);
    }

    if (interior) {
      // Animate interior items
      interior.animItems.forEach(item => { item.rotation.y += dt * 1.5; });

      // True First-Person Walk View Inside Building!
      camera.position.set(walker.x, 1.75, walker.z);
      const lookX = walker.x - Math.sin(walker.yaw) * 6;
      const lookZ = walker.z - Math.cos(walker.yaw) * 6;
      camera.lookAt(lookX, 1.75 + walker.pitch * 4, lookZ);

      // Walk back to glowing exit door to leave naturally!
      if (walker.z > 6.8 && Math.abs(walker.x) < 1.6) {
        exitInterior();
        return;
      }

      const card = document.getElementById("walk-interact-card");
      const distStation = Math.hypot(walker.x - interior.station.x, walker.z - interior.station.z);
      if (distStation < 3.4) {
        if (walker.nearUid !== "station") {
          walker.nearUid = "station";
          const b = interior.building;
          card.innerHTML = `
            <h4>${interior.station.title}</h4>
            <p>${interior.station.desc}</p>
            <button class="btn-clash-gold" id="btn-interior-act" style="padding:8px;font-size:0.82rem;">${interior.station.btnText}</button>
          `;
          card.classList.remove("hidden");
          document.getElementById("btn-interior-act").addEventListener("click", () => {
            if (b.type === "cafe") window.AradEmpire.UI.openCafeCampModal("cafe");
            else if (b.type === "armycamp") window.AradEmpire.UI.openCafeCampModal("camp");
            else if (b.type === "barracks") window.AradEmpire.UI.openTrainModal();
            else if (b.type === "market") window.AradEmpire.UI.openTaxModal();
            else if (b.type === "energyshrine") {
              st.energy = Math.min(S.getMaxEnergy(), st.energy + 35);
              S.save();
              window.AradEmpire.Audio.energy();
              window.AradEmpire.UI.refreshHUD();
              alert("⚡ ۳۵ انرژی دریافت شد!");
            } else {
              window.AradEmpire.UI.openShopModal();
            }
          });
        }
      } else if (walker.nearUid === "station") {
        walker.nearUid = null;
        card.classList.add("hidden");
      }
      return;
    }

    // Exterior Walk Mode (Over-shoulder 3D Avatar with Solid Collisions)
    if (aradAvatar) {
      aradAvatar.position.set(walker.x, 0, walker.z);
      aradAvatar.rotation.y = walker.yaw + Math.PI;
    }

    const camDist = 3.2;
    camera.position.set(walker.x + Math.sin(walker.yaw) * camDist, 2.35, walker.z + Math.cos(walker.yaw) * camDist);
    camera.lookAt(walker.x - Math.sin(walker.yaw) * 6, 1.5 + walker.pitch * 3, walker.z - Math.cos(walker.yaw) * 6);

    let best = null;
    let bestD = 3.8;
    st.placedBuildings.forEach(b => {
      const def = D.BUILDING_DEFS[b.type];
      if (!def || !def.canVisit) return;
      const d = Math.hypot(walker.x - b.gx * TILE, walker.z - b.gz * TILE);
      if (d < bestD) { bestD = d; best = b; }
    });

    const card = document.getElementById("walk-interact-card");
    if (best && best.uid !== walker.nearUid) {
      walker.nearUid = best.uid;
      const def = D.BUILDING_DEFS[best.type];
      card.innerHTML = `
        <h4>${def.icon} مقابل ورودی «${def.name}» هستی</h4>
        <p>${def.helpEffect}</p>
        <button class="btn-clash-gold" id="btn-walk-enter-door" style="padding:8px;font-size:0.82rem;">🚪 ورود واقعی به داخل ${def.name}</button>
      `;
      card.classList.remove("hidden");
      document.getElementById("btn-walk-enter-door").addEventListener("click", () => enterInterior(best));
    } else if (!best && walker.nearUid) {
      walker.nearUid = null;
      card.classList.add("hidden");
    }
  }

  function setupJoystick() {
    const joy = document.getElementById("walk-joystick");
    const knob = document.getElementById("walk-joystick-knob");
    if (!joy || !knob) return;
    let activeId = null;

    function updateKnob(cx, cy) {
      const rect = joy.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      let dx = cx - centerX;
      let dy = cy - centerY;
      const maxR = 34;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      walker.joyX = dx / maxR;
      walker.joyY = dy / maxR;
    }

    joy.addEventListener("pointerdown", e => {
      const st = window.AradEmpire.State.get();
      if (!st || st.graphicsMode !== "3d") return;
      e.stopPropagation();
      activeId = e.pointerId;
      joy.setPointerCapture(e.pointerId);
      updateKnob(e.clientX, e.clientY);
    });
    joy.addEventListener("pointermove", e => { if (activeId === e.pointerId) updateKnob(e.clientX, e.clientY); });
    const end = e => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      knob.style.transform = "translate(0, 0)";
      walker.joyX = 0;
      walker.joyY = 0;
    };
    joy.addEventListener("pointerup", end);
    joy.addEventListener("pointercancel", end);
  }

  function resize() {
    if (!mount || !renderer || !camera) return;
    const rect = mount.getBoundingClientRect();
    const w = Math.max(300, rect.width);
    const h = Math.max(300, rect.height);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    clockTime += dt;

    buildingMeshes.forEach(entry => {
      if (entry.flameRef) entry.flameRef.scale.y = 0.85 + Math.sin(clockTime * 11) * 0.22;
      if (entry.crystalRef) {
        entry.crystalRef.rotation.y += dt * 1.8;
        entry.crystalRef.position.y = (entry.data.type === "energyshrine" ? 1.95 : 0.68) + Math.sin(clockTime * 2.6) * 0.08;
      }
      if (entry.floatSprite) {
        entry.floatSprite.visible = !walkMode;
        if (!walkMode && (entry.data.type === "goldmine" || entry.data.type === "elixirwell" || entry.data.type === "cafe")) {
          entry.floatSprite.position.y = 3.2 + Math.sin(clockTime * 2.5 + entry.data.gx) * 0.14;
        }
      }
    });

    expansionBeacons.forEach((b, i) => { b.position.y = Math.sin(clockTime * 2.2 + i) * 0.12; });
    patrolSoldiers.forEach(ps => {
      ps.ang += ps.spd * dt;
      ps.mesh.position.set(Math.cos(ps.ang) * ps.rad, 0, Math.sin(ps.ang) * ps.rad);
      ps.mesh.rotation.y = -ps.ang;
    });

    for (let i = floatEffects.length - 1; i >= 0; i--) {
      const ef = floatEffects[i];
      ef.life -= dt;
      ef.mesh.position.x += ef.vx * dt;
      ef.mesh.position.y += ef.vy * dt;
      ef.mesh.position.z += ef.vz * dt;
      ef.vy -= 9 * dt;
      if (ef.life <= 0) { effectsGroup.remove(ef.mesh); floatEffects.splice(i, 1); }
    }

    if (walkMode) {
      updateWalkMode(dt);
    } else if (camera) {
      const cx = orbit.targetX + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist;
      const cy = Math.sin(orbit.pitch) * orbit.dist;
      const cz = orbit.targetZ + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist;
      camera.position.set(cx, cy, cz);
      camera.lookAt(orbit.targetX, 0.5, orbit.targetZ);
    }

    renderer.render(scene, camera);
    animId = requestAnimationFrame(loop);
  }

  function init() {
    mount = document.getElementById("village-3d-mount");
    if (!mount || typeof THREE === "undefined") return;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(48, 1, 0.2, 240);
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = "none";
    mount.appendChild(renderer.domElement);

    raycaster = new THREE.Raycaster();
    pointerVec = new THREE.Vector2();

    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x3f2e1d, 0.88);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff4d4, 1.05);
    sun.position.set(18, 32, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    exteriorRoot = new THREE.Group();
    interiorRoot = new THREE.Group();
    interiorRoot.visible = false;
    scene.add(exteriorRoot, interiorRoot);

    gridGroup = new THREE.Group();
    buildingsGroup = new THREE.Group();
    treesGroup = new THREE.Group();
    beaconsGroup = new THREE.Group();
    unitsGroup = new THREE.Group();
    effectsGroup = new THREE.Group();
    exteriorRoot.add(gridGroup, treesGroup, beaconsGroup, buildingsGroup, unitsGroup, effectsGroup);

    mount.addEventListener("pointerdown", e => {
      pointerDown = true;
      pointerMoved = false;
      downX = lastX = e.clientX;
      downY = lastY = e.clientY;
    });

    mount.addEventListener("pointermove", e => {
      if (placementMode && !walkMode) updateGhostAtPointer(e.clientX, e.clientY);
      if (!pointerDown) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7) pointerMoved = true;

      if (walkMode) {
        walker.yaw -= dx * 0.007;
        walker.pitch = Math.max(-0.5, Math.min(0.45, walker.pitch - dy * 0.004));
      } else if (pointerMoved) {
        orbit.yaw -= dx * 0.006;
        orbit.pitch = Math.max(0.42, Math.min(1.28, orbit.pitch + dy * 0.005));
      }
    });

    mount.addEventListener("pointerup", e => {
      if (pointerDown && !pointerMoved) handleTap(e.clientX, e.clientY);
      pointerDown = false;
    });

    mount.addEventListener("wheel", e => {
      if (walkMode) return;
      orbit.dist = Math.max(12, Math.min(68, orbit.dist + e.deltaY * 0.025));
    }, { passive: true });

    window.addEventListener("keydown", e => {
      const st = window.AradEmpire.State.get();
      if (!st || st.graphicsMode !== "3d") return;
      keys[e.code] = true;
      if (e.code === "KeyR" && placementMode) rotatePlacementOrSelected();
    });
    window.addEventListener("keyup", e => { keys[e.code] = false; });
    window.addEventListener("resize", resize);

    setupJoystick();
    resize();
  }

  function start() {
    if (!renderer) return;
    rebuildWorld();
    resize();
    if (!animId) {
      lastTs = 0;
      animId = requestAnimationFrame(loop);
    }
  }

  function stop() {
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
  }

  function setVisible(vis) {
    if (renderer && renderer.domElement) {
      renderer.domElement.style.display = vis ? "block" : "none";
    }
    if (!vis) stop();
  }

  window.AradEmpire.Village3D = {
    init,
    start,
    stop,
    resize,
    setVisible,
    rebuildWorld,
    collectAll,
    startBuildPlacement,
    startMovePlacement,
    rotateBuilding,
    rotatePlacementOrSelected,
    cancelPlacement,
    enterWalkMode,
    exitWalkMode,
    enterInterior,
    exitInterior,
    isWalking() { return walkMode; }
  };
})();
