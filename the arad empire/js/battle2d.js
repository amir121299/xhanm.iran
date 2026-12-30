(function () {
  window.AradEmpire = window.AradEmpire || {};

  const LOGICAL_W = 420;
  const LOGICAL_H = 460;

  let mount = null;
  let canvas = null;
  let ctx = null;
  let animId = null;
  let battleState = null;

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

  const direct = {
    active: false,
    angle: -Math.PI / 2,
    joyX: 0,
    joyY: 0,
    blocking: false,
    slashCd: 0,
    slashTimer: 0
  };
  const keys = {};
  let shakeTimer = 0;
  let lastTs = 0;
  let time = 0;

  function resize() {
    if (!mount || !canvas) return;
    const rect = mount.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(300, rect.width);
    const h = Math.max(300, rect.height);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    // Preserve aspect ratio centered inside wide screens!
    const cw = rect.width;
    const ch = rect.height;
    const scale = Math.min(cw / LOGICAL_W, ch / LOGICAL_H);
    const offX = (cw - LOGICAL_W * scale) / 2;
    const offY = (ch - LOGICAL_H * scale) / 2;
    return {
      x: (clientX - rect.left - offX) / scale,
      y: (clientY - rect.top - offY) / scale
    };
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
      hitFlash: 0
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
      angle: Math.PI / 2
    }));

    battleState = {
      campaign: camp,
      biomeColor: camp.biomeColor,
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
      craters: [],
      usedTactics: {
        highGroundArchers: false,
        flankCavalry: false,
        catapultUsed: false,
        aradUsed: false
      }
    };

    direct.active = false;
    direct.angle = -Math.PI / 2;
    direct.blocking = false;
    direct.slashCd = 0;
    direct.slashTimer = 0;
    shakeTimer = 0;

    document.getElementById("battle-tactic-tip").textContent = camp.tacticTip;
    document.getElementById("battle-hero-skill-wrap").classList.add("hidden");
    document.getElementById("fps-combat-hud").classList.add("hidden");
    document.getElementById("btn-toggle-fps").classList.remove("active");
    document.getElementById("btn-toggle-fps").textContent = "🗡️ کنترل مستقیم آراد";
    document.getElementById("btn-battle-speed").textContent = "1x";

    window.AradEmpire.UI.showScreen("screen-battle");
    resize();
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

    battleState.aradAvailable = false;
    battleState.aradDeployed = true;
    battleState.usedTactics.aradUsed = true;

    const weapon = D.WEAPON_TIERS[st.aradWeaponLevel - 1];
    const armorRes = [1.0, 0.80, 0.65, 0.50][st.aradArmorLevel - 1] || 1.0;
    const heroDmg = (85 + weapon.bonusDmg) * battleState.buffMult;

    const aradUnit = {
      id: "hero_arad",
      type: "hero",
      name: "آراد",
      x: lx,
      y: ly,
      hp: 100, // Exact 100 HP requested by user!
      maxHp: 100,
      armorRes,
      dmg: heroDmg,
      speed: 74,
      range: 32,
      attackCd: 0.72,
      cd: 0,
      wallMult: 1.7,
      soldiers: 1,
      color: "#ffe17d",
      hitFlash: 0,
      angle: -Math.PI / 2
    };
    battleState.allyUnits.push(aradUnit);

    if (battleState.allyCmd) {
      battleState.allyUnits.push({
        id: "hero_ally",
        type: "hero",
        name: battleState.allyCmd.name.split("•")[0].trim(),
        x: Math.min(LOGICAL_W - 20, lx + 20),
        y: ly,
        hp: 750 * battleState.buffMult,
        maxHp: 750 * battleState.buffMult,
        dmg: 60 * battleState.buffMult,
        speed: 70,
        range: 32,
        attackCd: 0.85,
        cd: 0,
        wallMult: 1.4,
        soldiers: 1,
        color: "#34d399",
        hitFlash: 0,
        angle: -Math.PI / 2
      });
    }

    battleState.effects.push({ type: "ring", x: lx, y: ly, r: 44, color: "#ffe17d", life: 0.55 });
    battleState.effects.push({ type: "float", x: lx, y: ly - 16, text: "ورود فرمانروا آراد (جان ۱۰۰)!", color: "#ffe17d", life: 1.1 });
    if (!direct.active) {
      document.getElementById("battle-hero-skill-wrap").classList.remove("hidden");
    }
    window.AradEmpire.Audio.horn();
    renderDeployBar();
    updateBattleHUD();
    return aradUnit;
  }

  function toggleFirstPerson() {
    if (!battleState || battleState.finished) return;
    if (!direct.active) {
      let arad = battleState.allyUnits.find(u => u.id === "hero_arad");
      if (!arad && battleState.aradAvailable) {
        arad = deployAradAt(210, 325);
      }
      if (!arad || arad.hp <= 0) return;

      direct.active = true;
      direct.angle = -Math.PI / 2;
      document.getElementById("fps-combat-hud").classList.remove("hidden");
      document.getElementById("battle-hero-skill-wrap").classList.add("hidden");
      document.getElementById("btn-toggle-fps").classList.add("active");
      document.getElementById("btn-toggle-fps").textContent = "🗺️ نمای فرماندهی کلش";
      window.AradEmpire.Audio.horn();
    } else {
      direct.active = false;
      document.getElementById("fps-combat-hud").classList.add("hidden");
      if (battleState.aradDeployed) {
        document.getElementById("battle-hero-skill-wrap").classList.remove("hidden");
      }
      document.getElementById("btn-toggle-fps").classList.remove("active");
      document.getElementById("btn-toggle-fps").textContent = "🗡️ کنترل مستقیم آراد";
      window.AradEmpire.Audio.click();
    }
  }

  function doFpsSlash() {
    if (!battleState || battleState.finished || !direct.active || direct.slashCd > 0) return;
    const arad = battleState.allyUnits.find(u => u.id === "hero_arad");
    if (!arad || arad.hp <= 0) return;

    direct.slashCd = 0.34;
    direct.slashTimer = 0.24;
    window.AradEmpire.Audio.slashFps();

    const fx = Math.cos(direct.angle);
    const fy = Math.sin(direct.angle);
    const dmg = arad.dmg * 1.45;
    let hits = 0;

    battleState.effects.push({
      type: "slashArc",
      x: arad.x,
      y: arad.y,
      angle: direct.angle,
      r: 44,
      life: 0.24
    });

    battleState.enemyUnits.forEach(en => {
      if (en.hp <= 0) return;
      const dx = en.x - arad.x;
      const dy = en.y - arad.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 48) {
        const dot = dist < 10 ? 1 : (dx * fx + dy * fy) / dist;
        if (dot > 0.1) {
          en.hp -= dmg;
          en.hitFlash = 0.2;
          battleState.effects.push({ type: "spark", x: en.x, y: en.y, color: "#fef08a", life: 0.25 });
          hits++;
        }
      }
    });

    battleState.structures.forEach(st => {
      if (st.hp <= 0) return;
      const dx = st.x - arad.x;
      const dy = st.y - arad.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 52) {
        const dot = dist < 16 ? 1 : (dx * fx + dy * fy) / dist;
        if (dot > 0.05) {
          st.hp -= dmg * (st.type === "wall" ? 1.85 : 1.15);
          st.hitFlash = 0.2;
          battleState.effects.push({ type: "spark", x: st.x, y: st.y, color: "#fbbf24", life: 0.25 });
          hits++;
        }
      }
    });

    if (hits > 0) window.AradEmpire.Audio.sword();
  }

  function doFpsBlast() {
    if (!battleState || battleState.finished || !direct.active) return;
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

    const fx = Math.cos(direct.angle);
    const fy = Math.sin(direct.angle);
    battleState.projectiles.push({
      fromAlly: true,
      kind: "energy",
      x: arad.x,
      y: arad.y,
      tx: arad.x + fx * 150,
      ty: arad.y + fy * 150,
      target: null,
      dmg: arad.dmg * 2.4,
      splash: 46,
      speed: 260
    });
  }

  function handleCanvasTap(clientX, clientY) {
    if (!battleState || battleState.finished) return;
    const pt = toLogical(clientX, clientY);

    if (direct.active) {
      const arad = battleState.allyUnits.find(u => u.id === "hero_arad");
      if (arad) direct.angle = Math.atan2(pt.y - arad.y, pt.x - arad.x);
      doFpsSlash();
      return;
    }

    if (!isDeployable(pt.x, pt.y)) {
      battleState.effects.push({ type: "warn", x: pt.x, y: pt.y, life: 0.7, text: "منطقه ممنوعه دشمن!" });
      return;
    }

    const card = battleState.selectedCard;
    if (card === "arad") {
      deployAradAt(pt.x, pt.y);
      return;
    }
    if ((battleState.remainingCards[card] || 0) <= 0) return;

    const D = window.AradEmpire.Data;
    const S = window.AradEmpire.State;
    const st = S.get();
    const def = D.TROOP_DEFS[card];
    const buffs = getCommanderBuffs();
    const zones = getZoneFlags(pt.x, pt.y);

    battleState.remainingCards[card]--;
    st.troops[card] = Math.max(0, st.troops[card] - 1);
    S.save();

    let hp = def.hp * buffs.allHp * battleState.buffMult;
    let dmg = def.dmg * battleState.buffMult;
    let speed = def.speed * (battleState.capMods.troopSpeed || 1);
    let range = def.range;
    let bonusLabel = "";

    if (card === "infantry") {
      hp *= buffs.infantryHp * (battleState.capMods.infantryHp || 1);
    } else if (card === "archer") {
      dmg *= buffs.archerDmg;
      if (zones.highGround) {
        range *= 1.4;
        dmg *= 1.35;
        bonusLabel = "+ارتفاع تاکتیکی!";
        battleState.usedTactics.highGroundArchers = true;
      }
    } else if (card === "cavalry") {
      dmg *= buffs.cavDmg * (battleState.capMods.cavDmg || 1);
      if (zones.flank) {
        dmg *= 1.45;
        speed *= 1.25;
        bonusLabel = "+یورش جناحی!";
        battleState.usedTactics.flankCavalry = true;
      }
    } else if (card === "catapult") {
      dmg *= buffs.catapultDmg;
      battleState.usedTactics.catapultUsed = true;
    }

    battleState.allyUnits.push({
      id: "u_" + Date.now() + "_" + Math.random(),
      type: card,
      name: def.name,
      x: pt.x + (Math.random() * 10 - 5),
      y: pt.y + (Math.random() * 10 - 5),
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
      color: def.color,
      hitFlash: 0,
      angle: -Math.PI / 2
    });

    if (bonusLabel) {
      battleState.effects.push({ type: "float", x: pt.x, y: pt.y - 14, text: bonusLabel, color: "#7dd3fc", life: 1.0 });
    } else {
      battleState.effects.push({ type: "ring", x: pt.x, y: pt.y, r: 22, color: def.color, life: 0.35 });
    }

    window.AradEmpire.Audio.click();
    renderDeployBar();
    updateBattleHUD();
  }

  function triggerHeroSkill() {
    if (!battleState || battleState.finished || battleState.aradSkillCd > 0) return;
    const arad = battleState.allyUnits.find(u => u.id === "hero_arad");
    if (!arad) return;

    battleState.aradSkillCd = 10;
    battleState.rageTimer = 5;
    shakeTimer = 0.25;
    window.AradEmpire.Audio.boom();
    window.AradEmpire.Audio.horn();

    battleState.effects.push({ type: "ring", x: arad.x, y: arad.y, r: 95, color: "#fbbf24", life: 0.65 });
    battleState.effects.push({ type: "float", x: arad.x, y: arad.y - 24, text: "⚡ موج فرمانروا!", color: "#fef08a", life: 1.2 });

    const waveDmg = 180 + arad.dmg * 1.6;
    battleState.enemyUnits.forEach(en => {
      if (Math.hypot(en.x - arad.x, en.y - arad.y) <= 105) {
        en.hp -= waveDmg;
        en.hitFlash = 0.25;
      }
    });
    battleState.structures.forEach(st => {
      if (st.hp > 0 && Math.hypot(st.x - arad.x, st.y - arad.y) <= 105) {
        st.hp -= waveDmg * (st.type === "wall" ? 1.5 : 1);
        st.hitFlash = 0.25;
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
    if (direct.slashCd > 0) direct.slashCd = Math.max(0, direct.slashCd - dt);
    if (direct.slashTimer > 0) direct.slashTimer = Math.max(0, direct.slashTimer - dt);
    if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);

    const rageMult = battleState.rageTimer > 0 ? 1.45 : 1.0;

    // Direct 2D Control for Arad with Solid Wall/Structure Collision
    if (direct.active) {
      const arad = battleState.allyUnits.find(u => u.id === "hero_arad");
      if (!arad || arad.hp <= 0) {
        finishBattle(false, true);
        return;
      }
      let mx = direct.joyX;
      let my = direct.joyY;
      if (keys["KeyW"] || keys["ArrowUp"]) my -= 1;
      if (keys["KeyS"] || keys["ArrowDown"]) my += 1;
      if (keys["KeyD"] || keys["ArrowRight"]) mx += 1;
      if (keys["KeyA"] || keys["ArrowLeft"]) mx -= 1;

      const len = Math.hypot(mx, my);
      if (len > 0.05) {
        const dx = (mx / Math.max(1, len)) * 88 * dt;
        const dy = (my / Math.max(1, len)) * 88 * dt;
        direct.angle = Math.atan2(dy, dx);
        arad.angle = direct.angle;

        const collides2D = (cx, cy) => {
          const rad = 7;
          for (const s of battleState.structures) {
            if (s.hp <= 0) continue;
            const hw = s.type === "wall" ? 16 : s.size * 0.55;
            const hd = s.type === "wall" ? 10 : s.size * 0.55;
            if (cx + rad > s.x - hw && cx - rad < s.x + hw && cy + rad > s.y - hd && cy - rad < s.y + hd) return true;
          }
          return false;
        };

        const tx = Math.max(18, Math.min(LOGICAL_W - 18, arad.x + dx));
        if (!collides2D(tx, arad.y)) arad.x = tx;
        const ty = Math.max(18, Math.min(LOGICAL_H - 18, arad.y + dy));
        if (!collides2D(arad.x, ty)) arad.y = ty;
      }
    }

    // Ally Units
    for (let i = battleState.allyUnits.length - 1; i >= 0; i--) {
      const u = battleState.allyUnits[i];
      if (u.hp <= 0) {
        battleState.allyUnits.splice(i, 1);
        if (u.id === "hero_arad") {
          finishBattle(false, true);
          return;
        }
        continue;
      }
      if (u.hitFlash > 0) u.hitFlash -= sDt;
      if (direct.active && u.id === "hero_arad") continue;
      if (u.cd > 0) u.cd -= sDt;

      const tgt = pickTarget(u);
      if (!tgt) continue;
      const dist = Math.hypot(tgt.x - u.x, tgt.y - u.y);
      const reach = u.range + (tgt.size ? tgt.size * 0.45 : 8);

      if (dist > reach) {
        const vx = ((tgt.x - u.x) / dist) * u.speed * rageMult;
        const vy = ((tgt.y - u.y) / dist) * u.speed * rageMult;
        u.x += vx * sDt;
        u.y += vy * sDt;
        u.angle = Math.atan2(vy, vx);
      } else if (u.cd <= 0) {
        u.cd = u.attackCd;
        u.angle = Math.atan2(tgt.y - u.y, tgt.x - u.x);
        const dmg = u.dmg * rageMult * (tgt.type === "wall" ? u.wallMult : 1);
        if (u.type === "archer" || u.type === "catapult") {
          battleState.projectiles.push({
            fromAlly: true,
            kind: u.type === "catapult" ? "boulder" : "arrow",
            x: u.x, y: u.y, tx: tgt.x, ty: tgt.y, target: tgt,
            dmg, splash: u.splash || 0,
            speed: u.type === "catapult" ? 210 : 320
          });
        } else {
          tgt.hp -= dmg;
          tgt.hitFlash = 0.14;
          window.AradEmpire.Audio.sword();
          battleState.effects.push({ type: "spark", x: tgt.x, y: tgt.y, color: "#fef08a", life: 0.2 });
        }
      }
    }

    // Enemy Garrison
    for (let i = battleState.enemyUnits.length - 1; i >= 0; i--) {
      const en = battleState.enemyUnits[i];
      if (en.hp <= 0) {
        battleState.effects.push({ type: "ring", x: en.x, y: en.y, r: 22, color: "#fb7185", life: 0.35 });
        battleState.enemyUnits.splice(i, 1);
        continue;
      }
      if (en.hitFlash > 0) en.hitFlash -= sDt;
      if (en.cd > 0) en.cd -= sDt;

      if (battleState.allyUnits.length) {
        const tgt = closest(en, battleState.allyUnits);
        const dist = Math.hypot(tgt.x - en.x, tgt.y - en.y);
        if (dist > en.range) {
          if (dist < 175) {
            en.x += ((tgt.x - en.x) / dist) * en.speed * sDt;
            en.y += ((tgt.y - en.y) / dist) * en.speed * sDt;
            en.angle = Math.atan2(tgt.y - en.y, tgt.x - en.x);
          }
        } else if (en.cd <= 0) {
          en.cd = 0.95;
          const blockMult = (direct.active && direct.blocking && tgt.id === "hero_arad") ? 0.3 : 1.0;
          const resMult = (tgt.id === "hero_arad" && tgt.armorRes) ? tgt.armorRes : 1.0;
          const scaleDmg = tgt.id === "hero_arad" ? 0.25 : 1.0;
          tgt.hp -= en.dmg * scaleDmg * blockMult * resMult;
          tgt.hitFlash = 0.15;
        }
      }
    }

    // Enemy Structures & Towers
    battleState.structures.forEach(st => {
      if (st.hp <= 0) {
        if (!st.cratered) {
          st.cratered = true;
          if (st.type !== "wall") battleState.craters.push({ x: st.x, y: st.y, r: st.size * 0.55 });
          shakeTimer = 0.14;
        }
        return;
      }
      if (st.hitFlash > 0) st.hitFlash -= sDt;
      if (st.type === "tower" || st.type === "mortar") {
        if (st.cd > 0) st.cd -= sDt;
        if (st.cd <= 0 && battleState.allyUnits.length) {
          const tgt = closest(st, battleState.allyUnits);
          if (Math.hypot(tgt.x - st.x, tgt.y - st.y) <= st.range) {
            st.cd = st.fireCd;
            battleState.projectiles.push({
              fromAlly: false,
              kind: st.type === "mortar" ? "fireball" : "arrow",
              x: st.x, y: st.y, tx: tgt.x, ty: tgt.y, target: tgt,
              dmg: st.dmg, splash: st.splash || 0,
              speed: st.type === "mortar" ? 180 : 300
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
              const blockMult = (direct.active && direct.blocking && t.id === "hero_arad") ? 0.3 : 1.0;
              const resMult = (t.id === "hero_arad" && t.armorRes) ? t.armorRes : 1.0;
              const scaleDmg = t.id === "hero_arad" ? 0.22 : 1.0;
              t.hp -= p.dmg * scaleDmg * blockMult * resMult;
              t.hitFlash = 0.16;
            }
          });
          battleState.effects.push({ type: "ring", x: tx, y: ty, r: p.splash, color: p.kind === "energy" ? "#38bdf8" : p.fromAlly ? "#fb923c" : "#ef4444", life: 0.35 });
          shakeTimer = 0.12;
          window.AradEmpire.Audio.boom();
        } else if (p.target && p.target.hp > 0) {
          const blockMult = (direct.active && direct.blocking && p.target.id === "hero_arad") ? 0.3 : 1.0;
          const resMult = (p.target.id === "hero_arad" && p.target.armorRes) ? p.target.armorRes : 1.0;
          const scaleDmg = p.target.id === "hero_arad" ? 0.22 : 1.0;
          p.target.hp -= p.dmg * scaleDmg * blockMult * resMult;
          p.target.hitFlash = 0.14;
        }
        battleState.projectiles.splice(i, 1);
      } else {
        p.x += ((tx - p.x) / d) * p.speed * sDt;
        p.y += ((ty - p.y) / d) * p.speed * sDt;
      }
    }

    for (let i = battleState.effects.length - 1; i >= 0; i--) {
      battleState.effects[i].life -= sDt;
      if (battleState.effects[i].life <= 0) battleState.effects.splice(i, 1);
    }

    const { pct } = computeProgress();
    const cardsLeft = Object.values(battleState.remainingCards).reduce((a, b) => a + b, 0) + (battleState.aradAvailable ? 1 : 0);
    if ((pct >= 100 && battleState.enemyUnits.length === 0) || battleState.timeLeft <= 0 || (battleState.allyUnits.length === 0 && cardsLeft === 0)) {
      finishBattle(false, false);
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
    direct.active = false;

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
      review = "💀 فرمانده آراد در میدان نبرد کشته شد (جان به ۰ رسید) و نبرد با شکست پایان یافت! دفعه بعد دیوارها را با منجنیق بشکن، سپر بگیر و نیروهای همراهت را در کافه تقویت کن.";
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
      review = "⚠️ اگر فرماندهی اشتباه کنی، کل ارتشت نابود می‌شود! دیوارها را با منجنیق بشکن، سواره‌نظام را از جناحین بفرست و کمانداران را روی ارتفاعات بگذار.";
      window.AradEmpire.Audio.defeat();
    } else {
      const tips = [];
      if (battleState.usedTactics.catapultUsed) tips.push("تخریب دیوار با منجنیق عالی بود");
      if (battleState.usedTactics.highGroundArchers) tips.push("کمانداران روی ارتفاعات برتری کامل دادند");
      if (battleState.usedTactics.flankCavalry) tips.push("سواره‌نظام از جناحین خطوط دشمن را شکافت");
      if (battleState.usedTactics.aradUsed) tips.push("رهبری و نبرد مستقیم آراد روحیه سپاه را دوچندان کرد");
      review = tips.length ? "✅ گزارش تاکتیکی: " + tips.join(" • ") + "." : "✅ پیروزی مقتدرانه! فتح هر فصل نقشه قلمرو تو را نیز بزرگ‌تر می‌کند.";
      window.AradEmpire.Audio.victory();
    }

    S.save();
    if (animId) { cancelAnimationFrame(animId); animId = null; }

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

  function renderBattle(dt) {
    time += dt;
    if (!ctx || !battleState) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.width / dpr;
    const ch = canvas.height / dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0b111c";
    ctx.fillRect(0, 0, cw, ch);

    const scale = Math.min(cw / LOGICAL_W, ch / LOGICAL_H);
    const offX = (cw - LOGICAL_W * scale) / 2 + (shakeTimer > 0 ? (Math.random() - 0.5) * 6 : 0);
    const offY = (ch - LOGICAL_H * scale) / 2 + (shakeTimer > 0 ? (Math.random() - 0.5) * 6 : 0);

    ctx.save();
    ctx.translate(offX, offY);
    ctx.scale(scale, scale);

    // Arena Ground + Subtle Tiles
    ctx.fillStyle = battleState.biomeColor;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    ctx.strokeStyle = "rgba(255,255,255,0.045)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= LOGICAL_W; x += 35) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, LOGICAL_H); ctx.stroke(); }
    for (let y = 0; y <= LOGICAL_H; y += 35) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(LOGICAL_W, y); ctx.stroke(); }

    // High Ground Cliffs
    HIGH_GROUND_ZONES.forEach(r => {
      ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
      ctx.beginPath(); ctx.roundRect(r.x + 3, r.y + 5, r.w, r.h, 10); ctx.fill();
      ctx.fillStyle = "rgba(56, 189, 248, 0.22)";
      ctx.strokeStyle = "rgba(125, 211, 252, 0.78)";
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#e0f2fe";
      ctx.font = "700 9px Vazirmatn, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(r.label, r.x + r.w / 2, r.y + 14);
      ctx.fillText("🏹+۴۰٪", r.x + r.w / 2, r.y + 26);
    });

    // Flank Corridors
    FLANK_ZONES.forEach(r => {
      ctx.fillStyle = "rgba(251, 191, 36, 0.14)";
      ctx.strokeStyle = "rgba(251, 191, 36, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 10); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#fde68a";
      ctx.font = "700 9px Vazirmatn, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(r.label, r.x + r.w / 2, r.y + 14);
      ctx.fillText("🐎+۴۵٪", r.x + r.w / 2, r.y + 26);
    });

    // Frontline Deploy Zone
    ctx.fillStyle = "rgba(52, 211, 153, 0.11)";
    ctx.strokeStyle = "rgba(52, 211, 153, 0.5)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.roundRect(14, 292, LOGICAL_W - 28, LOGICAL_H - 306, 12); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(167, 243, 208, 0.8)";
    ctx.font = "700 10px Vazirmatn, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("محل استقرار نیروها — لمس کن", LOGICAL_W / 2, LOGICAL_H - 22);

    // Scorched Craters
    battleState.craters.forEach(c => {
      ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
      ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.fill();
    });

    // Enemy Structures (2.5D Shaded)
    battleState.structures.forEach(s => {
      if (s.hp <= 0) return;
      if (s.type === "wall") {
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(s.x - 14, s.y - 6, 32, 20);
        ctx.fillStyle = s.hitFlash > 0 ? "#fca5a5" : "#78716c";
        ctx.strokeStyle = "#d6d3d1";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(s.x - 16, s.y - 10, 32, 20, 4); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.beginPath(); ctx.roundRect(s.x - s.size * 0.5 + 3, s.y - s.size * 0.45 + 5, s.size * 1.05, s.size * 1.05, 8); ctx.fill();
        ctx.fillStyle = s.hitFlash > 0 ? "#fca5a5" : s.type === "townhall" ? "#b91c1c" : s.type === "mortar" ? "#7c2d12" : s.type === "tower" ? "#334155" : "#a16207";
        ctx.strokeStyle = "#ffe17d";
        ctx.lineWidth = s.type === "townhall" ? 2.5 : 1.5;
        ctx.beginPath(); ctx.roundRect(s.x - s.size * 0.55, s.y - s.size * 0.55, s.size * 1.1, s.size * 1.1, 8); ctx.fill(); ctx.stroke();

        const ico = s.type === "townhall" ? "🏰" : s.type === "tower" ? "🗼" : s.type === "mortar" ? "💣" : s.type === "gold" ? "🪙" : "🔮";
        ctx.font = `${Math.round(s.size * 0.72)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ico, s.x, s.y);
      }

      if (s.hp < s.maxHp) {
        const bw = s.type === "wall" ? 26 : 34;
        ctx.fillStyle = "rgba(0,0,0,0.68)";
        ctx.fillRect(s.x - bw / 2, s.y - s.size * 0.75 - 5, bw, 4);
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(s.x - bw / 2, s.y - s.size * 0.75 - 5, bw * (s.hp / s.maxHp), 4);
      }
    });

    // Enemy Garrison
    battleState.enemyUnits.forEach(en => {
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath(); ctx.ellipse(en.x, en.y + 8, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = en.hitFlash > 0 ? "#fff" : "#e11d48";
      ctx.strokeStyle = "#fda4af";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(en.x, en.y, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("⚔", en.x, en.y);

      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(en.x - 14, en.y - 17, 28, 3.5);
      ctx.fillStyle = "#fb7185";
      ctx.fillRect(en.x - 14, en.y - 17, 28 * Math.max(0, en.hp / en.maxHp), 3.5);
    });

    // Ally Units + Hero Arad
    battleState.allyUnits.forEach(u => {
      const r = u.type === "hero" ? 13 : u.type === "catapult" ? 12 : 9;
      if (battleState.rageTimer > 0) {
        ctx.strokeStyle = "rgba(250, 204, 21, 0.75)";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(u.x, u.y, r + 4, 0, Math.PI * 2); ctx.stroke();
      }
      if (direct.active && direct.blocking && u.id === "hero_arad") {
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(u.x, u.y, r + 6, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath(); ctx.ellipse(u.x, u.y + r * 0.75, r, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = u.hitFlash > 0 ? "#fff" : u.color;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(u.x, u.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      const sym = u.type === "hero" ? "👑" : u.type === "archer" ? "🏹" : u.type === "cavalry" ? "🐎" : u.type === "catapult" ? "🪨" : "🛡️";
      ctx.font = `${u.type === "hero" ? 13 : 10}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sym, u.x, u.y);

      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(u.x - 14, u.y - r - 6, 28, 3.8);
      ctx.fillStyle = u.id === "hero_arad" ? "#fbbf24" : "#34d399";
      ctx.fillRect(u.x - 14, u.y - r - 6, 28 * Math.max(0, u.hp / u.maxHp), 3.8);
    });

    // Projectiles
    battleState.projectiles.forEach(p => {
      ctx.fillStyle = p.kind === "energy" ? "#38bdf8" : p.kind === "boulder" ? "#fdba74" : p.kind === "fireball" ? "#f97316" : p.fromAlly ? "#6ee7b7" : "#fca5a5";
      ctx.beginPath(); ctx.arc(p.x, p.y, p.kind === "arrow" ? 3 : 6, 0, Math.PI * 2); ctx.fill();
    });

    // Effects
    battleState.effects.forEach(ef => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, ef.life * 2));
      if (ef.type === "ring") {
        ctx.strokeStyle = ef.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(ef.x, ef.y, ef.r * (1.2 - ef.life * 0.5), 0, Math.PI * 2); ctx.stroke();
      } else if (ef.type === "slashArc") {
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.r, ef.angle - 1.1, ef.angle + 1.1);
        ctx.stroke();
      } else if (ef.type === "spark") {
        ctx.fillStyle = ef.color;
        ctx.beginPath(); ctx.arc(ef.x, ef.y, 6, 0, Math.PI * 2); ctx.fill();
      } else if (ef.type === "float" || ef.type === "warn") {
        ctx.fillStyle = ef.type === "warn" ? "#fca5a5" : ef.color;
        ctx.font = "800 12px Vazirmatn, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(ef.text, ef.x, ef.y - (1 - ef.life) * 18);
      }
      ctx.restore();
    });

    ctx.restore();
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
        <span class="t-name">آراد (جان ۱۰۰)</span>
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

    const arad = battleState.allyUnits.find(u => u.id === "hero_arad");
    const aradHp = arad ? Math.max(0, Math.ceil(arad.hp)) : (battleState.aradAvailable ? 100 : 0);
    const hpPill = document.getElementById("battle-arad-hp");
    if (hpPill) hpPill.textContent = `❤️ ${aradHp.toLocaleString("fa-IR")}/۱۰۰`;

    if (direct.active && arad) {
      document.getElementById("fps-hp-fill").style.width = `${Math.max(0, aradHp)}%`;
      document.getElementById("fps-hp-text").textContent = `${aradHp.toLocaleString("fa-IR")}/۱۰۰`;
    }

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

    const skillBtn = document.getElementById("btn-hero-skill");
    if (skillBtn && battleState.aradDeployed) {
      skillBtn.disabled = !arad || battleState.aradSkillCd > 0;
      skillBtn.querySelector("span").textContent =
        !arad ? "قهرمان کشته شد" :
        battleState.aradSkillCd > 0 ? `⚡ شارژ (${Math.ceil(battleState.aradSkillCd)})` : "⚡ موج فرمانروا";
    }
  }

  function setupJoystick() {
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
      direct.joyX = dx / maxR;
      direct.joyY = dy / maxR;
    }

    joy.addEventListener("pointerdown", e => {
      if (!window.AradEmpire.State.get() || window.AradEmpire.State.get().graphicsMode !== "2d") return;
      e.stopPropagation();
      activeId = e.pointerId;
      joy.setPointerCapture(e.pointerId);
      upd(e.clientX, e.clientY);
    });
    joy.addEventListener("pointermove", e => { if (activeId === e.pointerId) upd(e.clientX, e.clientY); });
    const end = e => {
      if (activeId !== e.pointerId) return;
      activeId = null;
      knob.style.transform = "translate(0, 0)";
      direct.joyX = 0;
      direct.joyY = 0;
    };
    joy.addEventListener("pointerup", end);
    joy.addEventListener("pointercancel", end);
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    stepBattle(dt);
    renderBattle(dt);
    if (battleState && !battleState.finished) {
      animId = requestAnimationFrame(loop);
    } else {
      animId = null;
    }
  }

  function init() {
    mount = document.getElementById("battle-3d-mount");
    if (!mount) return;
    canvas = document.createElement("canvas");
    canvas.style.display = "none";
    mount.appendChild(canvas);
    ctx = canvas.getContext("2d");

    setupJoystick();
    canvas.addEventListener("pointerdown", e => handleCanvasTap(e.clientX, e.clientY));
    window.addEventListener("keydown", e => {
      if (!window.AradEmpire.State.get() || window.AradEmpire.State.get().graphicsMode !== "2d") return;
      keys[e.code] = true;
      if (direct.active && e.code === "Space") doFpsSlash();
    });
    window.addEventListener("keyup", e => { keys[e.code] = false; });
    window.addEventListener("resize", resize);
  }

  function setVisible(vis) {
    if (canvas) canvas.style.display = vis ? "block" : "none";
    if (!vis && animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
  }

  window.AradEmpire.Battle2D = {
    init,
    start,
    setVisible,
    toggleFirstPerson,
    doFpsSlash,
    doFpsBlast,
    setBlocking(b) { direct.blocking = b; },
    triggerHeroSkill,
    toggleSpeed() {
      if (!battleState) return 1;
      battleState.speedMult = battleState.speedMult === 1 ? 2 : 1;
      return battleState.speedMult;
    },
    retreat() { finishBattle(true, false); }
  };
})();
