(function () {
  window.AradEmpire = window.AradEmpire || {};
  const SAVE_KEY = "arad_empire_save_v2";
  const OLD_SAVE_KEY = "arad_empire_save_v1";

  function defaultStarterLayout() {
    return [
      { uid: "b_th", type: "townhall", gx: 0, gz: 0, level: 1, pending: 0, rot: 0 },
      { uid: "b_gm1", type: "goldmine", gx: -2, gz: -1, level: 1, pending: 380, rot: 0 },
      { uid: "b_ew1", type: "elixirwell", gx: 2, gz: -1, level: 1, pending: 300, rot: 0 },
      { uid: "b_camp1", type: "armycamp", gx: 2, gz: 2, level: 1, pending: 0, rot: 0 },
      { uid: "b_cafe1", type: "cafe", gx: -2, gz: 2, level: 1, pending: 25, rot: 0 },
      { uid: "b_bar1", type: "barracks", gx: -2, gz: -3, level: 1, pending: 0, rot: 0 },
      { uid: "b_mkt1", type: "market", gx: 0, gz: 3, level: 1, pending: 0, rot: 0 },
      { uid: "b_twr1", type: "archertower", gx: 0, gz: -3, level: 1, pending: 0, rot: 0 },
      { uid: "b_w1", type: "wall", gx: -1, gz: -3, level: 1, pending: 0, rot: 0 },
      { uid: "b_w2", type: "wall", gx: 1, gz: -3, level: 1, pending: 0, rot: 0 },
      { uid: "b_w3", type: "wall", gx: -3, gz: 0, level: 1, pending: 0, rot: 1 },
      { uid: "b_w4", type: "wall", gx: 3, gz: 0, level: 1, pending: 0, rot: 1 }
    ];
  }

  function createFreshState(capitalId, graphicsMode) {
    const now = Date.now();
    return {
      version: 2,
      graphicsMode: graphicsMode || "2d",
      createdAt: now,
      lastTickAt: now,
      capitalId: capitalId || "ariana",
      gold: 3200,
      elixir: 2200,
      energy: 100,
      troopBuffLevel: 0,
      territoryTier: 1,
      morale: 88,
      taxLevel: "balanced",
      alignment: 10,
      xp: 0,
      activeCompanionId: null,
      aradArmorLevel: 1,
      aradWeaponLevel: 1,
      placedBuildings: defaultStarterLayout(),
      troops: {
        infantry: 6,
        archer: 5,
        cavalry: 4,
        catapult: 2
      },
      commandersUnlocked: {
        arad: true,
        messenger_soldier: true,
        defeated_king: false,
        northern_commander: false,
        desert_commander: false,
        shadow_commander: false,
        fire_commander: false
      },
      diplomacy: {
        ch1_king: "enemy",
        ch2_north: "enemy",
        ch3_desert: "enemy",
        ch4_shadow: "enemy",
        ch5_fire: "enemy"
      },
      campaignStars: {
        ch1_king: 0,
        ch2_north: 0,
        ch3_desert: 0,
        ch4_shadow: 0,
        ch5_fire: 0
      },
      storyDecisions: [],
      dispatches: [
        {
          id: "init_1",
          title: "گزارش پیک: بخش مدیریت و قلمرو سه‌بعدی آماده است!",
          text: "درود فرمانده آراد! از داشبورد مدیریت امپراتوری می‌توانی سپاه، مالیات، گسترش قلمرو، کافه و کمپ را کنترل کنی و با ورود به قلمرو سه‌بعدی، دیوارها را بچرخانی و مستقیماً وارد داخل کافه، کمپ و قلعه شوی!",
          timeStr: "آغاز فرمانروایی",
          unread: true
        }
      ]
    };
  }

  let state = null;

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        state = JSON.parse(raw);
        ensureDefaults();
        return state;
      }
      const oldRaw = localStorage.getItem(OLD_SAVE_KEY);
      if (oldRaw) {
        const old = JSON.parse(oldRaw);
        const fresh = createFreshState(old.capitalId || "ariana");
        fresh.gold = Math.max(fresh.gold, old.gold || 0);
        fresh.elixir = Math.max(fresh.elixir, old.elixir || 0);
        fresh.alignment = old.alignment ?? 10;
        fresh.troops = old.troops || fresh.troops;
        fresh.commandersUnlocked = old.commandersUnlocked || fresh.commandersUnlocked;
        fresh.diplomacy = old.diplomacy || fresh.diplomacy;
        fresh.campaignStars = old.campaignStars || fresh.campaignStars;
        fresh.storyDecisions = old.storyDecisions || [];
        state = fresh;
        save();
        return state;
      }
    } catch (e) {}
    return null;
  }

  function ensureDefaults() {
    if (!state) return;
    if (!Array.isArray(state.placedBuildings) || state.placedBuildings.length === 0) {
      state.placedBuildings = defaultStarterLayout();
    }
    state.placedBuildings.forEach(b => {
      if (typeof b.rot !== "number") b.rot = 0;
    });
    if (typeof state.energy !== "number") state.energy = 100;
    if (typeof state.troopBuffLevel !== "number") state.troopBuffLevel = 0;
    if (typeof state.territoryTier !== "number") state.territoryTier = 1;
    if (!state.graphicsMode) state.graphicsMode = "2d";
  }

  function save() {
    if (!state) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function get() {
    return state;
  }

  function initNew(capitalId, graphicsMode) {
    state = createFreshState(capitalId, graphicsMode);
    save();
    return state;
  }

  function getCapitalDef() {
    const D = window.AradEmpire.Data;
    return D.CAPITALS.find(c => c.id === state.capitalId) || D.CAPITALS[0];
  }

  function getBuildingsByType(type) {
    if (!state) return [];
    return state.placedBuildings.filter(b => b.type === type);
  }

  function getTownHallLevel() {
    const th = getBuildingsByType("townhall")[0];
    return th ? th.level : 1;
  }

  function getMaxEnergy() {
    const shrines = getBuildingsByType("energyshrine");
    const extra = shrines.reduce((s, b) => s + b.level * 25, 0);
    return 100 + extra + (getTownHallLevel() - 1) * 15;
  }

  function getTroopBuffMultiplier() {
    const cafes = getBuildingsByType("cafe");
    const cafePassive = cafes.reduce((s, b) => s + b.level * 0.05, 0);
    return 1 + (state.troopBuffLevel * 0.08) + cafePassive;
  }

  function getConqueredCount() {
    if (!state) return 0;
    return Object.values(state.campaignStars).filter(s => s >= 1).length;
  }

  // Every expansion tier + every conquered campaign chapter physically enlarges the 3D grid!
  function getTerritoryHalfSize() {
    const D = window.AradEmpire.Data;
    const t = D.TERRITORY_TIERS.find(x => x.tier === state.territoryTier) || D.TERRITORY_TIERS[0];
    const conqueredRings = getConqueredCount();
    return 4 + t.extraHalf + conqueredRings;
  }

  function getTerritoryGridDim() {
    return getTerritoryHalfSize() * 2 + 1;
  }

  function getTerritoryAreaHectares() {
    const D = window.AradEmpire.Data;
    const t = D.TERRITORY_TIERS.find(x => x.tier === state.territoryTier) || D.TERRITORY_TIERS[0];
    let conqueredBonus = 0;
    D.CAMPAIGNS.forEach(c => {
      if ((state.campaignStars[c.id] || 0) >= 1) conqueredBonus += c.areaReward || 0;
    });
    return t.area + conqueredBonus;
  }

  function getDefenseScore() {
    let score = 0;
    state.placedBuildings.forEach(b => {
      if (b.type === "archertower") score += 15 * b.level;
      else if (b.type === "cannon") score += 22 * b.level;
      else if (b.type === "wall") score += 5 * b.level;
    });
    return score;
  }

  function getArmyCapacitySoldiers() {
    const camps = getBuildingsByType("armycamp");
    const campBonus = camps.reduce((s, c) => s + (c.level * 3500), 0);
    const thLvl = getTownHallLevel();
    return 3500 + campBonus + (thLvl - 1) * 1500;
  }

  function getTotalSoldiers() {
    const T = window.AradEmpire.Data.TROOP_DEFS;
    return (
      state.troops.infantry * T.infantry.soldiersPerUnit +
      state.troops.archer * T.archer.soldiersPerUnit +
      state.troops.cavalry * T.cavalry.soldiersPerUnit +
      state.troops.catapult * T.catapult.soldiersPerUnit
    );
  }

  function getAradTitle() {
    const th = getTownHallLevel();
    const al = state.alignment;
    if (al >= 35) return th >= 4 ? "سلطان دادگر آریانا" : "سردار عادل و محبوب";
    if (al <= -35) return th >= 4 ? "امپراتور آهنین بی‌رحم" : "فرمانده جبار و خوف‌انگیز";
    if (th >= 4) return "شاهنشاه مقتدر آریانا";
    if (th >= 2) return "سردار بزرگ دژ";
    return "فرمانده جوان آراد";
  }

  function getAlignmentBadge() {
    if (state.alignment >= 25) return { text: "⚖️ فرمانروای عادل", mode: "just" };
    if (state.alignment <= -25) return { text: "🔥 فرمانروای بی‌رحم", mode: "ruthless" };
    return { text: "⚔️ سردار متعادل", mode: "neutral" };
  }

  function getArmorName() {
    const tier = window.AradEmpire.Data.ARMOR_TIERS[state.aradArmorLevel - 1];
    if (!tier) return "";
    if (state.alignment >= 25 && tier.nameJust) return tier.nameJust;
    if (state.alignment <= -25 && tier.nameRuthless) return tier.nameRuthless;
    return tier.name;
  }

  function getWeaponName() {
    const tier = window.AradEmpire.Data.WEAPON_TIERS[state.aradWeaponLevel - 1];
    if (!tier) return "";
    if (state.alignment >= 25 && tier.nameJust) return tier.nameJust;
    if (state.alignment <= -25 && tier.nameRuthless) return tier.nameRuthless;
    return tier.name;
  }

  function isTileOccupied(gx, gz, ignoreUid) {
    if (!state) return false;
    return state.placedBuildings.some(b => {
      if (b.uid === ignoreUid) return false;
      if (b.type === "townhall") {
        return Math.abs(b.gx - gx) <= 1 && Math.abs(b.gz - gz) <= 1;
      }
      return b.gx === gx && b.gz === gz;
    });
  }

  function canPlaceAt(type, gx, gz, ignoreUid) {
    const half = getTerritoryHalfSize();
    if (Math.abs(gx) > half || Math.abs(gz) > half) return false;
    if (type === "townhall") {
      return !state.placedBuildings.some(b => b.uid !== ignoreUid && Math.abs(b.gx - gx) <= 1 && Math.abs(b.gz - gz) <= 1);
    }
    return !isTileOccupied(gx, gz, ignoreUid);
  }

  function tickEconomy() {
    if (!state) return false;
    const now = Date.now();
    const dtMin = Math.min(20, Math.max(0, (now - state.lastTickAt) / 60000));
    if (dtMin < 0.03) return false;
    state.lastTickAt = now;

    const D = window.AradEmpire.Data;
    const cap = getCapitalDef();
    const taxMult = state.taxLevel === "heavy" ? 1.55 : state.taxLevel === "low" ? 0.65 : 1.0;

    state.placedBuildings.forEach(b => {
      if (b.type === "goldmine") {
        const gain = dtMin * D.BUILDING_DEFS.goldmine.prodPerMin * (1 + (b.level - 1) * 0.45) * cap.mods.goldRate;
        const maxC = D.BUILDING_DEFS.goldmine.cap * b.level;
        b.pending = Math.min(maxC, Math.floor((b.pending || 0) + gain));
      } else if (b.type === "elixirwell") {
        const gain = dtMin * D.BUILDING_DEFS.elixirwell.prodPerMin * (1 + (b.level - 1) * 0.45);
        const maxC = D.BUILDING_DEFS.elixirwell.cap * b.level;
        b.pending = Math.min(maxC, Math.floor((b.pending || 0) + gain));
      } else if (b.type === "cafe") {
        const eGain = dtMin * D.BUILDING_DEFS.cafe.prodEnergyPerMin * b.level;
        b.pending = Math.min(60 * b.level, Math.floor((b.pending || 0) + eGain));
      }
    });

    const mkts = getBuildingsByType("market");
    const mktPower = mkts.reduce((s, m) => s + m.level, 0);
    if (mktPower > 0) {
      state.gold += Math.floor(dtMin * 95 * mktPower * taxMult * cap.mods.taxRate);
    }

    const shrines = getBuildingsByType("energyshrine");
    const energyPerMin = 12 + shrines.reduce((s, sh) => s + sh.level * 18, 0);
    state.energy = Math.min(getMaxEnergy(), Math.round(state.energy + dtMin * energyPerMin));

    if (state.diplomacy.ch1_king === "ally") {
      state.gold += Math.floor(dtMin * 45);
    }

    if (state.taxLevel === "heavy") {
      state.morale = Math.max(25, Math.round(state.morale - dtMin * 2.0));
    } else if (state.taxLevel === "low") {
      state.morale = Math.min(100, Math.round(state.morale + dtMin * 2.4));
    }

    save();
    return true;
  }

  function addDispatch(title, text, showPopup) {
    if (!state) return;
    const d = new Date();
    const timeStr = d.toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" });
    const item = {
      id: "msg_" + Date.now() + "_" + Math.floor(Math.random() * 999),
      title,
      text,
      timeStr,
      unread: true
    };
    state.dispatches.unshift(item);
    if (state.dispatches.length > 25) state.dispatches.pop();
    save();
    if (showPopup && window.AradEmpire.UI) {
      window.AradEmpire.UI.showHeraldPopup(item);
    }
  }

  window.AradEmpire.State = {
    load,
    save,
    get,
    initNew,
    getCapitalDef,
    getBuildingsByType,
    getTownHallLevel,
    getMaxEnergy,
    getTroopBuffMultiplier,
    getConqueredCount,
    getTerritoryHalfSize,
    getTerritoryGridDim,
    getTerritoryAreaHectares,
    getDefenseScore,
    getArmyCapacitySoldiers,
    getTotalSoldiers,
    getAradTitle,
    getAlignmentBadge,
    getArmorName,
    getWeaponName,
    canPlaceAt,
    tickEconomy,
    addDispatch,
    hasSave() { return Boolean(load()); }
  };
})();
