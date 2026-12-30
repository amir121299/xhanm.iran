(function () {
  window.AradEmpire = window.AradEmpire || {};

  // 1 logical world unit matches 3D TILE=3.2 so all state footprints & colliders match seamlessly!
  const TILE = 3.2;
  const PX_PER_UNIT = 18; // crisp scale factor at zoom=1

  let mount = null;
  let canvas = null;
  let ctx = null;
  let animId = null;
  let width = 800;
  let height = 600;

  let selectedUid = null;
  let placementMode = null; // { mode: 'build'|'move', type, uid?, rot }
  let hoverTile = null;

  const cam = {
    x: 0,
    z: 0,
    zoom: 1.08
  };

  let walkMode = false;
  const walker = {
    x: 0,
    z: 6.5,
    angle: -Math.PI / 2,
    joyX: 0,
    joyY: 0,
    walkAnim: 0,
    nearUid: null
  };
  let interior = null; // { building, colliders, station, speechTimer }
  const keys = {};

  let particles = [];
  let ambientMotes = [];
  let patrolSoldiers = [];
  let treePositions = [];

  let pointerDown = false;
  let pointerMoved = false;
  let downX = 0, downY = 0, lastX = 0, lastY = 0;
  let lastTs = 0;
  let time = 0;

  function initAmbient() {
    ambientMotes = [];
    for (let i = 0; i < 32; i++) {
      ambientMotes.push({
        x: (Math.random() - 0.5) * 70,
        z: (Math.random() - 0.5) * 70,
        vx: (Math.random() - 0.5) * 1.2,
        vz: 0.4 + Math.random() * 0.9,
        size: 1.5 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2
      });
    }
    patrolSoldiers = [];
    for (let i = 0; i < 10; i++) {
      patrolSoldiers.push({
        ang: (i / 10) * Math.PI * 2,
        rad: 4.8 + (i % 3) * 3.4,
        spd: 0.32 + (i % 2) * 0.16
      });
    }
  }

  function rebuildWorld() {
    const S = window.AradEmpire.State;
    const st = S.get();
    if (!st) return;
    const half = S.getTerritoryHalfSize();
    treePositions = [];
    for (let i = 0; i < 40; i++) {
      const ang = (i / 40) * Math.PI * 2;
      const dist = (half + 2.1 + (i % 3) * 1.35) * TILE;
      treePositions.push({
        x: Math.cos(ang) * dist,
        z: Math.sin(ang) * dist,
        r: 0.72,
        seed: i
      });
    }
  }

  function worldToScreen(wx, wz) {
    const scale = PX_PER_UNIT * cam.zoom;
    return {
      x: width * 0.5 + (wx - cam.x) * scale,
      y: height * 0.5 + (wz - cam.z) * scale,
      scale
    };
  }

  function screenToWorld(sx, sy) {
    const scale = PX_PER_UNIT * cam.zoom;
    return {
      x: (sx - width * 0.5) / scale + cam.x,
      z: (sy - height * 0.5) / scale + cam.z
    };
  }

  function resize() {
    if (!mount || !canvas) return;
    const rect = mount.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(300, rect.width);
    height = Math.max(300, rect.height);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnSparkles(wx, wz, color) {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 4.5;
      particles.push({
        x: wx, z: wz,
        vx: Math.cos(a) * sp,
        vz: Math.sin(a) * sp - 2.2,
        life: 0.75,
        maxLife: 0.75,
        color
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
      spawnSparkles(b.gx * TILE, b.gz * TILE, "#ffe17d");
      window.AradEmpire.Audio.coin();
    } else if (b.type === "elixirwell") {
      st.elixir += amt;
      spawnSparkles(b.gx * TILE, b.gz * TILE, "#e879f9");
      window.AradEmpire.Audio.coin();
    } else if (b.type === "cafe") {
      st.energy = Math.min(S.getMaxEnergy(), st.energy + amt);
      spawnSparkles(b.gx * TILE, b.gz * TILE, "#38bdf8");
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
      if ((b.pending || 0) >= 10 && collectBuildingByUid(b.uid)) count++;
    });
    return count;
  }

  // ==================== PLACEMENT & 90-DEGREE ROTATION ====================
  function startBuildPlacement(type) {
    const D = window.AradEmpire.Data;
    const st = window.AradEmpire.State.get();
    const def = D.BUILDING_DEFS[type];
    if (!def || !st) return;

    if (st.gold < def.baseGold || st.elixir < def.baseElixir) {
      alert(`منابع کافی نیست! هزینه ساخت ${def.name}: ${def.baseGold} طلا` + (def.baseElixir ? ` و ${def.baseElixir} اکسیر` : ""));
      return;
    }

    placementMode = { mode: "build", type, rot: 0 };
    selectedUid = null;
    window.AradEmpire.UI.renderBuildingQuickCard(null);
    document.getElementById("placement-banner-text").textContent =
      `روی یک خانه خالی کلیک کن تا ${def.name} ساخته شود (${def.baseGold}🪙) — کلید R یا چرخش برای دوران`;
    document.getElementById("placement-banner").classList.remove("hidden");
  }

  function startMovePlacement(uid) {
    const st = window.AradEmpire.State.get();
    const b = st && st.placedBuildings.find(x => x.uid === uid);
    if (!b) return;
    const def = window.AradEmpire.Data.BUILDING_DEFS[b.type];
    placementMode = { mode: "move", type: b.type, uid, rot: b.rot || 0 };
    window.AradEmpire.UI.renderBuildingQuickCard(null);
    document.getElementById("placement-banner-text").textContent = `محل جدید برای جابه‌جایی ${def.name} را لمس کن`;
    document.getElementById("placement-banner").classList.remove("hidden");
  }

  function rotatePlacementOrSelected() {
    if (placementMode) {
      placementMode.rot = ((placementMode.rot || 0) + 1) % 4;
      window.AradEmpire.Audio.click();
      return;
    }
    if (selectedUid) rotateBuilding(selectedUid);
  }

  function rotateBuilding(uid) {
    const S = window.AradEmpire.State;
    const st = S.get();
    const b = st && st.placedBuildings.find(x => x.uid === uid);
    if (!b) return;
    b.rot = ((b.rot || 0) + 1) % 4;
    S.save();
    window.AradEmpire.Audio.click();
    window.AradEmpire.UI.renderBuildingQuickCard(uid);
  }

  function cancelPlacement() {
    placementMode = null;
    hoverTile = null;
    document.getElementById("placement-banner").classList.add("hidden");
  }

  function updateHoverTile(clientX, clientY) {
    if (!placementMode || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const wp = screenToWorld(clientX - rect.left, clientY - rect.top);
    hoverTile = {
      gx: Math.round(wp.x / TILE),
      gz: Math.round(wp.z / TILE)
    };
  }

  function handleTap(clientX, clientY) {
    if (!canvas || walkMode) return;
    const rect = canvas.getBoundingClientRect();
    const wp = screenToWorld(clientX - rect.left, clientY - rect.top);
    const S = window.AradEmpire.State;
    const D = window.AradEmpire.Data;
    const st = S.get();
    if (!st) return;

    if (placementMode) {
      const gx = Math.round(wp.x / TILE);
      const gz = Math.round(wp.z / TILE);
      const valid = S.canPlaceAt(placementMode.type, gx, gz, placementMode.uid);
      if (valid) {
        if (placementMode.mode === "build") {
          const def = D.BUILDING_DEFS[placementMode.type];
          st.gold -= def.baseGold;
          st.elixir -= def.baseElixir;
          st.placedBuildings.push({
            uid: "b_" + Date.now() + "_" + Math.floor(Math.random() * 999),
            type: placementMode.type,
            gx,
            gz,
            level: 1,
            pending: 0,
            rot: placementMode.rot || 0
          });
          S.save();
          window.AradEmpire.Audio.build();
          spawnSparkles(gx * TILE, gz * TILE, "#34d399");
          window.AradEmpire.UI.refreshHUD();
          if (placementMode.type !== "wall" || st.gold < def.baseGold) {
            cancelPlacement();
          }
        } else {
          const b = st.placedBuildings.find(x => x.uid === placementMode.uid);
          if (b) {
            b.gx = gx;
            b.gz = gz;
            b.rot = placementMode.rot || 0;
            S.save();
            window.AradEmpire.Audio.build();
            cancelPlacement();
          }
        }
      } else {
        window.AradEmpire.Audio.click();
      }
      return;
    }

    // Check Expansion Beacons
    const half = S.getTerritoryHalfSize();
    const nextTier = D.TERRITORY_TIERS.find(t => t.tier === st.territoryTier + 1);
    if (nextTier) {
      const bDist = (half + 1.15) * TILE;
      const beacons = [[0, -bDist], [0, bDist], [-bDist, 0], [bDist, 0]];
      for (const [bx, bz] of beacons) {
        if (Math.hypot(wp.x - bx, wp.z - bz) < 2.2) {
          window.AradEmpire.Audio.click();
          window.AradEmpire.UI.openExpandModal();
          return;
        }
      }
    }

    // Check Buildings hit
    let hit = null;
    for (const b of st.placedBuildings) {
      const box = getExteriorBuildingBox(b);
      if (Math.abs(wp.x - box.cx) <= box.hw + 0.45 && Math.abs(wp.z - box.cz) <= box.hd + 0.55) {
        hit = b;
        break;
      }
    }

    if (hit) {
      selectedUid = hit.uid;
      collectBuildingByUid(hit.uid);
      window.AradEmpire.Audio.click();
      window.AradEmpire.UI.renderBuildingQuickCard(hit.uid);
    } else {
      selectedUid = null;
      window.AradEmpire.UI.renderBuildingQuickCard(null);
    }
  }

  // ==================== SOLID COLLISIONS & 2D INTERIORS ====================
  function getExteriorBuildingBox(b) {
    const def = window.AradEmpire.Data.BUILDING_DEFS[b.type];
    const cx = b.gx * TILE;
    const cz = b.gz * TILE;
    const rotated = ((b.rot || 0) % 2) === 1;
    return {
      cx,
      cz,
      hw: rotated ? def.halfD : def.halfW,
      hd: rotated ? def.halfW : def.halfD
    };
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
    for (const t of treePositions) {
      if (Math.hypot(nx - t.x, nz - t.z) < t.r + radius) return true;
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

  function enterInterior(building) {
    if (!building) return;
    const D = window.AradEmpire.Data;
    const def = D.BUILDING_DEFS[building.type];
    if (!def || !def.canVisit) return;

    const colliders = [];
    let station = { x: 0, z: -3.6, title: def.name, desc: def.helpEffect, btnText: "تعامل با مکان" };

    if (building.type === "cafe") {
      colliders.push({ cx: 0, cz: -5.2, hw: 3.1, hd: 0.65 });
      [[-3.6, -1.2], [3.6, -1.2], [-3.6, 2.4], [3.6, 2.4]].forEach(([tx, tz]) => {
        colliders.push({ cx: tx, cz: tz, hw: 1.0, hd: 1.0 });
      });
      station = {
        x: 0, z: -3.5,
        title: "☕ پیشخوان کافه آریانا",
        desc: "باریستای امپراتوری آماده سرو اسپرسو انرژی ⚡ و ضیافت تقویت افراد است!",
        btnText: "☕ سفارش نوشیدنی و تقویت سپاه"
      };
    } else if (building.type === "armycamp") {
      colliders.push({ cx: 0, cz: -3.5, hw: 1.85, hd: 1.15 });
      colliders.push({ cx: -4.5, cz: -2.0, hw: 0.65, hd: 0.65 });
      station = {
        x: 0, z: -1.8,
        title: "⛺ میز فرماندهی کمپ نظامی",
        desc: "فرماندهان رزم منتظر دستور رژه، تمرین تقویت نیروها و تربیت سپاه هستند!",
        btnText: "⛺ رژه تقویت و تربیت سپاه"
      };
    } else if (building.type === "townhall") {
      colliders.push({ cx: 0, cz: -5.8, hw: 1.2, hd: 0.9 });
      [[-4.2, -3], [4.2, -3], [-4.2, 2], [4.2, 2]].forEach(([px, pz]) => {
        colliders.push({ cx: px, cz: pz, hw: 0.55, hd: 0.55 });
      });
      station = {
        x: 0, z: -3.5,
        title: "🏰 تخت شاهنشاهی تالار فرمانروایی",
        desc: "از اینجا می‌توانی کل امپراتوری را ارتقا دهی یا مرزهای قلمرو را گسترش دهی.",
        btnText: "🏰 مدیریت ارتقا و گسترش قلمرو"
      };
    } else if (building.type === "energyshrine") {
      colliders.push({ cx: 0, cz: -2.5, hw: 1.6, hd: 1.6 });
      station = {
        x: 0, z: -0.2,
        title: "⚡ محراب انرژی آریانا",
        desc: "با لمس کریستال انرژی، قدرت جادویی آراد برای نبرد کاملاً شارژ می‌شود!",
        btnText: "⚡ دریافت +۳۵ انرژی فوری"
      };
    } else {
      colliders.push({ cx: 0, cz: -4.0, hw: 1.95, hd: 0.75 });
      station = {
        x: 0, z: -2.0,
        title: `${def.icon} فضای داخلی ${def.name}`,
        desc: def.helpEffect,
        btnText: building.type === "barracks" ? "⚔️ تربیت سپاه" : building.type === "market" ? "⚖️ تنظیم مالیات" : "✨ برداشت منابع / فروشگاه"
      };
    }

    interior = { building, colliders, station };
    walker.x = 0;
    walker.z = 5.0;
    walker.angle = -Math.PI / 2;
    walker.nearUid = null;
    cam.x = 0;
    cam.z = 0;

    document.getElementById("btn-exit-interior").classList.remove("hidden");
    document.getElementById("walk-loc-title").textContent = `🚪 داخل ${def.name} (به طرف پیشخوان یا در خروج حرکت کن)`;
    document.getElementById("walk-quick-locs").classList.add("hidden");
    window.AradEmpire.Audio.build();
  }

  function exitInterior() {
    if (!interior) return;
    const b = interior.building;
    interior = null;

    const def = window.AradEmpire.Data.BUILDING_DEFS[b.type];
    const box = getExteriorBuildingBox(b);
    walker.x = box.cx;
    walker.z = box.cz + box.hd + 1.4;
    walker.angle = Math.PI / 2;
    walker.nearUid = null;

    document.getElementById("btn-exit-interior").classList.add("hidden");
    document.getElementById("walk-interact-card").classList.add("hidden");
    document.getElementById("walk-loc-title").textContent = `🚶 خارج از ${def.name} • پیاده‌روی در قلمرو`;
    document.getElementById("walk-quick-locs").classList.remove("hidden");
    window.AradEmpire.Audio.click();
  }

  function enterWalkMode(targetUid, enterDirectly) {
    const st = window.AradEmpire.State.get();
    if (!st) return;
    cancelPlacement();
    selectedUid = null;
    window.AradEmpire.UI.renderBuildingQuickCard(null);

    walkMode = true;
    walker.nearUid = null;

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
      if (b) {
        const box = getExteriorBuildingBox(b);
        walker.x = box.cx;
        walker.z = box.cz + box.hd + 1.25;
      }
    } else {
      walker.x = 0;
      walker.z = 4.6;
    }

    window.AradEmpire.Audio.horn();
  }

  function exitWalkMode() {
    if (interior) exitInterior();
    walkMode = false;
    cam.x = 0;
    cam.z = 0;
    document.getElementById("walk-mode-overlay").classList.add("hidden");
    document.getElementById("walk-interact-card").classList.add("hidden");
    document.getElementById("village-toolbar").classList.remove("hidden");
    document.getElementById("village-corner-status").classList.remove("hidden");
    window.AradEmpire.Audio.click();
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

  function updateWalk(dt) {
    const S = window.AradEmpire.State;
    const D = window.AradEmpire.Data;
    const st = S.get();
    if (!st) return;

    let mx = walker.joyX;
    let mz = walker.joyY;
    if (keys["KeyW"] || keys["ArrowUp"]) mz -= 1;
    if (keys["KeyS"] || keys["ArrowDown"]) mz += 1;
    if (keys["KeyD"] || keys["ArrowRight"]) mx += 1;
    if (keys["KeyA"] || keys["ArrowLeft"]) mx -= 1;

    const len = Math.hypot(mx, mz);
    if (len > 0.05) {
      const spd = interior ? 5.8 : 7.5;
      const nx = (mx / Math.max(1, len)) * spd * dt;
      const nz = (mz / Math.max(1, len)) * spd * dt;
      moveWalkerSafely(nx, nz);
      walker.angle = Math.atan2(nz, nx);
      walker.walkAnim += dt * 11;
    }

    cam.x += (walker.x - cam.x) * Math.min(1, dt * 8);
    cam.z += (walker.z - cam.z) * Math.min(1, dt * 8);

    if (interior) {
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

    // Exterior Door Proximity Check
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

  // ==================== 2.5D ILLUSTRATED RENDERING ====================
  function drawAradSprite(sx, sy, scale, angle, bob) {
    ctx.save();
    ctx.translate(sx, sy);

    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.38)";
    ctx.beginPath();
    ctx.ellipse(0, scale * 0.36, scale * 0.48, scale * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flowing Crimson Cloak
    const cAngle = angle + Math.PI;
    ctx.fillStyle = "#b91c1c";
    ctx.beginPath();
    ctx.ellipse(Math.cos(cAngle) * scale * 0.22, Math.sin(cAngle) * scale * 0.22 + bob, scale * 0.38, scale * 0.28, angle, 0, Math.PI * 2);
    ctx.fill();

    // Dark Steel Armor Torso + Gold Pauldrons
    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, bob, scale * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sword pointing in facing direction
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(scale * 0.2, -scale * 0.06, scale * 0.65, scale * 0.12);
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(scale * 0.18, -scale * 0.16, scale * 0.08, scale * 0.32);
    ctx.restore();

    // Head + Dark Hair + Gold Crown
    ctx.fillStyle = "#f1c29b";
    ctx.beginPath();
    ctx.arc(0, -scale * 0.24 + bob, scale * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1e1b18";
    ctx.beginPath();
    ctx.arc(0, -scale * 0.30 + bob, scale * 0.23, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#fde047";
    ctx.font = `bold ${Math.round(scale * 0.38)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("👑", 0, -scale * 0.56 + bob);

    ctx.restore();
  }

  function drawBuilding2D(b, st, scale) {
    const D = window.AradEmpire.Data;
    const def = D.BUILDING_DEFS[b.type];
    const p = worldToScreen(b.gx * TILE, b.gz * TILE);
    const sz = scale * 1.45;
    const lvl = b.level || 1;
    const isSel = selectedUid === b.uid;

    ctx.save();
    ctx.translate(p.x, p.y);

    if (isSel) {
      ctx.strokeStyle = "#ffe17d";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, sz * 0.2, sz * 1.15, sz * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Rotate building body cleanly by rot * 90 deg
    ctx.save();
    ctx.rotate(((b.rot || 0) * Math.PI) / 2);

    if (b.type === "wall") {
      const wW = scale * TILE * 0.96;
      const wD = scale * TILE * 0.44;
      const col = lvl >= 4 ? "#d4af37" : lvl >= 2 ? "#94a3b8" : "#78716c";
      const topCol = lvl >= 4 ? "#fef08a" : lvl >= 2 ? "#cbd5e1" : "#a8a29e";
      // Shadow + 2.5D front face + top battlements
      ctx.fillStyle = "rgba(0,0,0,0.34)";
      ctx.fillRect(-wW / 2 + 4, -wD / 2 + 6, wW, wD);
      ctx.fillStyle = "#44403c";
      ctx.fillRect(-wW / 2, -wD / 2 + 4, wW, wD);
      ctx.fillStyle = col;
      ctx.strokeStyle = topCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-wW / 2, -wD / 2 - 4, wW, wD, 4);
      ctx.fill();
      ctx.stroke();
      // Crenellations
      ctx.fillStyle = topCol;
      [-wW * 0.34, 0, wW * 0.34].forEach(mx => {
        ctx.fillRect(mx - 4, -wD / 2 - 2, 8, wD * 0.75);
      });
    } else {
      const padS = b.type === "townhall" ? scale * TILE * 1.95 : scale * TILE * 0.88;
      // Stone pad & 2.5D drop shadow
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.roundRect(-padS / 2 + 4, -padS / 2 + 7, padS, padS, 10);
      ctx.fill();

      ctx.fillStyle = "#475569";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-padS / 2, -padS / 2, padS, padS, 9);
      ctx.fill();
      ctx.stroke();

      if (b.type === "townhall") {
        const roofCol = lvl >= 4 ? "#f59e0b" : lvl >= 2 ? "#ea580c" : "#b91c1c";
        ctx.fillStyle = "#64748b";
        ctx.fillRect(-padS * 0.38, -padS * 0.36, padS * 0.76, padS * 0.72);
        // 4 Corner Turrets
        [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]].forEach(([tx, tz]) => {
          ctx.fillStyle = "#fbbf24";
          ctx.beginPath();
          ctx.arc(padS * tx, padS * tz, padS * 0.13, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#78350f";
          ctx.stroke();
        });
        // Tiered Roof
        ctx.fillStyle = roofCol;
        ctx.beginPath();
        ctx.moveTo(0, -padS * 0.45);
        ctx.lineTo(-padS * 0.38, padS * 0.12);
        ctx.lineTo(padS * 0.38, padS * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#fde68a";
        ctx.stroke();
        // Glowing Entrance Door
        ctx.fillStyle = "#f59e0b";
        ctx.fillRect(-padS * 0.11, padS * 0.25, padS * 0.22, padS * 0.16);
      } else if (b.type === "cafe") {
        // Warm lantern glow
        const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, padS * 0.75);
        glow.addColorStop(0, "rgba(251, 191, 36, 0.42)");
        glow.addColorStop(1, "rgba(251, 191, 36, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(0, 0, padS * 0.75, 0, Math.PI * 2); ctx.fill();

        // Warm Striped Cafe Awning
        ctx.fillStyle = "#92400e";
        ctx.beginPath(); ctx.roundRect(-padS * 0.42, -padS * 0.42, padS * 0.84, padS * 0.84, 8); ctx.fill();
        ctx.fillStyle = "#f59e0b";
        ctx.fillRect(-padS * 0.36, -padS * 0.42, padS * 0.2, padS * 0.84);
        ctx.fillRect(padS * 0.16, -padS * 0.42, padS * 0.2, padS * 0.84);
        // Rising steam wisps
        ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.25 * Math.sin(time * 4)})`;
        ctx.beginPath();
        ctx.arc(0, -padS * 0.3 - (time * 12) % 14, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.type === "armycamp") {
        // Twin tents + crackling campfire
        ctx.fillStyle = "#b91c1c";
        ctx.beginPath(); ctx.moveTo(-padS * 0.24, -padS * 0.36); ctx.lineTo(-padS * 0.42, padS * 0.05); ctx.lineTo(-padS * 0.04, padS * 0.05); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#d97706";
        ctx.beginPath(); ctx.moveTo(padS * 0.24, -padS * 0.36); ctx.lineTo(padS * 0.04, padS * 0.05); ctx.lineTo(padS * 0.42, padS * 0.05); ctx.closePath(); ctx.fill();
        // Animated Campfire
        const fl = 0.85 + 0.25 * Math.sin(time * 11);
        ctx.fillStyle = "#f97316";
        ctx.beginPath(); ctx.arc(0, padS * 0.22, padS * 0.14 * fl, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fef08a";
        ctx.beginPath(); ctx.arc(0, padS * 0.22, padS * 0.07 * fl, 0, Math.PI * 2); ctx.fill();
      } else if (b.type === "energyshrine") {
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, padS * 0.38, 0, Math.PI * 2); ctx.stroke();
        ctx.save();
        ctx.rotate(time * 1.8);
        ctx.fillStyle = "#38bdf8";
        ctx.fillRect(-padS * 0.16, -padS * 0.16, padS * 0.32, padS * 0.32);
        ctx.restore();
      } else if (b.type === "elixirwell") {
        ctx.fillStyle = "#312e81";
        ctx.beginPath(); ctx.arc(0, 0, padS * 0.38, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(217, 70, 239, ${0.72 + 0.24 * Math.sin(time * 3.5)})`;
        ctx.beginPath(); ctx.arc(0, 0, padS * 0.28, 0, Math.PI * 2); ctx.fill();
      } else if (b.type === "goldmine") {
        ctx.fillStyle = "#57534e";
        ctx.beginPath(); ctx.arc(0, 0, padS * 0.36, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#facc15";
        ctx.beginPath(); ctx.arc(-5, 3, 5, 0, Math.PI * 2); ctx.arc(6, -2, 6, 0, Math.PI * 2); ctx.fill();
      } else if (b.type === "cannon") {
        ctx.fillStyle = "#292524";
        ctx.beginPath(); ctx.arc(0, 0, padS * 0.32, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#18181b";
        ctx.fillRect(-4, -padS * 0.45, 8, padS * 0.5);
      } else if (b.type === "archertower") {
        ctx.fillStyle = "#1d4ed8";
        ctx.beginPath(); ctx.arc(0, 0, padS * 0.34, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#93c5fd"; ctx.stroke();
      } else if (b.type === "barracks") {
        ctx.fillStyle = "#7f1d1d";
        ctx.beginPath(); ctx.roundRect(-padS * 0.38, -padS * 0.35, padS * 0.76, padS * 0.7, 6); ctx.fill();
      } else if (b.type === "market") {
        ctx.fillStyle = "#b45309";
        ctx.fillRect(-padS * 0.4, -padS * 0.32, padS * 0.8, padS * 0.64);
        ctx.fillStyle = "#fef3c7";
        ctx.fillRect(-padS * 0.34, -padS * 0.32, padS * 0.2, padS * 0.64);
        ctx.fillRect(padS * 0.14, -padS * 0.32, padS * 0.2, padS * 0.64);
      }
    }
    ctx.restore(); // end rotation

    // Icon & Label Pill (only when NOT in walkMode, keeping view crisp!)
    if (b.type !== "wall") {
      ctx.font = `${Math.max(14, Math.round(sz * 0.42))}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(def.icon, 0, -sz * 0.08);

      if (!walkMode) {
        ctx.font = "700 10.5px Vazirmatn, sans-serif";
        const lbl = `${def.name} (${lvl})`;
        const tw = ctx.measureText(lbl).width + 14;
        ctx.fillStyle = "rgba(9, 14, 26, 0.85)";
        ctx.strokeStyle = "rgba(212, 175, 55, 0.65)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-tw / 2, sz * 0.56, tw, 17, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#ffe17d";
        ctx.fillText(lbl, 0, sz * 0.56 + 8.5);
      }
    }

    // Floating Clash Collect Bubble
    if (!walkMode && (b.pending || 0) >= 15) {
      const bob = Math.sin(time * 3.2 + b.gx) * 3.5;
      const by = -sz * 0.72 + bob;
      const ico = b.type === "goldmine" ? "🪙" : b.type === "elixirwell" ? "🔮" : "⚡";
      ctx.fillStyle = b.type === "goldmine" ? "#fef08a" : b.type === "elixirwell" ? "#f5d0fe" : "#bae6fd";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-28, by - 11, 56, 22, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.font = "800 10.5px Vazirmatn, sans-serif";
      ctx.fillText(`${ico} ${Math.floor(b.pending)}`, 0, by);
    }

    ctx.restore();
  }

  function renderInterior2D() {
    const b = interior.building;
    const scale = PX_PER_UNIT * 1.45;
    const roomW = 16.5 * scale;

    ctx.fillStyle = "#0b0f19";
    ctx.fillRect(0, 0, width, height);

    const tl = { x: width * 0.5 - cam.x * scale - roomW / 2, y: height * 0.5 - cam.z * scale - roomW / 2 };

    // Room Floor
    ctx.fillStyle = b.type === "cafe" ? "#5c3a21" : b.type === "townhall" ? "#3b4659" : b.type === "energyshrine" ? "#1b263b" : "#3a3834";
    ctx.fillRect(tl.x, tl.y, roomW, roomW);

    // Wood Planks or Tile Lines
    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 10; i++) {
      const y = tl.y + (roomW / 10) * i;
      ctx.beginPath(); ctx.moveTo(tl.x, y); ctx.lineTo(tl.x + roomW, y); ctx.stroke();
    }

    // Thick Room Walls
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = 14;
    ctx.strokeRect(tl.x, tl.y, roomW, roomW);

    const toS = (wx, wz) => ({
      x: width * 0.5 + (wx - cam.x) * scale,
      y: height * 0.5 + (wz - cam.z) * scale
    });

    // Green Glowing Exit Door Mat at South Wall
    const ex = toS(0, 7.6);
    ctx.fillStyle = "#16a34a";
    ctx.strokeStyle = "#86efac";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(ex.x - 1.2 * scale, ex.y - 0.55 * scale, 2.4 * scale, 1.1 * scale, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#dcfce7";
    ctx.font = "bold 12px Vazirmatn, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("🚪 خروج به حیاط", ex.x, ex.y + 4);

    // Themed Furniture & NPCs
    if (b.type === "cafe") {
      // Bar Counter + Samovar + Barista
      const bar = toS(0, -5.2);
      ctx.fillStyle = "#451a03";
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bar.x - 3.1 * scale, bar.y - 0.65 * scale, 6.2 * scale, 1.3 * scale, 8);
      ctx.fill(); ctx.stroke();

      const sam = toS(-1.1, -5.2);
      ctx.fillStyle = "#facc15";
      ctx.beginPath(); ctx.arc(sam.x, sam.y, 11, 0, Math.PI * 2); ctx.fill();

      const bari = toS(0, -6.4);
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath(); ctx.arc(bari.x, bari.y, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fef08a";
      ctx.font = "bold 11px Vazirmatn, sans-serif";
      ctx.fillText("☕ باریستا", bari.x, bari.y - 18);

      [[-3.6, -1.2], [3.6, -1.2], [-3.6, 2.4], [3.6, 2.4]].forEach(([tx, tz], idx) => {
        const tp = toS(tx, tz);
        ctx.fillStyle = "#78350f";
        ctx.strokeStyle = "#b45309";
        ctx.beginPath(); ctx.arc(tp.x, tp.y, 0.95 * scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (idx < 3) {
          ctx.fillStyle = "#3b82f6";
          ctx.beginPath(); ctx.arc(tp.x + (idx % 2 === 0 ? 1.2 : -1.2) * scale, tp.y, 10, 0, Math.PI * 2); ctx.fill();
        }
      });
    } else if (b.type === "armycamp") {
      const rug = toS(0, -1.5);
      ctx.fillStyle = "#7f1d1d";
      ctx.fillRect(rug.x - 4 * scale, rug.y - 4 * scale, 8 * scale, 8 * scale);

      const tbl = toS(0, -3.5);
      ctx.fillStyle = "#4d7c0f";
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = 3;
      ctx.fillRect(tbl.x - 1.8 * scale, tbl.y - 1.1 * scale, 3.6 * scale, 2.2 * scale);
      ctx.strokeRect(tbl.x - 1.8 * scale, tbl.y - 1.1 * scale, 3.6 * scale, 2.2 * scale);

      const br = toS(-4.5, -2.0);
      ctx.fillStyle = "#f97316";
      ctx.beginPath(); ctx.arc(br.x, br.y, 0.65 * scale * (0.9 + 0.15 * Math.sin(time * 9)), 0, Math.PI * 2); ctx.fill();
    } else if (b.type === "townhall") {
      const crp = toS(0, 0);
      ctx.fillStyle = "#991b1b";
      ctx.fillRect(crp.x - 1.6 * scale, crp.y - 6.5 * scale, 3.2 * scale, 13 * scale);
      const thr = toS(0, -5.8);
      ctx.fillStyle = "#d4af37";
      ctx.fillRect(thr.x - 1.1 * scale, thr.y - 0.8 * scale, 2.2 * scale, 1.6 * scale);
    } else if (b.type === "energyshrine") {
      const alt = toS(0, -2.5);
      ctx.fillStyle = "#0ea5e9";
      ctx.beginPath(); ctx.arc(alt.x, alt.y, 1.5 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#bae6fd";
      ctx.beginPath(); ctx.arc(alt.x, alt.y, 0.7 * scale * (0.9 + 0.15 * Math.sin(time * 4)), 0, Math.PI * 2); ctx.fill();
    } else {
      const dk = toS(0, -4.0);
      ctx.fillStyle = "#78350f";
      ctx.fillRect(dk.x - 1.9 * scale, dk.y - 0.7 * scale, 3.8 * scale, 1.4 * scale);
    }

    // Station highlight circle
    const stP = toS(interior.station.x, interior.station.z);
    ctx.strokeStyle = `rgba(56, 189, 248, ${0.5 + 0.4 * Math.sin(time * 4)})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.arc(stP.x, stP.y, 1.3 * scale, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    // Draw Arad inside room
    const ap = toS(walker.x, walker.z);
    drawAradSprite(ap.x, ap.y, scale, walker.angle, Math.sin(walker.walkAnim) * 2);
  }

  function renderFrame(dt) {
    time += dt;
    if (!ctx) return;
    const S = window.AradEmpire.State;
    const D = window.AradEmpire.Data;
    const st = S.get();
    if (!st) return;

    if (walkMode) updateWalk(dt);

    if (interior) {
      renderInterior2D();
      return;
    }

    const cap = S.getCapitalDef();
    const half = S.getTerritoryHalfSize();
    const scale = PX_PER_UNIT * cam.zoom;

    // Outer wilderness background
    ctx.fillStyle = st.capitalId === "frosthold" ? "#1e2c3e" : st.capitalId === "sunveil" ? "#2e2214" : "#15251a";
    ctx.fillRect(0, 0, width, height);

    // Checkerboard Unlocked Kingdom Tiles
    for (let gx = -half; gx <= half; gx++) {
      for (let gz = -half; gz <= half; gz++) {
        const tl = worldToScreen((gx - 0.5) * TILE, (gz - 0.5) * TILE);
        const tw = TILE * scale;
        ctx.fillStyle = (gx + gz) % 2 === 0 ? cap.groundColor : cap.groundAlt;
        ctx.fillRect(tl.x, tl.y, tw + 0.6, tw + 0.6);
      }
    }

    // Golden Territory Border
    const bTL = worldToScreen((-half - 0.5) * TILE, (-half - 0.5) * TILE);
    const bSpan = (half * 2 + 1) * TILE * scale;
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 3;
    ctx.strokeRect(bTL.x, bTL.y, bSpan, bSpan);

    // Wild Trees outside border
    treePositions.forEach(t => {
      const tp = worldToScreen(t.x, t.z);
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath(); ctx.ellipse(tp.x + 3, tp.y + 5, 0.8 * scale, 0.5 * scale, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = st.capitalId === "frosthold" ? "#64748b" : "#15803d";
      ctx.beginPath(); ctx.arc(tp.x, tp.y, 0.82 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = st.capitalId === "frosthold" ? "#cbd5e1" : "#22c55e";
      ctx.beginPath(); ctx.arc(tp.x - 2, tp.y - 3, 0.52 * scale, 0, Math.PI * 2); ctx.fill();
    });

    // Expansion Beacons
    const nextTier = D.TERRITORY_TIERS.find(t => t.tier === st.territoryTier + 1);
    if (nextTier && !walkMode) {
      const bDist = (half + 1.15) * TILE;
      [[0, -bDist], [0, bDist], [-bDist, 0], [bDist, 0]].forEach(([bx, bz]) => {
        const bp = worldToScreen(bx, bz);
        ctx.fillStyle = "rgba(12, 74, 110, 0.92)";
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(bp.x - 42, bp.y - 13, 84, 26, 13);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#e0f2fe";
        ctx.font = "bold 10.5px Vazirmatn, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`🌍 گسترش (${nextTier.costGold})`, bp.x, bp.y);
      });
    }

    // Placement Preview Ghost
    if (placementMode && hoverTile) {
      const gp = worldToScreen(hoverTile.gx * TILE, hoverTile.gz * TILE);
      const valid = S.canPlaceAt(placementMode.type, hoverTile.gx, hoverTile.gz, placementMode.uid);
      const isWall = placementMode.type === "wall";
      const rot = (placementMode.rot || 0) % 2 === 1;
      const gw = (isWall ? (rot ? TILE * 0.44 : TILE * 0.96) : TILE * 0.92) * scale;
      const gh = (isWall ? (rot ? TILE * 0.96 : TILE * 0.44) : TILE * 0.92) * scale;
      ctx.fillStyle = valid ? "rgba(52, 211, 153, 0.45)" : "rgba(239, 68, 68, 0.48)";
      ctx.strokeStyle = valid ? "#34d399" : "#ef4444";
      ctx.lineWidth = 2.5;
      ctx.fillRect(gp.x - gw / 2, gp.y - gh / 2, gw, gh);
      ctx.strokeRect(gp.x - gw / 2, gp.y - gh / 2, gw, gh);
    }

    // Patrolling Soldiers
    const numSoldiers = Math.min(patrolSoldiers.length, Math.max(3, Math.floor(S.getTotalSoldiers() / 800)));
    for (let i = 0; i < numSoldiers; i++) {
      const ps = patrolSoldiers[i];
      ps.ang += ps.spd * dt;
      const pp = worldToScreen(Math.cos(ps.ang) * ps.rad, Math.sin(ps.ang) * ps.rad);
      ctx.fillStyle = i % 2 === 0 ? "#60a5fa" : "#fbbf24";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(pp.x, pp.y, 4.5 * cam.zoom, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // Draw Buildings sorted top-to-bottom
    const sorted = [...st.placedBuildings].sort((a, b) => a.gz - b.gz);
    sorted.forEach(b => drawBuilding2D(b, st, scale));

    // Draw Arad Avatar in Walk Mode
    if (walkMode) {
      const ap = worldToScreen(walker.x, walker.z);
      drawAradSprite(ap.x, ap.y, scale, walker.angle, Math.sin(walker.walkAnim) * 2);
    }

    // Ambient sparkles / snow / dust motes
    ambientMotes.forEach(m => {
      m.x += m.vx * dt;
      m.z += m.vz * dt;
      if (m.z > 35) m.z = -35;
      const mp = worldToScreen(m.x, m.z);
      ctx.fillStyle = st.capitalId === "frosthold" ? "rgba(255,255,255,0.5)" : "rgba(255,225,125,0.35)";
      ctx.beginPath(); ctx.arc(mp.x, mp.y, m.size, 0, Math.PI * 2); ctx.fill();
    });

    // Collect Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
      else {
        const pp = worldToScreen(p.x, p.z);
        ctx.globalAlpha = p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(pp.x, pp.y, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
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
      if (!window.AradEmpire.State.get() || window.AradEmpire.State.get().graphicsMode !== "2d") return;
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

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    renderFrame(dt);
    animId = requestAnimationFrame(loop);
  }

  function init() {
    mount = document.getElementById("village-3d-mount");
    if (!mount) return;
    canvas = document.createElement("canvas");
    canvas.style.display = "none";
    mount.appendChild(canvas);
    ctx = canvas.getContext("2d");

    initAmbient();
    setupJoystick();

    canvas.addEventListener("pointerdown", e => {
      pointerDown = true;
      pointerMoved = false;
      downX = lastX = e.clientX;
      downY = lastY = e.clientY;
    });

    canvas.addEventListener("pointermove", e => {
      if (placementMode && !walkMode) updateHoverTile(e.clientX, e.clientY);
      if (!pointerDown || walkMode) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 7) pointerMoved = true;
      if (pointerMoved) {
        const sc = PX_PER_UNIT * cam.zoom;
        cam.x = Math.max(-35, Math.min(35, cam.x - dx / sc));
        cam.z = Math.max(-35, Math.min(35, cam.z - dy / sc));
      }
    });

    canvas.addEventListener("pointerup", e => {
      if (pointerDown && !pointerMoved) handleTap(e.clientX, e.clientY);
      pointerDown = false;
    });

    canvas.addEventListener("wheel", e => {
      if (walkMode) return;
      cam.zoom = Math.max(0.55, Math.min(2.1, cam.zoom - e.deltaY * 0.0008));
    }, { passive: true });

    window.addEventListener("keydown", e => {
      if (!window.AradEmpire.State.get() || window.AradEmpire.State.get().graphicsMode !== "2d") return;
      keys[e.code] = true;
      if (e.code === "KeyR" && placementMode) rotatePlacementOrSelected();
    });
    window.addEventListener("keyup", e => { keys[e.code] = false; });
    window.addEventListener("resize", resize);

    // Note: rotate/cancel/exit buttons are handled via active facade or guarded listeners
  }

  function start() {
    if (!canvas) return;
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
    if (canvas) canvas.style.display = vis ? "block" : "none";
    if (!vis) stop();
  }

  window.AradEmpire.Village2D = {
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
