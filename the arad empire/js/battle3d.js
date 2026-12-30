(function () {
  window.AradEmpire = window.AradEmpire || {};

  const LOGICAL_W = 420;
  const LOGICAL_H = 460;
  const WORLD_SCALE = 0.14;

  function toWX(lx) { return (lx - LOGICAL_W / 2) * WORLD_SCALE; }
  function toWZ(ly) { return (ly - LOGICAL_H / 2) * WORLD_SCALE; }
  function toLX(wx) { return wx / WORLD_SCALE + LOGICAL_W / 2; }
  function toLY(wz) { return wz / WORLD_SCALE + LOGICAL_H / 2; }

  const HIGH_GROUND_ZONES = [
    { x: 18, y: 120, w: 66, h: 115, label: "ارتفاعات چپ" },
    { x: 336, y: 120, w: 66, h: 115, label: "ارتفاعات راست" }
  ];
  const FLANK_ZONES = [
    { x: 12, y: 245, w: 74, h: 135, label: "جناح چپ" },
    { x: 334, y: 245, w: 74, h: 135, label: "جناح راست" }
  ];

  function isInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function isDeployable(lx, ly) {
    if (ly >= 290 && ly <= LOGICAL_H - 12 && lx >= 12 && lx <= LOGICAL_W - 12) return true;
    for (const r of HIGH_GROUND_ZONES) if (isInRect(lx, ly, r)) return true;
    for (const r of FLANK_ZONES) if (isInRect(lx, ly, r)) return true;
    return false;
  }

  function getZoneFlags(lx, ly) {
    let highGround = false;
    let flank = false;
    for (const r of HIGH_GROUND_ZONES) if (isInRect(lx, ly, r)) highGround = true;
    for (const r of FLANK_ZONES) if (isInRect(lx, ly, r)) flank = true;
    return { highGround, flank };
  }

  let mount = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let animId = null;
  let raycaster = null;
  let pointerVec = null;

  let arenaGroup = null;
  let unitsGroup = null;
  let projGroup = null;
  let fxGroup = null;
  let groundMesh = null;
  let deployTargets = [];

  // First-person 3D sword & shield viewmodel attached to camera
  let viewModelGroup = null;
  let swordModel = null;
  let shieldModel = null;

  let battleState = null;

  const aerialCam = {
    yaw: 0,
    pitch: 0.78,
    dist: 52,
    targetX: 0,
    targetZ: -2
  };

  const fps = {
    active: false,
    yaw: 0,
    pitch: -0.04,
    joyX: 0,
    joyY: 0,
    blocking: false,
    slashTimer: 0,
    slashCd: 0,
    bobTime: 0
  };
  const keys = {};

  let pointerDown = false;
  let pointerMoved = false;
  let downX = 0, downY = 0, lastX = 0, lastY = 0;
  let lastTs = 0;

  function makeUnitMesh(kind, isEnemy) {
    const g = new THREE.Group();
    if (kind === "catapult") {
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.5, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 })
      );
      base.position.y = 0.35;
      base.castShadow = true;
      g.add(base);
      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 1.5, 0.24),
        new THREE.MeshStandardMaterial({ color: 0x92400e })
      );
      arm.position.set(0, 1.1, 0);
      arm.rotation.x = -0.45;
      g.add(arm);
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.6 })
      );
      rock.position.set(0, 1.75, 0.35);
      g.add(rock);
    } else if (kind === "cavalry") {
      const horse = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.75, 1.45),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 })
      );
      horse.position.y = 0.5;
      horse.castShadow = true;
      g.add(horse);
      const rider = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 0.75, 8),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.45 })
      );
      rider.position.set(0, 1.1, 0);
      g.add(rider);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf1c29b }));
      head.position.set(0, 1.6, 0);
      g.add(head);
    } else {
      const bodyCol = isEnemy ? 0xe11d48 : kind === "hero" ? 0xfacc15 : kind === "archer" ? 0x10b981 : 0x3b82f6;
      const sc = kind === "hero" ? 1.35 : 1.0;
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3 * sc, 0.35 * sc, 0.9 * sc, 8),
        new THREE.MeshStandardMaterial({ color: bodyCol, metalness: 0.35, roughness: 0.45 })
      );
      body.position.y = 0.5 * sc;
      body.castShadow = true;
      g.add(body);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.24 * sc, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xf1c29b })
      );
      head.position.y = 1.1 * sc;
      g.add(head);
      if (kind === "hero") {
        const crown = new THREE.Mesh(
          new THREE.ConeGeometry(0.22, 0.28, 5),
          new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.7 })
        );
        crown.position.y = 1.48 * sc;
        g.add(crown);
      }
      const weap = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.85 * sc, 0.09),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8 })
      );
      weap.position.set(0.38 * sc, 0.72 * sc, 0.2 * sc);
      weap.rotation.x = 0.5;
      g.add(weap);
    }

    // 3D HP bar above unit
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    hpBg.position.y = kind === "hero" ? 2.15 : 1.7;
    hpBg.rotation.x = -0.5;
    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.04, 0.1),
      new THREE.MeshBasicMaterial({ color: isEnemy ? 0xfb7185 : 0x34d399, side: THREE.DoubleSide })
    );
    hpFill.position.set(0, 0, 0.01);
    hpBg.add(hpFill);
    g.add(hpBg);
    g.userData.hpFill = hpFill;
    g.userData.hpBg = hpBg;
    return g;
  }

  function makeStructureMesh(s) {
    const g = new THREE.Group();
    if (s.type === "wall") {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 2.3, 1.8),
        new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.85 })
      );
      m.position.y = 1.15;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    } else if (s.type === "townhall") {
      const base = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.2, 4.6), new THREE.MeshStandardMaterial({ color: 0x64748b }));
      base.position.y = 1.6;
      base.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.7, 2.6, 4), new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.25 }));
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 4.4;
      roof.castShadow = true;
      g.add(base, roof);
    } else if (s.type === "tower") {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 4.2, 8), new THREE.MeshStandardMaterial({ color: 0x475569 }));
      base.position.y = 2.1;
      base.castShadow = true;
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.5, 8), new THREE.MeshStandardMaterial({ color: 0x1e40af }));
      top.position.y = 4.9;
      g.add(base, top);
    } else if (s.type === "mortar") {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 1.3, 10), new THREE.MeshStandardMaterial({ color: 0x7c2d12 }));
      base.position.y = 0.65;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 1.4, 10), new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.7 }));
      bowl.rotation.x = 0.35;
      bowl.position.y = 1.6;
      g.add(base, bowl);
    } else {
      const col = s.type === "gold" ? 0xfacc15 : 0xc026d3;
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 2.6), new THREE.MeshStandardMaterial({ color: col, metalness: 0.45, roughness: 0.35 }));
      box.position.y = 0.9;
      box.castShadow = true;
      g.add(box);
    }

    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 0.28),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    hpBg.position.y = s.type === "wall" ? 2.8 : s.type === "townhall" ? 6.2 : 5.6;
    hpBg.visible = false;
    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(2.9, 0.2),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
    );
    hpFill.position.z = 0.02;
    hpBg.add(hpFill);
    g.add(hpBg);

    g.userData.hpBg = hpBg;
    g.userData.hpFill = hpFill;
    g.position.set(toWX(s.x), 0, toWZ(s.y));
    return g;
  }

  function buildViewModel() {
    if (viewModelGroup) camera.remove(viewModelGroup);
    viewModelGroup = new THREE.Group();

    // First-person Royal Sword (bottom-right)
    swordModel = new THREE.Group();
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.15, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.85, roughness: 0.15, emissive: 0x38bdf8, emissiveIntensity: 0.18 })
    );
    blade.position.y = 0.58;
    const guard = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.06, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75 })
    );
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.035, 0.24, 8),
      new THREE.MeshStandardMaterial({ color: 0x78350f })
    );
    grip.position.y = -0.14;
    swordModel.add(blade, guard, grip);
    swordModel.position.set(0.52, -0.45, -0.82);
    swordModel.rotation.set(-0.35, 0.2, 0.25);

    // First-person Royal Shield (bottom-left)
    shieldModel = new THREE.Group();
    const shieldBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.68, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.55, roughness: 0.35 })
    );
    const shieldRim = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.74, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.8 })
    );
    shieldRim.position.z = -0.015;
    shieldModel.add(shieldBody, shieldRim);
    shieldModel.position.set(-0.62, -0.46, -0.78);
    shieldModel.rotation.set(0.1, 0.38, -0.08);

    viewModelGroup.add(swordModel, shieldModel);
    viewModelGroup.visible = false;
    camera.add(viewModelGroup);
  }

  function rebuildArenaScene() {
    [arenaGroup, unitsGroup, projGroup, fxGroup].forEach(g => {
      while (g.children.length) g.remove(g.children[0]);
    });

    const camp = battleState.campaign;
    const sky = camp.groundHex || 0x1b2b20;
    scene.background = new THREE.Color(0x0f172a);
    scene.fog = new THREE.FogExp2(0x0f172a, 0.0085);

    // Main Arena Terrain
    deployTargets = [];
    groundMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(LOGICAL_W * WORLD_SCALE + 22, LOGICAL_H * WORLD_SCALE + 22),
      new THREE.MeshStandardMaterial({ color: sky, roughness: 0.92 })
    );
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.receiveShadow = true;
    arenaGroup.add(groundMesh);
    deployTargets.push(groundMesh);

    // Raised 3D High-Ground Cliffs (ارتفاعات چپ و راست)
    HIGH_GROUND_ZONES.forEach(r => {
      const w = r.w * WORLD_SCALE;
      const d = r.h * WORLD_SCALE;
      const cliff = new THREE.Mesh(
        new THREE.BoxGeometry(w, 1.35, d),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
      );
      cliff.position.set(toWX(r.x + r.w / 2), 0.68, toWZ(r.y + r.h / 2));
      arenaGroup.add(cliff);
      deployTargets.push(cliff);
    });

    // Flank Lane Highlights (جناحین)
    FLANK_ZONES.forEach(r => {
      const w = r.w * WORLD_SCALE;
      const d = r.h * WORLD_SCALE;
      const lane = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.16, side: THREE.DoubleSide })
      );
      lane.rotation.x = -Math.PI / 2;
      lane.position.set(toWX(r.x + r.w / 2), 0.04, toWZ(r.y + r.h / 2));
      arenaGroup.add(lane);
    });

    // Frontline Deployment Zone
    const depZone = new THREE.Mesh(
      new THREE.PlaneGeometry((LOGICAL_W - 28) * WORLD_SCALE, (LOGICAL_H - 306) * WORLD_SCALE),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.14, side: THREE.DoubleSide })
    );
    depZone.rotation.x = -Math.PI / 2;
    depZone.position.set(0, 0.03, toWZ(292 + (LOGICAL_H - 306) / 2));
    arenaGroup.add(depZone);

    // 3D Enemy Structures
    battleState.structures.forEach(s => {
      s.mesh = makeStructureMesh(s);
      arenaGroup.add(s.mesh);
    });

    // 3D Enemy Garrison
    battleState.enemyUnits.forEach(en => {
      en.mesh = makeUnitMesh("infantry", true);
      en.mesh.position.set(toWX(en.x), 0, toWZ(en.y));
      unitsGroup.add(en.mesh);
    });
  }

  function start(campaignId) {
    const D = window.AradEmpire.Data;
    const S = window.AradEmpire.State;
    const st = S.get();
    const camp = D.CAMPAIGNS.find(c => c.id === campaignId);
    if (!camp || !st) return;

    const cap = S.getCapitalDef();
    const allyCmd = st.activeCompanionId ? D.COMMANDER_DEFS.find(c => c.id === st.activeCompanionId) : null;

    const structures = camp.structures.map((s, idx) => ({
      id: "str_" + idx,
      ...s,
      maxHp: s.hp,
      cd: 0.4 + Math.random() * 0.5,
      hitFlash: 0,
      mesh: null
    }));

    const enemies = camp.garrison.map((g, idx) => ({
      id: "en_" + idx,
      x: g.x,
      y: g.y,
      hp: g.hp,
      maxHp: g.hp,
      dmg: g.dmg,
      soldiers: g.soldiers,
      speed: 44,
      range: 26,
      cd: 0,
      hitFlash: 0,
      mesh: null
    }));

    battleState = {
      campaign: camp,
      speedMult: 1,
      timeLeft: 150,
      finished: false,
      selectedCard: "infantry",
      remainingCards: { ...st.troops },
      aradAvailable: true,
      aradDeployed: false,
      aradSkillCd: 0,
      rageTimer: 0,
      allyCmd,
      capMods: cap.mods,
      buffMult: S.getTroopBuffMultiplier(),
      allyUnits: [],
      enemyUnits: enemies,
      structures,
      projectiles: [],
      effects: [],
      usedTactics: {
        highGroundArchers: false,
        flankCavalry: false,
        catapultUsed: false,
        aradUsed: false
      }
    };

    fps.active = false;
    fps.yaw = 0;
    fps.pitch = -0.04;
    fps.blocking = false;
    fps.slashTimer = 0;
    fps.slashCd = 0;
    if (viewModelGroup) viewModelGroup.visible = false;

    document.getElementById("battle-tactic-tip").textContent = camp.tacticTip;
    document.getElementById("battle-hero-skill-wrap").classList.add("hidden");
    document.getElementById("fps-combat-hud").classList.add("hidden");
    document.getElementById("btn-toggle-fps").classList.remove("active");
    document.getElementById("btn-toggle-fps").textContent = "👁️ اول‌شخص سه‌بعدی";
    document.getElementById("btn-battle-speed").textContent = "1x";

    window.AradEmpire.UI.showScreen("screen-battle");
    resize();
    rebuildArenaScene();
    renderDeployBar();
    updateBattleHUD();

    if (!animId) {
      lastTs = 0;
      animId = requestAnimationFrame(loop);
    }
    window.AradEmpire.Audio.horn();
  }

  function deployAradAt(lx, ly) {
    if (!battleState || !battleState.aradAvailable) return null;
    const D = window.AradEmpire.Data;
    const st = window.AradEmpire.State.get();
    const buffs = getCommanderBuffs();

    battleState.aradAvailable = false;
    battleState.aradDeployed = true;
    battleState.usedTactics.aradUsed = true;

    const armor = D.ARMOR_TIERS[st.aradArmorLevel - 1];
    const weapon = D.WEAPON_TIERS[st.aradWeaponLevel - 1];
    const heroHp = 100; // Always 100 HP as requested; armor provides damage resistance!
    const armorRes = [1.0, 0.80, 0.65, 0.50][st.aradArmorLevel - 1] || 1.0;
    const heroDmg = (85 + weapon.bonusDmg) * battleState.buffMult;

    const aradUnit = {
      id: "hero_arad",
      type: "hero",
      name: "آراد",
      x: lx,
      y: ly,
      hp: heroHp,
      maxHp: heroHp,
      armorRes,
      dmg: heroDmg,
      speed: 74,
      range: 34,
      attackCd: 0.75,
      cd: 0,
      wallMult: 1.7,
      soldiers: 1,
      mesh: makeUnitMesh("hero", false)
    };
    aradUnit.mesh.position.set(toWX(lx), 0, toWZ(ly));
    unitsGroup.add(aradUnit.mesh);
    battleState.allyUnits.push(aradUnit);

    if (battleState.allyCmd) {
      const allyU = {
        id: "hero_ally",
        type: "hero",
        name: battleState.allyCmd.name.split("•")[0].trim(),
        x: Math.min(LOGICAL_W - 20, lx + 20),
        y: ly,
        hp: 820 * buffs.allHp * battleState.buffMult,
        maxHp: 820 * buffs.allHp * battleState.buffMult,
        dmg: 62 * battleState.buffMult,
        speed: 70,
        range: 34,
        attackCd: 0.85,
        cd: 0,
        wallMult: 1.4,
        soldiers: 1,
        mesh: makeUnitMesh("hero", false)
      };
      allyU.mesh.position.set(toWX(allyU.x), 0, toWZ(allyU.y));
      unitsGroup.add(allyU.mesh);
      battleState.allyUnits.push(allyU);
    }

    spawnRingFX(toWX(lx), toWZ(ly), 3.6, 0xfacc15);
    if (!fps.active) {
      document.getElementById("battle-hero-skill-wrap").classList.remove("hidden");
    }
    window.AradEmpire.Audio.horn();
    renderDeployBar();
    updateBattleHUD();
    return aradUnit;
  }

  function toggleFirstPerson() {
    if (!battleState || battleState.finished) return;
    if (!fps.active) {
      let arad = battleState.allyUnits.find(u => u.id === "hero_arad");
      if (!arad && battleState.aradAvailable) {
        arad = deployAradAt(210, 325);
      }
      if (!arad || arad.hp <= 0) {
        alert("قهرمان آراد در این نبرد زخمی شده است؛ سایر نیروها در حال نبردند!");
        return;
      }
      fps.active = true;
      fps.yaw = 0;
      fps.pitch = -0.04;
      arad.mesh.visible = false;
      if (viewModelGroup) viewModelGroup.visible = true;
      document.getElementById("fps-combat-hud").classList.remove("hidden");
      document.getElementById("battle-hero-skill-wrap").classList.add("hidden");
      document.getElementById("btn-toggle-fps").classList.add("active");
      document.getElementById("btn-toggle-fps").textContent = "🗺️ نمای تاکتیکی کلش";
      window.AradEmpire.Audio.horn();
    } else {
      fps.active = false;
      const arad = battleState.allyUnits.find(u => u.id === "hero_arad");
      if (arad) arad.mesh.visible = true;
      if (viewModelGroup) viewModelGroup.visible = false;
      document.getElementById("fps-combat-hud").classList.add("hidden");
      if (battleState.aradDeployed) {
        document.getElementById("battle-hero-skill-wrap").classList.remove("hidden");
      }
      document.getElementById("btn-toggle-fps").classList.remove("active");
      document.getElementById("btn-toggle-fps").textContent = "👁️ اول‌شخص سه‌بعدی";
      window.AradEmpire.Audio.click();
    }
  }

  function doFpsSlash() {
    if (!battleState || battleState.finished || !fps.active || fps.slashCd > 0) return;
    const arad = battleState.allyUnits.find(u => u.id === "hero_arad");
    if (!arad || arad.hp <= 0) return;

    fps.slashCd = 0.36;
    fps.slashTimer = 0.28;
    window.AradEmpire.Audio.slashFps();

    const ax = toWX(arad.x);
    const az = toWZ(arad.y);
    const fx = -Math.sin(fps.yaw);
    const fz = -Math.cos(fps.yaw);

    const dmg = arad.dmg * 1.45;
    let hits = 0;

    battleState.enemyUnits.forEach(en => {
      if (en.hp <= 0) return;
      const ex = toWX(en.x) - ax;
      const ez = toWZ(en.y) - az;
      const dist = Math.hypot(ex, ez);
      if (dist <= 6.8) {
        const dot = dist < 1.6 ? 1 : (ex * fx + ez * fz) / dist;
        if (dot > 0.15) {
          en.hp -= dmg;
          en.hitFlash = 0.2;
          spawnRingFX(toWX(en.x), toWZ(en.y), 1.4, 0xfef08a);
          hits++;
        }
      }
    });

    battleState.structures.forEach(st => {
      if (st.hp <= 0) return;
      const sx = toWX(st.x) - ax;
      const sz = toWZ(st.y) - az;
      const dist = Math.hypot(sx, sz);
      if (dist <= 7.4) {
        const dot = dist < 2.2 ? 1 : (sx * fx + sz * fz) / dist;
        if (dot > 0.1) {
          st.hp -= dmg * (st.type === "wall" ? 1.85 : 1.15);
          st.hitFlash = 0.2;
          spawnRingFX(toWX(st.x), toWZ(st.y), 1.6, 0xfbbf24);
          hits++;
        }
      }
    });

    if (hits > 0) window.AradEmpire.Audio.sword();
  }

  function doFpsBlast() {
    if (!battleState || battleState.finished || !fps.active) return;
    const S = window.AradEmpire.State;
    const st = S.get();
    const arad = battleState.allyUnits.find(u => u.id === "hero_arad");
    if (!arad || arad.hp <= 0) return;
    if (st.energy < 15) {
      alert("انرژی کافی نیست! در کافه یا معبد انرژی خود را پر کن.");
      return;
    }

    st.energy -= 15;
    S.save();
    window.AradEmpire.Audio.energy();
    window.AradEmpire.Audio.boom();

    const fx = -Math.sin(fps.yaw);
    const fz = -Math.cos(fps.yaw);
    const tx = arad.x + fx * 150;
    const ty = arad.y + fz * 150;

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    mesh.position.set(toWX(arad.x), 1.5, toWZ(arad.y));
    projGroup.add(mesh);

    battleState.projectiles.push({
      fromAlly: true,
      kind: "energy",
      x: arad.x,
      y: arad.y,
      tx,
      ty,
      target: null,
      dmg: arad.dmg * 2.4,
      splash: 48,
      speed: 260,
      mesh
    });
  }

  function getCommanderBuffs() {
    const D = window.AradEmpire.Data;
    const st = window.AradEmpire.State.get();
    const buffs = { allHp: 1, infantryHp: 1, cavDmg: 1, archerDmg: 1, catapultDmg: 1 };
    Object.keys(st.commandersUnlocked).forEach(cid => {
      if (st.commandersUnlocked[cid]) {
        const def = D.COMMANDER_DEFS.find(c => c.id === cid);
        if (def && def.battleBuff) {
          if (def.battleBuff.allHp) buffs.allHp *= def.battleBuff.allHp;
          if (def.battleBuff.infantryHp) buffs.infantryHp *= def.battleBuff.infantryHp;
          if (def.battleBuff.cavDmg) buffs.cavDmg *= def.battleBuff.cavDmg;
          if (def.battleBuff.archerDmg) buffs.archerDmg *= def.battleBuff.archerDmg;
          if (def.battleBuff.catapultDmg) buffs.catapultDmg *= def.battleBuff.catapultDmg;
        }
      }
    });
    return buffs;
  }

  function handleCanvasTap(clientX, clientY) {
    if (!battleState || battleState.finished || fps.active) return;
    const rect = mount.getBoundingClientRect();
    pointerVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerVec, camera);

    const hits = raycaster.intersectObjects(deployTargets, false);
    if (!hits.length) return;

    const pt = hits[0].point;
    const lx = toLX(pt.x);
    const ly = toLY(pt.z);
    if (!isDeployable(lx, ly)) {
      spawnRingFX(pt.x, pt.z, 2.0, 0xef4444);
      return;
    }

    const card = battleState.selectedCard;
    if (card === "arad") {
      deployAradAt(lx, ly);
      return;
    }
    if ((battleState.remainingCards[card] || 0) <= 0) return;

    const D = window.AradEmpire.Data;
    const S = window.AradEmpire.State;
    const st = S.get();
    const def = D.TROOP_DEFS[card];
    const buffs = getCommanderBuffs();
    const zones = getZoneFlags(lx, ly);

    battleState.remainingCards[card]--;
    st.troops[card] = Math.max(0, st.troops[card] - 1);
    S.save();

    let hp = def.hp * buffs.allHp * battleState.buffMult;
    let dmg = def.dmg * battleState.buffMult;
    let speed = def.speed * (battleState.capMods.troopSpeed || 1);
    let range = def.range;

    if (card === "infantry") {
      hp *= buffs.infantryHp * (battleState.capMods.infantryHp || 1);
    } else if (card === "archer") {
      dmg *= buffs.archerDmg;
      if (zones.highGround) {
        range *= 1.4;
        dmg *= 1.35;
        battleState.usedTactics.highGroundArchers = true;
      }
    } else if (card === "cavalry") {
      dmg *= buffs.cavDmg * (battleState.capMods.cavDmg || 1);
      if (zones.flank) {
        dmg *= 1.45;
        speed *= 1.25;
        battleState.usedTactics.flankCavalry = true;
      }
    } else if (card === "catapult") {
      dmg *= buffs.catapultDmg;
      battleState.usedTactics.catapultUsed = true;
    }

    const mesh = makeUnitMesh(card, false);
    const ux = lx + (Math.random() * 10 - 5);
    const uy = ly + (Math.random() * 10 - 5);
    mesh.position.set(toWX(ux), zones.highGround ? 1.35 : 0, toWZ(uy));
    unitsGroup.add(mesh);

    battleState.allyUnits.push({
      id: "u_" + Date.now() + "_" + Math.random(),
      type: card,
      name: def.name,
      x: ux,
      y: uy,
      onHighGround: zones.highGround,
      hp,
      maxHp: hp,
      dmg,
      speed,
      range,
      attackCd: def.attackCd,
      cd: 0.1,
      wallMult: def.wallMult,
      splash: def.splash || 0,
      soldiers: def.soldiersPerUnit,
      mesh
    });

    spawnRingFX(toWX(ux), toWZ(uy), 2.2, zones.highGround ? 0x38bdf8 : zones.flank ? 0xfbbf24 : 0x34d399);
    window.AradEmpire.Audio.click();
    renderDeployBar();
    updateBattleHUD();
  }

  function spawnRingFX(wx, wz, radius, colorHex) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.4, radius * 0.7, 20),
      new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(wx, 0.25, wz);
    fxGroup.add(ring);
    battleState.effects.push({ mesh: ring, life: 0.45, maxLife: 0.45 });
  }

  function triggerHeroSkill() {
    if (!battleState || battleState.finished || battleState.aradSkillCd > 0) return;
    const arad = battleState.allyUnits.find(u => u.id === "hero_arad");
    if (!arad) return;

    battleState.aradSkillCd = 10;
    battleState.rageTimer = 5;
    window.AradEmpire.Audio.boom();
    window.AradEmpire.Audio.horn();

    spawnRingFX(toWX(arad.x), toWZ(arad.y), 11, 0xfbbf24);
    const waveDmg = 180 + arad.dmg * 1.6;
    battleState.enemyUnits.forEach(en => {
      if (Math.hypot(en.x - arad.x, en.y - arad.y) <= 105) en.hp -= waveDmg;
    });
    battleState.structures.forEach(st => {
      if (st.hp > 0 && Math.hypot(st.x - arad.x, st.y - arad.y) <= 105) {
        st.hp -= waveDmg * (st.type === "wall" ? 1.5 : 1);
      }
    });
  }

  function closest(src, list) {
    let best = list[0];
    let bestD = Infinity;
    for (const item of list) {
      const d = Math.hypot(item.x - src.x, item.y - src.y);
      if (d < bestD) { bestD = d; best = item; }
    }
    return best;
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
  }

  function pickTarget(unit) {
    const aliveStruct = battleState.structures.filter(s => s.hp > 0);
    const aliveEnemies = battleState.enemyUnits.filter(e => e.hp > 0);

    if (unit.type === "catapult") {
      const wallsAndDefs = aliveStruct.filter(s => s.type === "wall" || s.type === "tower" || s.type === "mortar");
      const pool = wallsAndDefs.length ? wallsAndDefs : aliveStruct;
      if (pool.length) return closest(unit, pool);
      if (aliveEnemies.length) return closest(unit, aliveEnemies);
      return null;
    }

    if (unit.range < 60 && aliveEnemies.length) {
      const nearEn = closest(unit, aliveEnemies);
      if (Math.hypot(nearEn.x - unit.x, nearEn.y - unit.y) < 90) return nearEn;
    }

    const nonWalls = aliveStruct.filter(s => s.type !== "wall");
    if (unit.range < 60 && nonWalls.length) {
      const target = closest(unit, nonWalls);
      const walls = aliveStruct.filter(s => s.type === "wall");
      for (const w of walls) {
        if (distToSegment(w.x, w.y, unit.x, unit.y, target.x, target.y) < 22) return w;
      }
      return target;
    }

    const pool = [...aliveEnemies, ...nonWalls];
    if (pool.length) return closest(unit, pool);
    if (aliveStruct.length) return closest(unit, aliveStruct);
    return null;
  }

  function stepBattle(dt) {
    if (!battleState || battleState.finished) return;
    const sDt = dt * battleState.speedMult;

    battleState.timeLeft = Math.max(0, battleState.timeLeft - sDt);
    if (battleState.aradSkillCd > 0) battleState.aradSkillCd = Math.max(0, battleState.aradSkillCd - sDt);
    if (battleState.rageTimer > 0) battleState.rageTimer = Math.max(0, battleState.rageTimer - sDt);
    if (fps.slashCd > 0) fps.slashCd = Math.max(0, fps.slashCd - dt);
    if (fps.slashTimer > 0) fps.slashTimer = Math.max(0, fps.slashTimer - dt);

    const rageMult = battleState.rageTimer > 0 ? 1.45 : 1.0;

    // First-person movement for Arad with SOLID collision against intact walls & buildings!
    if (fps.active) {
      const arad = battleState.allyUnits.find(u => u.id === "hero_arad");
      if (!arad || arad.hp <= 0) {
        toggleFirstPerson();
      } else {
        let mf = -fps.joyY;
        let mr = fps.joyX;
        if (keys["KeyW"] || keys["ArrowUp"]) mf += 1;
        if (keys["KeyS"] || keys["ArrowDown"]) mf -= 1;
        if (keys["KeyD"]) mr += 1;
        if (keys["KeyA"]) mr -= 1;
        if (keys["ArrowLeft"]) fps.yaw += 2.1 * dt;
        if (keys["ArrowRight"]) fps.yaw -= 2.1 * dt;

        const len = Math.hypot(mf, mr);
        if (len > 0.05) {
          const nf = mf / Math.max(1, len);
          const nr = mr / Math.max(1, len);
          const sinY = Math.sin(fps.yaw);
          const cosY = Math.cos(fps.yaw);
          const dx = (-sinY * nf + cosY * nr) * 11.5 * dt;
          const dz = (-cosY * nf - sinY * nr) * 11.5 * dt;

          const collidesFps = (cx, cz) => {
            const rad = 0.8;
            for (const s of battleState.structures) {
              if (s.hp <= 0) continue;
              const sx = toWX(s.x);
              const sz = toWZ(s.y);
              const hw = s.type === "wall" ? 2.2 : (s.size * WORLD_SCALE * 0.55);
              const hd = s.type === "wall" ? 0.9 : (s.size * WORLD_SCALE * 0.55);
              if (cx + rad > sx - hw && cx - rad < sx + hw && cz + rad > sz - hd && cz - rad < sz + hd) {
                return true;
              }
            }
            return false;
          };

          const curWX = toWX(arad.x);
          const curWZ = toWZ(arad.y);
          const tryWX = Math.max(toWX(18), Math.min(toWX(LOGICAL_W - 18), curWX + dx));
          if (!collidesFps(tryWX, curWZ)) arad.x = toLX(tryWX);

          const curWX2 = toWX(arad.x);
          const tryWZ = Math.max(toWZ(18), Math.min(toWZ(LOGICAL_H - 18), curWZ + dz));
          if (!collidesFps(curWX2, tryWZ)) arad.y = toLY(tryWZ);

          fps.bobTime += dt * 10;
        }
      }
    }

    // Ally Units AI
    for (let i = battleState.allyUnits.length - 1; i >= 0; i--) {
      const u = battleState.allyUnits[i];
      if (u.hp <= 0) {
        unitsGroup.remove(u.mesh);
        battleState.allyUnits.splice(i, 1);
        if (u.id === "hero_arad") {
          finishBattle(false, true);
          return;
        }
        continue;
      }

      // Skip auto-AI steering for Arad while player directly controls him in 1st-person!
      if (fps.active && u.id === "hero_arad") {
        u.mesh.position.set(toWX(u.x), 0, toWZ(u.y));
        continue;
      }

      if (u.cd > 0) u.cd -= sDt;
      const tgt = pickTarget(u);
      if (tgt) {
        const dist = Math.hypot(tgt.x - u.x, tgt.y - u.y);
        const reach = u.range + (tgt.size ? tgt.size * 0.45 : 8);
        if (dist > reach) {
          u.x += ((tgt.x - u.x) / dist) * u.speed * rageMult * sDt;
          u.y += ((tgt.y - u.y) / dist) * u.speed * rageMult * sDt;
          u.mesh.rotation.y = Math.atan2(tgt.x - u.x, tgt.y - u.y);
        } else if (u.cd <= 0) {
          u.cd = u.attackCd;
          const dmg = u.dmg * rageMult * (tgt.type === "wall" ? u.wallMult : 1);
          if (u.type === "archer" || u.type === "catapult") {
            const pMesh = new THREE.Mesh(
              new THREE.SphereGeometry(u.type === "catapult" ? 0.34 : 0.16, 6, 6),
              new THREE.MeshBasicMaterial({ color: u.type === "catapult" ? 0xfb923c : 0x6ee7b7 })
            );
            pMesh.position.set(toWX(u.x), 1.4, toWZ(u.y));
            projGroup.add(pMesh);
            battleState.projectiles.push({
              fromAlly: true,
              kind: u.type === "catapult" ? "boulder" : "arrow",
              x: u.x, y: u.y, tx: tgt.x, ty: tgt.y, target: tgt,
              dmg, splash: u.splash || 0, speed: u.type === "catapult" ? 210 : 320,
              mesh: pMesh
            });
          } else {
            tgt.hp -= dmg;
            spawnRingFX(toWX(tgt.x), toWZ(tgt.y), 1.2, 0xfef08a);
            window.AradEmpire.Audio.sword();
          }
        }
      }

      u.mesh.position.set(toWX(u.x), u.onHighGround && Math.abs(u.x - toLX(u.mesh.position.x)) < 30 ? 1.35 : 0, toWZ(u.y));
      u.mesh.userData.hpFill.scale.x = Math.max(0.01, u.hp / u.maxHp);
    }

    // Enemy Garrison AI
    for (let i = battleState.enemyUnits.length - 1; i >= 0; i--) {
      const en = battleState.enemyUnits[i];
      if (en.hp <= 0) {
        spawnRingFX(toWX(en.x), toWZ(en.y), 2.2, 0xfb7185);
        unitsGroup.remove(en.mesh);
        battleState.enemyUnits.splice(i, 1);
        continue;
      }
      if (en.cd > 0) en.cd -= sDt;
      if (battleState.allyUnits.length) {
        const tgt = closest(en, battleState.allyUnits);
        const dist = Math.hypot(tgt.x - en.x, tgt.y - en.y);
        if (dist > en.range) {
          if (dist < 180) {
            en.x += ((tgt.x - en.x) / dist) * en.speed * sDt;
            en.y += ((tgt.y - en.y) / dist) * en.speed * sDt;
            en.mesh.rotation.y = Math.atan2(tgt.x - en.x, tgt.y - en.y);
          }
        } else if (en.cd <= 0) {
          en.cd = 0.95;
          const blockMult = (fps.active && fps.blocking && tgt.id === "hero_arad") ? 0.3 : 1.0;
          const resMult = (tgt.id === "hero_arad" && tgt.armorRes) ? tgt.armorRes : 1.0;
          tgt.hp -= en.dmg * 0.25 * blockMult * resMult;
        }
      }
      en.mesh.position.set(toWX(en.x), 0, toWZ(en.y));
      en.mesh.userData.hpFill.scale.x = Math.max(0.01, en.hp / en.maxHp);
    }

    // Enemy Towers & Structure Visuals
    battleState.structures.forEach(st => {
      if (st.hp <= 0) {
        if (st.mesh && st.mesh.visible) {
          st.mesh.visible = false;
          spawnRingFX(toWX(st.x), toWZ(st.y), 3.4, 0xf97316);
        }
        return;
      }
      if (st.hp < st.maxHp && st.mesh) {
        st.mesh.userData.hpBg.visible = true;
        st.mesh.userData.hpFill.scale.x = Math.max(0.01, st.hp / st.maxHp);
      }
      if (st.type === "tower" || st.type === "mortar") {
        if (st.cd > 0) st.cd -= sDt;
        if (st.cd <= 0 && battleState.allyUnits.length) {
          const tgt = closest(st, battleState.allyUnits);
          if (Math.hypot(tgt.x - st.x, tgt.y - st.y) <= st.range) {
            st.cd = st.fireCd;
            const pMesh = new THREE.Mesh(
              new THREE.SphereGeometry(st.type === "mortar" ? 0.36 : 0.18, 6, 6),
              new THREE.MeshBasicMaterial({ color: st.type === "mortar" ? 0xf97316 : 0xfca5a5 })
            );
            pMesh.position.set(toWX(st.x), 4.0, toWZ(st.y));
            projGroup.add(pMesh);
            battleState.projectiles.push({
              fromAlly: false,
              kind: st.type === "mortar" ? "fireball" : "arrow",
              x: st.x, y: st.y, tx: tgt.x, ty: tgt.y, target: tgt,
              dmg: st.dmg, splash: st.splash || 0, speed: st.type === "mortar" ? 180 : 300,
              mesh: pMesh
            });
          }
        }
      }
    });

    // Projectiles
    for (let i = battleState.projectiles.length - 1; i >= 0; i--) {
      const p = battleState.projectiles[i];
      const tx = p.target && p.target.hp > 0 ? p.target.x : p.tx;
      const ty = p.target && p.target.hp > 0 ? p.target.y : p.ty;
      const d = Math.hypot(tx - p.x, ty - p.y);
      if (d <= p.speed * sDt + 6) {
        if (p.splash > 0) {
          const list = p.fromAlly ? [...battleState.enemyUnits, ...battleState.structures.filter(s => s.hp > 0)] : battleState.allyUnits;
          list.forEach(t => {
            if (Math.hypot(t.x - tx, t.y - ty) <= p.splash) {
              const blockMult = (fps.active && fps.blocking && t.id === "hero_arad") ? 0.3 : 1.0;
              const resMult = (t.id === "hero_arad" && t.armorRes) ? t.armorRes : 1.0;
              const scaleDmg = t.id === "hero_arad" ? 0.22 : 1.0;
              t.hp -= p.dmg * scaleDmg * blockMult * resMult;
            }
          });
          spawnRingFX(toWX(tx), toWZ(ty), p.splash * WORLD_SCALE, p.fromAlly ? 0x38bdf8 : 0xef4444);
          window.AradEmpire.Audio.boom();
        } else if (p.target && p.target.hp > 0) {
          const blockMult = (fps.active && fps.blocking && p.target.id === "hero_arad") ? 0.3 : 1.0;
          const resMult = (p.target.id === "hero_arad" && p.target.armorRes) ? p.target.armorRes : 1.0;
          const scaleDmg = p.target.id === "hero_arad" ? 0.22 : 1.0;
          p.target.hp -= p.dmg * scaleDmg * blockMult * resMult;
        }
        projGroup.remove(p.mesh);
        battleState.projectiles.splice(i, 1);
      } else {
        p.x += ((tx - p.x) / d) * p.speed * sDt;
        p.y += ((ty - p.y) / d) * p.speed * sDt;
        p.mesh.position.set(toWX(p.x), 1.6, toWZ(p.y));
      }
    }

    // FX Fade
    for (let i = battleState.effects.length - 1; i >= 0; i--) {
      const ef = battleState.effects[i];
      ef.life -= dt;
      ef.mesh.material.opacity = Math.max(0, ef.life / ef.maxLife);
      ef.mesh.scale.setScalar(1 + (1 - ef.life / ef.maxLife) * 0.5);
      if (ef.life <= 0) {
        fxGroup.remove(ef.mesh);
        battleState.effects.splice(i, 1);
      }
    }

    // Win/Loss check
    const { pct } = computeProgress();
    const cardsLeft = Object.values(battleState.remainingCards).reduce((a, b) => a + b, 0) + (battleState.aradAvailable ? 1 : 0);
    if ((pct >= 100 && battleState.enemyUnits.length === 0) || battleState.timeLeft <= 0 || (battleState.allyUnits.length === 0 && cardsLeft === 0)) {
      finishBattle(false);
    }

    updateBattleHUD();
  }

  function computeProgress() {
    const nonWalls = battleState.structures.filter(s => s.type !== "wall");
    const destroyed = nonWalls.filter(s => s.hp <= 0).length;
    const th = battleState.structures.find(s => s.type === "townhall");
    const thDestroyed = th ? th.hp <= 0 : false;
    const pct = Math.min(100, Math.round((destroyed / Math.max(1, nonWalls.length)) * 100));
    let stars = 0;
    if (pct >= 50) stars++;
    if (thDestroyed) stars++;
    if (pct >= 100) stars++;
    return { pct, stars, thDestroyed };
  }

  function finishBattle(retreated, aradDied) {
    if (!battleState || battleState.finished) return;
    battleState.finished = true;
    fps.active = false;
    if (viewModelGroup) viewModelGroup.visible = false;

    const { pct, stars, thDestroyed } = computeProgress();
    const isWin = !retreated && !aradDied && stars >= 1;
    const camp = battleState.campaign;
    const S = window.AradEmpire.State;
    const st = S.get();

    const ratio = isWin ? Math.max(0.45, pct / 100) : pct / 200;
    const goldGain = Math.round(camp.lootGold * ratio);
    const elixirGain = Math.round(camp.lootElixir * ratio);

    st.gold += goldGain;
    st.elixir += elixirGain;
    st.xp += isWin ? 120 * stars : 25;
    if (isWin && stars > (st.campaignStars[camp.id] || 0)) {
      st.campaignStars[camp.id] = stars;
    }

    let review = "";
    if (aradDied) {
      review = "💀 فرمانده آراد در میدان نبرد کشته شد (جان به ۰ رسید) و تمام نبرد با شکست پایان یافت! دفعه بعد از سپر دفاعی، زره ارتقایافته و نوشیدنی‌های کافه استفاده کن.";
      window.AradEmpire.Audio.defeat();
    } else if (!isWin) {
      if (S.getTotalSoldiers() === 0 && st.elixir < 450) {
        st.elixir += 500;
        S.addDispatch(
          "تدارکات اضطراری پایتخت",
          "فرمانده! خزانه ۵۰۰ اکسیر کمکی ارسال کرد تا نیروهای جدید بسازی و دوباره یورش ببری.",
          false
        );
      }
      review = "⚠️ اگر فرماندهی اشتباه کنی، کل ارتشت نابود می‌شود! دیوارها را با منجنیق بشکن، سواره‌نظام را از جناحین بفرست و با حالت اول‌شخص سه‌بعدی در کافه افراد را تقویت کرده وارد میدان شو.";
      window.AradEmpire.Audio.defeat();
    } else {
      const tips = [];
      if (battleState.usedTactics.catapultUsed) tips.push("تخریب دیوار با منجنیق عالی بود");
      if (battleState.usedTactics.highGroundArchers) tips.push("کمانداران روی ارتفاعات برتری کامل دادند");
      if (battleState.usedTactics.flankCavalry) tips.push("سواره‌نظام از جناحین خطوط دشمن را شکافت");
      if (battleState.usedTactics.aradUsed) tips.push("رهبری و نبرد مستقیم آراد روحیه سپاه را دوچندان کرد");
      review = tips.length ? "✅ گزارش تاکتیکی: " + tips.join(" • ") + "." : "✅ پیروزی مقتدرانه! فتح هر فصل وسعت قلمرو تو را نیز گسترش می‌دهد.";
      window.AradEmpire.Audio.victory();
    }

    S.save();
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }

    window.AradEmpire.UI.showBattleResult({
      camp,
      isWin,
      aradDied: Boolean(aradDied),
      stars: isWin ? stars : 0,
      pct,
      thDestroyed,
      goldGain,
      elixirGain,
      review
    });
  }

  function renderDeployBar() {
    const bar = document.getElementById("battle-deploy-bar");
    if (!bar || !battleState) return;
    const D = window.AradEmpire.Data;
    const cards = ["infantry", "archer", "cavalry", "catapult"];

    let html = cards.map(id => {
      const def = D.TROOP_DEFS[id];
      const rem = battleState.remainingCards[id] || 0;
      const sel = battleState.selectedCard === id ? "selected" : "";
      const empty = rem <= 0 ? "empty" : "";
      return `
        <button class="troop-deploy-card ${sel} ${empty}" data-card="${id}">
          <span class="t-ico">${def.icon}</span>
          <span class="t-name">${def.name}</span>
          <span class="t-count">×${rem} (${(rem * def.soldiersPerUnit).toLocaleString("fa-IR")})</span>
        </button>
      `;
    }).join("");

    const aradSel = battleState.selectedCard === "arad" ? "selected" : "";
    const aradEmpty = !battleState.aradAvailable ? "empty" : "";
    html += `
      <button class="troop-deploy-card ${aradSel} ${aradEmpty}" data-card="arad">
        <img class="t-avatar" src="assets/characters/arad.jpg" alt="آراد" />
        <span class="t-name">آراد قهرمان</span>
        <span class="t-count">${battleState.aradAvailable ? "آماده نبرد" : "در میدان"}</span>
      </button>
    `;

    bar.innerHTML = html;
    bar.querySelectorAll(".troop-deploy-card").forEach(btn => {
      btn.addEventListener("click", () => {
        battleState.selectedCard = btn.dataset.card;
        renderDeployBar();
      });
    });
  }

  function updateBattleHUD() {
    if (!battleState) return;
    const D = window.AradEmpire.Data;
    const st = window.AradEmpire.State.get();

    let allyCount = 0;
    battleState.allyUnits.forEach(u => { allyCount += u.soldiers || 1; });
    Object.keys(battleState.remainingCards).forEach(k => {
      allyCount += (battleState.remainingCards[k] || 0) * D.TROOP_DEFS[k].soldiersPerUnit;
    });

    let enemyCount = 0;
    battleState.enemyUnits.forEach(e => {
      enemyCount += Math.round(e.soldiers * Math.max(0, e.hp / e.maxHp));
    });

    document.getElementById("battle-ally-troops").textContent = allyCount.toLocaleString("fa-IR");
    document.getElementById("battle-enemy-troops").textContent = enemyCount.toLocaleString("fa-IR");
    document.getElementById("battle-fps-energy").textContent = `⚡ ${Math.round(st.energy).toLocaleString("fa-IR")}`;

    const mins = Math.floor(battleState.timeLeft / 60);
    const secs = Math.floor(battleState.timeLeft % 60);
    document.getElementById("battle-timer").textContent =
      `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

    const { pct, stars } = computeProgress();
    document.getElementById("battle-destruction").textContent = `${pct.toLocaleString("fa-IR")}٪`;
    document.querySelectorAll("#battle-stars .bstar").forEach((el, idx) => {
      el.textContent = idx < stars ? "★" : "☆";
      el.classList.toggle("lit", idx < stars);
    });

    const arad = battleState.allyUnits.find(u => u.id === "hero_arad");
    const aradHp = arad ? Math.max(0, Math.ceil(arad.hp)) : (battleState.aradAvailable ? 100 : 0);
    const hpPill = document.getElementById("battle-arad-hp");
    if (hpPill) hpPill.textContent = `❤️ ${aradHp.toLocaleString("fa-IR")}/۱۰۰`;

    if (fps.active && arad) {
      document.getElementById("fps-hp-fill").style.width = `${Math.max(0, aradHp)}%`;
      document.getElementById("fps-hp-text").textContent = `${aradHp.toLocaleString("fa-IR")}/۱۰۰`;
    }

    const skillBtn = document.getElementById("btn-hero-skill");
    if (skillBtn && battleState.aradDeployed) {
      const aradAlive = battleState.allyUnits.some(u => u.id === "hero_arad");
      skillBtn.disabled = !aradAlive || battleState.aradSkillCd > 0;
      skillBtn.querySelector("span").textContent =
        !aradAlive ? "قهرمان زخمی شد" :
        battleState.aradSkillCd > 0 ? `⚡ شارژ (${Math.ceil(battleState.aradSkillCd)})` : "⚡ موج فرمانروا";
    }
  }

  function updateCamera() {
    if (!camera || !battleState) return;
    if (fps.active) {
      const arad = battleState.allyUnits.find(u => u.id === "hero_arad");
      if (arad) {
        const bob = Math.sin(fps.bobTime) * 0.06;
        camera.position.set(toWX(arad.x), 2.1 + bob, toWZ(arad.y));
        const lx = toWX(arad.x) - Math.sin(fps.yaw) * 12;
        const ly = 2.1 + Math.sin(fps.pitch) * 12;
        const lz = toWZ(arad.y) - Math.cos(fps.yaw) * 12;
        camera.lookAt(lx, ly, lz);

        // Animate 1st-person Sword Swing & Shield Block
        if (swordModel) {
          if (fps.slashTimer > 0) {
            const p = 1 - fps.slashTimer / 0.28;
            swordModel.rotation.set(-0.85, 0.9 - p * 1.8, 0.65 - p * 1.4);
            swordModel.position.set(0.3 - p * 0.35, -0.32, -0.78);
          } else {
            swordModel.position.set(0.52, -0.45 + bob * 0.5, -0.82);
            swordModel.rotation.set(-0.35, 0.2, 0.25);
          }
        }
        if (shieldModel) {
          if (fps.blocking) {
            shieldModel.position.set(-0.26, -0.22, -0.64);
            shieldModel.rotation.set(0.05, 0.12, 0);
          } else {
            shieldModel.position.set(-0.62, -0.46 + bob * 0.5, -0.78);
            shieldModel.rotation.set(0.1, 0.38, -0.08);
          }
        }
        return;
      }
    }

    // Aerial 3D Clash Camera
    const cx = aerialCam.targetX + Math.sin(aerialCam.yaw) * Math.cos(aerialCam.pitch) * aerialCam.dist;
    const cy = Math.sin(aerialCam.pitch) * aerialCam.dist;
    const cz = aerialCam.targetZ + Math.cos(aerialCam.yaw) * Math.cos(aerialCam.pitch) * aerialCam.dist;
    camera.position.set(cx, cy, cz);
    camera.lookAt(aerialCam.targetX, 0, aerialCam.targetZ);
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    stepBattle(dt);
    updateCamera();
    renderer.render(scene, camera);

    if (battleState && !battleState.finished) {
      animId = requestAnimationFrame(loop);
    } else {
      animId = null;
    }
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

  function setupFpsJoystick() {
    const joy = document.getElementById("fps-joystick");
    const knob = document.getElementById("fps-joystick-knob");
    if (!joy || !knob) return;
    let activeId = null;

    function upd(cx, cy) {
      const rect = joy.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      let dx = cx - centerX;
      let dy = cy - centerY;
      const maxR = 34;
      const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      fps.joyX = dx / maxR;
      fps.joyY = dy / maxR;
    }

    joy.addEventListener("pointerdown", e => {
      const st = window.AradEmpire.State.get();
      if (!st || st.graphicsMode !== "3d") return;
      e.stopPropagation();
      activeId = e.pointerId;
      joy.setPointerCapture(e.pointerId);
      upd(e.clientX, e.clientY);
    });
    joy.addEventListener("pointermove", e => {
      if (activeId !== e.pointerId) return;
      upd(e.clientX, e.clientY);
    });
    const end = e => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      knob.style.transform = "translate(0, 0)";
      fps.joyX = 0;
      fps.joyY = 0;
    };
    joy.addEventListener("pointerup", end);
    joy.addEventListener("pointercancel", end);
  }

  function init() {
    mount = document.getElementById("battle-3d-mount");
    if (!mount || typeof THREE === "undefined") return;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(56, 1, 0.15, 220);
    scene.add(camera);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.domElement.style.display = "none";
    mount.appendChild(renderer.domElement);

    raycaster = new THREE.Raycaster();
    pointerVec = new THREE.Vector2();

    scene.add(new THREE.HemisphereLight(0xf1f5f9, 0x332211, 0.92));
    const sun = new THREE.DirectionalLight(0xfff1c9, 1.05);
    sun.position.set(16, 36, 20);
    sun.castShadow = true;
    scene.add(sun);

    arenaGroup = new THREE.Group();
    unitsGroup = new THREE.Group();
    projGroup = new THREE.Group();
    fxGroup = new THREE.Group();
    scene.add(arenaGroup, unitsGroup, projGroup, fxGroup);

    buildViewModel();
    setupFpsJoystick();

    mount.addEventListener("pointerdown", e => {
      pointerDown = true;
      pointerMoved = false;
      downX = lastX = e.clientX;
      downY = lastY = e.clientY;
    });

    mount.addEventListener("pointermove", e => {
      if (!pointerDown) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7) pointerMoved = true;

      if (fps.active) {
        fps.yaw -= dx * 0.007;
        fps.pitch = Math.max(-0.42, Math.min(0.45, fps.pitch - dy * 0.004));
      } else if (pointerMoved) {
        aerialCam.yaw = Math.max(-0.7, Math.min(0.7, aerialCam.yaw - dx * 0.005));
        aerialCam.pitch = Math.max(0.45, Math.min(1.25, aerialCam.pitch + dy * 0.005));
      }
    });

    mount.addEventListener("pointerup", e => {
      if (pointerDown && !pointerMoved) {
        if (fps.active) doFpsSlash();
        else handleCanvasTap(e.clientX, e.clientY);
      }
      pointerDown = false;
    });

    mount.addEventListener("wheel", e => {
      if (fps.active) return;
      aerialCam.dist = Math.max(24, Math.min(72, aerialCam.dist + e.deltaY * 0.03));
    }, { passive: true });

    window.addEventListener("keydown", e => {
      const st = window.AradEmpire.State.get();
      if (!st || st.graphicsMode !== "3d") return;
      keys[e.code] = true;
      if (fps.active && e.code === "Space") doFpsSlash();
    });
    window.addEventListener("keyup", e => { keys[e.code] = false; });
    window.addEventListener("resize", resize);
  }

  function setVisible(vis) {
    if (renderer && renderer.domElement) {
      renderer.domElement.style.display = vis ? "block" : "none";
    }
    if (!vis && animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
  }

  window.AradEmpire.Battle3D = {
    init,
    start,
    setVisible,
    toggleFirstPerson,
    doFpsSlash,
    doFpsBlast,
    setBlocking(b) { fps.blocking = b; },
    triggerHeroSkill,
    toggleSpeed() {
      if (!battleState) return 1;
      battleState.speedMult = battleState.speedMult === 1 ? 2 : 1;
      return battleState.speedMult;
    },
    retreat() { finishBattle(true, false); }
  };
})();
