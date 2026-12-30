(function () {
  window.AradEmpire = window.AradEmpire || {};

  let selectedCapital = "ariana";
  let currentTab = "manage";
  let lastCampaignResult = null;

  function showScreen(id) {
    document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
    const el = document.getElementById(id);
    if (el) el.classList.add("active");
    if (id === "screen-game") {
      switchTab("manage");
    } else {
      window.AradEmpire.Village.stop();
    }
  }

  function refreshSplash() {
    const S = window.AradEmpire.State;
    const saved = S.load();
    const contBtn = document.getElementById("btn-continue-game");
    const sumEl = document.getElementById("continue-summary");
    if (saved) {
      contBtn.classList.remove("hidden");
      const cap = S.getCapitalDef();
      sumEl.textContent = `${cap.name} • دژ ${S.getTownHallLevel()} • ${S.getTotalSoldiers().toLocaleString("fa-IR")} سرباز • ${S.getTerritoryAreaHectares().toLocaleString("fa-IR")} هکتار`;
    } else {
      contBtn.classList.add("hidden");
    }
  }

  function renderCapitalSelection() {
    const D = window.AradEmpire.Data;
    const wrap = document.getElementById("capital-cards");
    wrap.innerHTML = D.CAPITALS.map(c => `
      <div class="capital-card ${selectedCapital === c.id ? "selected" : ""}" data-cap="${c.id}">
        <div class="capital-card-top">
          <div class="capital-card-title"><span>${c.icon}</span><span>${c.name}</span></div>
          <span class="capital-biome-tag">${c.biome}</span>
        </div>
        <p>${c.desc}</p>
        <div class="capital-perks">
          ${c.perks.map(p => `<span class="perk-chip">${p}</span>`).join("")}
        </div>
      </div>
    `).join("");

    wrap.querySelectorAll(".capital-card").forEach(card => {
      card.addEventListener("click", () => {
        selectedCapital = card.dataset.cap;
        window.AradEmpire.Audio.click();
        renderCapitalSelection();
      });
    });

    document.getElementById("btn-confirm-capital").disabled = !selectedCapital;
  }

  function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tab));
    document.querySelectorAll(".tab-pane").forEach(p => p.classList.toggle("active", p.id === `tab-${tab}`));
    if (tab === "village") {
      window.AradEmpire.Village.start();
      window.AradEmpire.Village.resize();
    } else {
      window.AradEmpire.Village.stop();
    }
    if (tab === "story") markAllDispatchesRead();
    refreshAll();
  }

  function markAllDispatchesRead() {
    const S = window.AradEmpire.State;
    const st = S.get();
    if (!st) return;
    st.dispatches.forEach(d => { d.unread = false; });
    S.save();
    updateUnreadIndicators();
  }

  function updateUnreadIndicators() {
    const st = window.AradEmpire.State.get();
    if (!st) return;
    const hasUnread = st.dispatches.some(d => d.unread);
    document.getElementById("herald-unread-dot").classList.toggle("hidden", !hasUnread);
    document.getElementById("nav-story-badge").classList.toggle("hidden", !hasUnread);
  }

  function refreshHUD() {
    const S = window.AradEmpire.State;
    const st = S.get();
    if (!st) return;

    const dim = S.getTerritoryGridDim();
    const is2d = st.graphicsMode !== "3d";
    document.getElementById("hud-gold").textContent = Math.floor(st.gold).toLocaleString("fa-IR");
    document.getElementById("hud-elixir").textContent = Math.floor(st.elixir).toLocaleString("fa-IR");
    document.getElementById("hud-energy").textContent = `${Math.round(st.energy).toLocaleString("fa-IR")}/${S.getMaxEnergy().toLocaleString("fa-IR")}`;

    document.getElementById("hud-arad-title").textContent = S.getAradTitle();
    document.getElementById("hud-townhall-lvl").textContent = `دژ ${S.getTownHallLevel()}`;
    document.getElementById("hud-alignment-label").textContent = S.getAlignmentBadge().text;
    document.getElementById("hud-territory-area").textContent = `🌍 ${S.getTerritoryAreaHectares().toLocaleString("fa-IR")} هکتار`;

    const modeBtn = document.getElementById("btn-hud-mode-switch");
    if (modeBtn) modeBtn.textContent = is2d ? "🌟 ۲D" : "🧪 ۳D بتا";
    const navVil = document.getElementById("nav-village-label");
    if (navVil) navVil.textContent = is2d ? "قلمرو ۲D" : "قلمرو ۳D";
    const vBadge = document.getElementById("village-mode-badge");
    if (vBadge) {
      vBadge.innerHTML = `${is2d ? "🌟 نمای کلشی ۲بعدی (پیشنهادی)" : "🧪 نمای سه‌بعدی (بتا)"} • زمین <b id="village-grid-dim">${dim.toLocaleString("fa-IR")}×${dim.toLocaleString("fa-IR")}</b>`;
    }
    const goBtn = document.getElementById("btn-go-3d-kingdom");
    if (goBtn) {
      goBtn.querySelector("span").textContent = is2d
        ? "🏰 ورود به قلمرو دو بعدی (پیشنهادی • ساخت و پیاده‌روی)"
        : "🏰 ورود به قلمرو سه‌بعدی (بتا • ساخت و پیاده‌روی)";
    }

    const total = S.getTotalSoldiers();
    const buffPct = Math.round((S.getTroopBuffMultiplier() - 1) * 100);
    document.getElementById("war-army-power").textContent = `${total.toLocaleString("fa-IR")} سرباز (+${buffPct.toLocaleString("fa-IR")}٪ تقویت)`;

    updateCollectAllBtn();
    updateUnreadIndicators();
  }

  function renderManageTab() {
    const S = window.AradEmpire.State;
    const st = S.get();
    if (!st) return;
    const capDef = S.getCapitalDef();
    const dim = S.getTerritoryGridDim();
    const total = S.getTotalSoldiers();
    const cap = S.getArmyCapacitySoldiers();
    const buffPct = Math.round((S.getTroopBuffMultiplier() - 1) * 100);
    const totalBatts = Object.values(st.troops).reduce((a, b) => a + b, 0);

    document.getElementById("manage-capital-badge").textContent = `${capDef.icon} پایتخت: ${capDef.name}`;
    document.getElementById("mgr-army").textContent = `${total.toLocaleString("fa-IR")} / ${cap.toLocaleString("fa-IR")}`;
    document.getElementById("mgr-buff").textContent = `+${buffPct.toLocaleString("fa-IR")}٪`;
    document.getElementById("mgr-defense").textContent = S.getDefenseScore().toLocaleString("fa-IR");
    document.getElementById("mgr-morale").textContent = `${Math.round(st.morale).toLocaleString("fa-IR")}٪`;
    document.getElementById("mgr-grid").textContent = `${dim.toLocaleString("fa-IR")}×${dim.toLocaleString("fa-IR")}`;
    document.getElementById("mgr-energy-badge").textContent = `⚡ ${Math.round(st.energy)}/${S.getMaxEnergy()}`;
    document.getElementById("mgr-troop-summary").textContent = `${totalBatts.toLocaleString("fa-IR")} گروه آماده`;
    document.getElementById("mgr-tax-label").textContent =
      st.taxLevel === "heavy" ? "مالیات سنگین" : st.taxLevel === "low" ? "مالیات کم" : "مالیات متعادل";
    document.getElementById("mgr-area-label").textContent = `${S.getTerritoryAreaHectares().toLocaleString("fa-IR")} هکتار (${dim}×${dim})`;

    const preview = document.getElementById("mgr-herald-preview");
    const lastMsg = st.dispatches[0];
    if (lastMsg) {
      preview.innerHTML = `
        <img src="assets/characters/messenger_soldier.jpg" alt="سرباز خبررسان" />
        <div>
          <h4>📯 آخرین گزارش پیک: ${lastMsg.title}</h4>
          <p>${lastMsg.text}</p>
        </div>
      `;
    }
  }

  function updateCollectAllBtn() {
    const st = window.AradEmpire.State.get();
    if (!st) return;
    const ready = st.placedBuildings.some(b => (b.pending || 0) >= 12);
    const btn = document.getElementById("btn-collect-all");
    if (btn) btn.classList.toggle("hidden", !ready);
  }

  function renderBuildingQuickCard(uid) {
    const box = document.getElementById("building-quick-card");
    if (!uid) {
      box.classList.add("hidden");
      return;
    }
    const D = window.AradEmpire.Data;
    const S = window.AradEmpire.State;
    const st = S.get();
    const b = st.placedBuildings.find(x => x.uid === uid);
    if (!b) { box.classList.add("hidden"); return; }

    const def = D.BUILDING_DEFS[b.type];
    const nextGold = Math.round(def.baseGold * Math.pow(1.65, b.level - 1));
    const nextElixir = Math.round(def.baseElixir * Math.pow(1.65, b.level - 1));
    const isMax = b.level >= def.maxLevel;

    let extraBtns = "";
    if (def.canVisit) {
      extraBtns += `<button class="bqc-btn visit" id="bqc-visit">🚪 ورود به داخل مکان</button>`;
    }
    if (b.type === "cafe" || b.type === "armycamp") {
      extraBtns += `<button class="bqc-btn secondary" id="bqc-cafe-camp">${b.type === "cafe" ? "☕ کافه و تقویت" : "⛺ کمپ و تقویت"}</button>`;
    } else if (b.type === "barracks") {
      extraBtns += `<button class="bqc-btn secondary" id="bqc-train">⚔️ تربیت سپاه</button>`;
    } else if (b.type === "market") {
      extraBtns += `<button class="bqc-btn secondary" id="bqc-tax">⚖️ مالیات</button>`;
    }

    box.innerHTML = `
      <div class="bqc-head">
        <span class="bqc-title">${def.icon} ${def.name} (سطح ${b.level})</span>
        <button class="modal-close-x" id="bqc-close">✕</button>
      </div>
      <p class="bqc-desc">${def.desc}<br><strong style="color:#8bf3ca;">کمک بنا: ${def.helpEffect}</strong></p>
      <div class="bqc-actions">
        <button class="bqc-btn" id="bqc-upgrade" ${isMax ? "disabled" : ""}>
          ${isMax ? "حداکثر سطح" : `ارتقا (${nextGold}🪙${nextElixir ? `+${nextElixir}🔮` : ""})`}
        </button>
        <button class="bqc-btn secondary" id="bqc-rotate">🔄 چرخش ۹۰°</button>
        <button class="bqc-btn secondary" id="bqc-move">📦 جابه‌جایی</button>
        ${extraBtns}
      </div>
    `;
    box.classList.remove("hidden");

    document.getElementById("bqc-close").addEventListener("click", () => box.classList.add("hidden"));
    document.getElementById("bqc-upgrade").addEventListener("click", () => upgradeBuilding(uid));
    document.getElementById("bqc-rotate").addEventListener("click", () => window.AradEmpire.Village.rotateBuilding(uid));
    document.getElementById("bqc-move").addEventListener("click", () => window.AradEmpire.Village.startMovePlacement(uid));

    const vis = document.getElementById("bqc-visit");
    if (vis) vis.addEventListener("click", () => window.AradEmpire.Village.enterWalkMode(uid, true));
    const cc = document.getElementById("bqc-cafe-camp");
    if (cc) cc.addEventListener("click", () => openCafeCampModal(b.type === "cafe" ? "cafe" : "camp"));
    const tr = document.getElementById("bqc-train");
    if (tr) tr.addEventListener("click", openTrainModal);
    const tx = document.getElementById("bqc-tax");
    if (tx) tx.addEventListener("click", openTaxModal);
  }

  function upgradeBuilding(uid) {
    const D = window.AradEmpire.Data;
    const S = window.AradEmpire.State;
    const st = S.get();
    const b = st.placedBuildings.find(x => x.uid === uid);
    if (!b) return;
    const def = D.BUILDING_DEFS[b.type];
    if (!def || b.level >= def.maxLevel) return;

    const thLvl = S.getTownHallLevel();
    if (b.type !== "townhall" && b.level >= thLvl + 1) {
      alert("ابتدا باید تالار فرمانروایی (قلعه مرکزی) را ارتقا دهی!");
      return;
    }

    const costG = Math.round(def.baseGold * Math.pow(1.65, b.level - 1));
    const costE = Math.round(def.baseElixir * Math.pow(1.65, b.level - 1));
    if (st.gold < costG || st.elixir < costE) {
      alert("طلا یا اکسیر کافی نداری! از معدن برداشت کن یا به دشمنان حمله ببر.");
      return;
    }

    st.gold -= costG;
    st.elixir -= costE;
    b.level++;
    st.xp += 80;
    S.save();
    window.AradEmpire.Audio.build();
    window.AradEmpire.Village.rebuildWorld();
    refreshAll();
    renderBuildingQuickCard(uid);
  }

  function openShopModal() {
    const D = window.AradEmpire.Data;
    const st = window.AradEmpire.State.get();
    document.getElementById("modal-panel-title").textContent = "🏗️ فروشگاه و ساخت‌وساز آزاد کلش (سه‌بعدی)";
    const body = document.getElementById("modal-panel-body");

    const list = Object.values(D.BUILDING_DEFS).filter(d => !d.unique);
    body.innerHTML = `
      <p class="panel-item-desc" style="color:#dbeafe;">هر بنایی را انتخاب کن تا روی نقشه سه‌بعدی در جای دلخواه (با قابلیت چرخش ۹۰°) بسازی:</p>
      ${list.map(def => {
        const builtCount = st.placedBuildings.filter(b => b.type === def.id).length;
        const canAfford = st.gold >= def.baseGold && st.elixir >= def.baseElixir;
        return `
          <div class="panel-item-card">
            <div class="panel-item-row">
              <h4>${def.icon} ${def.name} <small style="color:var(--text-muted);">(ساخته‌شده: ${builtCount})</small></h4>
              <button class="gear-upgrade-btn" data-place="${def.id}" ${!canAfford ? "disabled" : ""}>
                ساخت (${def.baseGold}🪙${def.baseElixir ? `+${def.baseElixir}🔮` : ""})
              </button>
            </div>
            <p class="panel-item-desc">${def.desc} <strong style="color:#8bf3ca;">(${def.helpEffect})</strong></p>
          </div>
        `;
      }).join("")}
    `;

    body.querySelectorAll("[data-place]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.getElementById("modal-panel").classList.add("hidden");
        if (currentTab !== "village") switchTab("village");
        window.AradEmpire.Village.startBuildPlacement(btn.dataset.place);
      });
    });

    document.getElementById("modal-panel").classList.remove("hidden");
  }

  function openCafeCampModal(focus) {
    const D = window.AradEmpire.Data;
    const S = window.AradEmpire.State;
    const st = S.get();
    const buffPct = Math.round((S.getTroopBuffMultiplier() - 1) * 100);
    const cafes = S.getBuildingsByType("cafe");
    const camps = S.getBuildingsByType("armycamp");

    document.getElementById("modal-panel-title").textContent =
      focus === "camp" ? "⛺ کمپ نظامی و رژه تقویت سپاه" : "☕ کافه قهرمانان، انرژی و تقویت افراد";
    const body = document.getElementById("modal-panel-body");

    body.innerHTML = `
      <div class="panel-item-card" style="border-color:rgba(56,189,248,0.5);">
        <div class="panel-item-row">
          <h4>⚡ انرژی فعلی: ${Math.round(st.energy)} / ${S.getMaxEnergy()}</h4>
          <strong>💪 تقویت کل ارتش: +${buffPct}٪</strong>
        </div>
        <p class="panel-item-desc">کافه و کمپ نظامی مستقیماً جان و قدرت سربازان را بالا می‌برند. همچنین می‌توانی واقعاً وارد فضای داخلی سه‌بعدی کافه یا کمپ شوی!</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${cafes[0] ? `<button class="bqc-btn visit" id="btn-walk-to-cafe">🚪 ورود به داخل کافه سه‌بعدی</button>` : ""}
          ${camps[0] ? `<button class="bqc-btn visit" id="btn-walk-to-camp">🚪 ورود به داخل کمپ سه‌بعدی</button>` : ""}
        </div>
      </div>
      ${D.CAFE_BOOSTS.map(b => {
        const canAfford = st.gold >= (b.costGold || 0) && st.elixir >= (b.costElixir || 0) && st.energy >= (b.energyCost || 0);
        const costParts = [];
        if (b.costGold) costParts.push(`${b.costGold}🪙`);
        if (b.costElixir) costParts.push(`${b.costElixir}🔮`);
        if (b.energyCost) costParts.push(`${b.energyCost}⚡`);
        return `
          <div class="panel-item-card">
            <div class="panel-item-row">
              <h4>${b.icon} ${b.name}</h4>
              <button class="gear-upgrade-btn" data-brew="${b.id}" ${!canAfford ? "disabled" : ""}>
                اجرا (${costParts.join(" + ")})
              </button>
            </div>
            <p class="panel-item-desc">${b.desc}</p>
          </div>
        `;
      }).join("")}
    `;

    const wCafe = document.getElementById("btn-walk-to-cafe");
    if (wCafe) wCafe.addEventListener("click", () => {
      document.getElementById("modal-panel").classList.add("hidden");
      if (currentTab !== "village") switchTab("village");
      window.AradEmpire.Village.enterWalkMode(cafes[0].uid, true);
    });
    const wCamp = document.getElementById("btn-walk-to-camp");
    if (wCamp) wCamp.addEventListener("click", () => {
      document.getElementById("modal-panel").classList.add("hidden");
      if (currentTab !== "village") switchTab("village");
      window.AradEmpire.Village.enterWalkMode(camps[0].uid, true);
    });

    body.querySelectorAll("[data-brew]").forEach(btn => {
      btn.addEventListener("click", () => {
        const brew = D.CAFE_BOOSTS.find(x => x.id === btn.dataset.brew);
        if (!brew) return;
        st.gold -= brew.costGold || 0;
        st.elixir -= brew.costElixir || 0;
        st.energy -= brew.energyCost || 0;
        st.energy = Math.min(S.getMaxEnergy(), st.energy + (brew.energyGain || 0));
        st.morale = Math.min(100, st.morale + (brew.moraleGain || 0));
        st.troopBuffLevel += brew.buffLevelGain || 0;
        S.save();
        window.AradEmpire.Audio.energy();
        refreshAll();
        openCafeCampModal(focus);
      });
    });

    document.getElementById("modal-panel").classList.remove("hidden");
  }

  function openExpandModal() {
    const D = window.AradEmpire.Data;
    const S = window.AradEmpire.State;
    const st = S.get();
    const dim = S.getTerritoryGridDim();
    const conquered = S.getConqueredCount();
    const nextTier = D.TERRITORY_TIERS.find(t => t.tier === st.territoryTier + 1);

    document.getElementById("modal-panel-title").textContent = "🌍 گسترش قلمرو امپراتوری";
    const body = document.getElementById("modal-panel-body");

    body.innerHTML = `
      <div class="panel-item-card">
        <div class="panel-item-row">
          <h4>ابعاد نقشه سه‌بعدی فعلی: ${dim}×${dim} خانه</h4>
          <strong>وسعت: ${S.getTerritoryAreaHectares().toLocaleString("fa-IR")} هکتار</strong>
        </div>
        <p class="panel-item-desc">هر چه قلمرو را بخری یا سرزمین‌های جدید را در جنگ فتح کنی (فعلاً ${conquered} از ۵ سرزمین فتح شده)، نقشه سه‌بعدی تو واقعاً حلقه به حلقه بزرگ‌تر می‌شود!</p>
      </div>
      ${nextTier ? `
        <div class="panel-item-card" style="border-color:rgba(56,189,248,0.55);">
          <div class="panel-item-row">
            <h4>گسترش جدید زمین: ${nextTier.label} (+۲ ردیف اطراف)</h4>
            <button class="gear-upgrade-btn" id="btn-do-expand" ${st.gold < nextTier.costGold ? "disabled" : ""}>
              خرید زمین (${nextTier.costGold.toLocaleString("fa-IR")} 🪙)
            </button>
          </div>
          <p class="panel-item-desc">مرزهای طلایی قلعه باز می‌شوند تا دیوارها، کمپ‌ها و کافه‌های بیشتری بسازی.</p>
        </div>
      ` : `<div class="panel-item-card"><p class="panel-item-desc" style="color:#8bf3ca;">👑 تمام خریدهای توسعه زمین کامل شده و با فتح بقیه کشورها باز هم بزرگ‌تر می‌شود!</p></div>`}
    `;

    const expBtn = document.getElementById("btn-do-expand");
    if (expBtn && nextTier) {
      expBtn.addEventListener("click", () => {
        if (st.gold < nextTier.costGold) return;
        st.gold -= nextTier.costGold;
        st.territoryTier = nextTier.tier;
        S.save();
        window.AradEmpire.Audio.horn();
        window.AradEmpire.Village.rebuildWorld();
        S.addDispatch(
          "گسترش مرزهای امپراتوری!",
          `فرمانده آراد! زمین‌های پیرامون قلعه آزاد شدند و ابعاد نقشه سه‌بعدی به ${S.getTerritoryGridDim()}×${S.getTerritoryGridDim()} افزایش یافت!`,
          false
        );
        refreshAll();
        openExpandModal();
      });
    }

    document.getElementById("modal-panel").classList.remove("hidden");
  }

  function openTrainModal() {
    const D = window.AradEmpire.Data;
    const S = window.AradEmpire.State;
    const st = S.get();
    const total = S.getTotalSoldiers();
    const cap = S.getArmyCapacitySoldiers();

    document.getElementById("modal-panel-title").textContent = `⚔️ پادگان و تربیت سپاه (${total.toLocaleString("fa-IR")} / ${cap.toLocaleString("fa-IR")})`;
    const body = document.getElementById("modal-panel-body");

    const cardsHtml = Object.values(D.TROOP_DEFS).map(t => {
      const count = st.troops[t.id] || 0;
      const soldiers = count * t.soldiersPerUnit;
      const canTrain = st.elixir >= t.costElixir && (total + t.soldiersPerUnit <= cap);
      return `
        <div class="panel-item-card">
          <div class="panel-item-row">
            <h4>${t.icon} ${t.name} • آماده: ${count} گروه (${soldiers.toLocaleString("fa-IR")} نفر)</h4>
            <button class="gear-upgrade-btn" data-train="${t.id}" ${!canTrain ? "disabled" : ""}>
              +۱ گروه (${t.costElixir} 🔮)
            </button>
          </div>
          <p class="panel-item-desc">${t.tactic}</p>
        </div>
      `;
    }).join("");

    body.innerHTML = `
      <button id="btn-train-balanced" class="btn-clash-gold" style="padding:10px;font-size:0.86rem;">
        ⚡ تکمیل سریع ترکیب متوازن سپاه تا سقف ظرفیت کمپ‌ها
      </button>
      ${cardsHtml}
    `;

    body.querySelectorAll("[data-train]").forEach(btn => {
      btn.addEventListener("click", () => {
        const tid = btn.dataset.train;
        const def = D.TROOP_DEFS[tid];
        if (st.elixir >= def.costElixir && S.getTotalSoldiers() + def.soldiersPerUnit <= S.getArmyCapacitySoldiers()) {
          st.elixir -= def.costElixir;
          st.troops[tid]++;
          S.save();
          window.AradEmpire.Audio.build();
          refreshAll();
          openTrainModal();
        }
      });
    });

    document.getElementById("btn-train-balanced").addEventListener("click", () => {
      const order = ["infantry", "archer", "cavalry", "catapult"];
      let added = 0;
      let guard = 0;
      while (guard < 40) {
        guard++;
        let trainedAny = false;
        for (const tid of order) {
          const def = D.TROOP_DEFS[tid];
          if (st.elixir >= def.costElixir && S.getTotalSoldiers() + def.soldiersPerUnit <= S.getArmyCapacitySoldiers()) {
            st.elixir -= def.costElixir;
            st.troops[tid]++;
            added++;
            trainedAny = true;
          }
        }
        if (!trainedAny) break;
      }
      if (added > 0) {
        S.save();
        window.AradEmpire.Audio.horn();
        refreshAll();
        openTrainModal();
      } else {
        alert("اکسیر کافی نیست یا ظرفیت کمپ‌ها پر شده است! کمپ نظامی جدید بساز.");
      }
    });

    document.getElementById("modal-panel").classList.remove("hidden");
  }

  function openTaxModal() {
    const S = window.AradEmpire.State;
    const st = S.get();
    document.getElementById("modal-panel-title").textContent = "⚖️ دیوان مالیات و اقتصاد امپراتوری";
    const body = document.getElementById("modal-panel-body");

    const taxModes = [
      { id: "low", title: "مالیات کم", sub: "۰٫۶۵× درآمد • +رضایت", icon: "🌿" },
      { id: "balanced", title: "مالیات متعادل", sub: "۱٫۰× درآمد • پایدار", icon: "⚖️" },
      { id: "heavy", title: "مالیات سنگین", sub: "۱٫۵۵× درآمد • -رضایت", icon: "💰" }
    ];

    const mktPower = Math.max(1, S.getBuildingsByType("market").reduce((s, m) => s + m.level, 0));

    body.innerHTML = `
      <div class="panel-item-card">
        <div class="panel-item-row">
          <h4>وضعیت خزانه و رضایت مردم</h4>
          <strong>👑 ${Math.round(st.morale)}٪</strong>
        </div>
        <p class="panel-item-desc">مالیات را تنظیم کن تا خزانه برای ساخت‌وساز آزاد و گسترش قلمرو همیشه پر باشد.</p>
      </div>
      <div class="tax-options-grid">
        ${taxModes.map(m => `
          <button class="tax-option-btn ${st.taxLevel === m.id ? "active" : ""}" data-tax="${m.id}">
            <span style="font-size:1.3rem">${m.icon}</span>
            <strong>${m.title}</strong>
            <small style="color:var(--text-muted);font-size:0.68rem;">${m.sub}</small>
          </button>
        `).join("")}
      </div>
      <div class="panel-item-card">
        <div class="panel-item-row">
          <h4>جمع‌آوری فوری خراج و مالیات بازار</h4>
          <button class="gear-upgrade-btn" id="btn-collect-tax-now">دریافت فوری</button>
        </div>
        <p class="panel-item-desc">توان بازارهای فعال: ${mktPower} سطح</p>
      </div>
    `;

    body.querySelectorAll("[data-tax]").forEach(btn => {
      btn.addEventListener("click", () => {
        st.taxLevel = btn.dataset.tax;
        if (st.taxLevel === "low") st.alignment = Math.min(100, st.alignment + 3);
        if (st.taxLevel === "heavy") st.alignment = Math.max(-100, st.alignment - 3);
        S.save();
        window.AradEmpire.Audio.click();
        refreshAll();
        openTaxModal();
      });
    });

    document.getElementById("btn-collect-tax-now").addEventListener("click", () => {
      const mult = st.taxLevel === "heavy" ? 1.5 : st.taxLevel === "low" ? 0.65 : 1.0;
      const gain = Math.round(280 * mktPower * mult * S.getCapitalDef().mods.taxRate);
      st.gold += gain;
      if (st.taxLevel === "heavy") st.morale = Math.max(25, st.morale - 6);
      else st.morale = Math.min(100, st.morale + 2);
      S.save();
      window.AradEmpire.Audio.coin();
      refreshAll();
      openTaxModal();
    });

    document.getElementById("modal-panel").classList.remove("hidden");
  }

  function renderWarTab() {
    const D = window.AradEmpire.Data;
    const S = window.AradEmpire.State;
    const st = S.get();
    const list = document.getElementById("campaign-list");

    list.innerHTML = D.CAMPAIGNS.map((c, idx) => {
      const cmd = D.COMMANDER_DEFS.find(x => x.id === c.commanderId);
      const stars = st.campaignStars[c.id] || 0;
      const dip = st.diplomacy[c.id] || "enemy";
      const prevCleared = idx === 0 || (st.campaignStars[D.CAMPAIGNS[idx - 1].id] || 0) >= 1;

      const dipLabel = dip === "ally" ? "متحد وفادار" : dip === "conquered" ? "فتح‌شده" : "دشمن فعال";
      const dipCls = dip === "ally" ? "dip-ally" : dip === "conquered" ? "dip-conquered" : "dip-enemy";
      const starTxt = "★".repeat(stars) + "☆".repeat(3 - stars);

      return `
        <div class="campaign-card ${stars > 0 ? "boss-cleared" : ""} ${!prevCleared ? "locked" : ""}">
          <div class="campaign-card-main">
            <img class="campaign-portrait" src="${cmd.img}" alt="${cmd.name}" />
            <div class="campaign-info">
              <div class="campaign-title-row">
                <h4>فصل ${c.chapter}: ${c.title}</h4>
                <span class="diplomacy-badge ${dipCls}">${dipLabel}</span>
              </div>
              <p>${c.desc}</p>
              <div class="campaign-meta-row">
                <span>⚔️ سپاه دشمن: ${c.enemySoldiers.toLocaleString("fa-IR")}</span>
                <span>🪙 غنیمت: ${c.lootGold.toLocaleString("fa-IR")}</span>
                <span>🌍 +${c.areaReward} هکتار و +۱ ردیف زمین</span>
              </div>
            </div>
          </div>
          <div class="campaign-footer">
            <span class="stars-inline">${starTxt}</span>
            <button class="btn-attack-now ${dip === "ally" ? "ally-spar" : ""}" data-attack="${c.id}" ${!prevCleared ? "disabled" : ""}>
              ${!prevCleared ? "🔒 فصل قبلی را فتح کن" : dip === "ally" ? "⚔️ تمرین نبرد سه‌بعدی" : stars > 0 ? "⚔️ حمله و غارت سه‌بعدی" : "🔥 یورش سه‌بعدی + اول‌شخص"}
            </button>
          </div>
        </div>
      `;
    }).join("");

    list.querySelectorAll("[data-attack]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (S.getTotalSoldiers() <= 0) {
          alert("سپاهی در کمپ‌ها نداری! ابتدا از پادگان سرباز تربیت کن.");
          openTrainModal();
          return;
        }
        window.AradEmpire.Battle.start(btn.dataset.attack);
      });
    });
  }

  function renderCommandersTab() {
    const D = window.AradEmpire.Data;
    const S = window.AradEmpire.State;
    const st = S.get();

    const align = S.getAlignmentBadge();
    const thumbPct = Math.round(((st.alignment + 100) / 200) * 100);
    const armor = D.ARMOR_TIERS[st.aradArmorLevel - 1];
    const weapon = D.WEAPON_TIERS[st.aradWeaponLevel - 1];
    const nextArmor = D.ARMOR_TIERS[st.aradArmorLevel];
    const nextWeapon = D.WEAPON_TIERS[st.aradWeaponLevel];
    const auraCls = align.mode === "just" ? "aura-just" : align.mode === "ruthless" ? "aura-ruthless" : "";

    const aradBox = document.getElementById("arad-progression-card");
    aradBox.innerHTML = `
      <div class="arad-top-row">
        <div class="arad-portrait-frame ${auraCls}">
          <img src="assets/characters/arad.jpg" alt="آراد" />
        </div>
        <div style="flex:1;min-width:0;">
          <span class="tag-badge">${align.text}</span>
          <h3 style="margin:2px 0 4px;color:var(--gold-bright);font-size:1rem;">${S.getAradTitle()}</h3>
          <p style="margin:0;font-size:0.74rem;color:var(--text-muted);line-height:1.45;">
            آراد در نبردهای اول‌شخص سه‌بعدی با همین زره و شمشیر می‌جنگد؛ تصمیم‌هایت سرنوشت امپراتوری را رقم می‌زنند!
          </p>
        </div>
      </div>

      <div class="alignment-meter-wrap">
        <div class="alignment-labels">
          <span style="color:#fda4af;">🔥 بی‌رحم</span>
          <span>میزان عدالت: ${st.alignment}</span>
          <span style="color:#7dd3fc;">⚖️ عادل</span>
        </div>
        <div class="alignment-track">
          <div class="alignment-thumb" style="left:${thumbPct}%;"></div>
        </div>
      </div>

      <div class="gear-grid">
        <div class="gear-box">
          <small>🛡️ زره سطح ${st.aradArmorLevel}</small>
          <strong>${S.getArmorName()}</strong>
          <small>+${armor.bonusHp} جان قهرمان</small>
          <button class="gear-upgrade-btn" id="btn-up-armor" ${!nextArmor || st.gold < nextArmor.costGold ? "disabled" : ""}>
            ${nextArmor ? `ارتقا (${nextArmor.costGold} 🪙)` : "حداکثر سطح"}
          </button>
        </div>
        <div class="gear-box">
          <small>⚔️ سلاح سطح ${st.aradWeaponLevel}</small>
          <strong>${S.getWeaponName()}</strong>
          <small>+${weapon.bonusDmg} قدرت ضربه</small>
          <button class="gear-upgrade-btn" id="btn-up-weapon" ${!nextWeapon || st.gold < nextWeapon.costGold ? "disabled" : ""}>
            ${nextWeapon ? `ارتقا (${nextWeapon.costGold} 🪙)` : "حداکثر سطح"}
          </button>
        </div>
      </div>
    `;

    document.getElementById("btn-up-armor").addEventListener("click", () => {
      if (!nextArmor || st.gold < nextArmor.costGold) return;
      st.gold -= nextArmor.costGold;
      st.aradArmorLevel++;
      S.save();
      window.AradEmpire.Audio.build();
      refreshAll();
    });

    document.getElementById("btn-up-weapon").addEventListener("click", () => {
      if (!nextWeapon || st.gold < nextWeapon.costGold) return;
      st.gold -= nextWeapon.costGold;
      st.aradWeaponLevel++;
      S.save();
      window.AradEmpire.Audio.build();
      refreshAll();
    });

    const grid = document.getElementById("commanders-grid");
    grid.innerHTML = D.COMMANDER_DEFS.map(cmd => {
      const unlocked = Boolean(st.commandersUnlocked[cmd.id]);
      const isCompanion = st.activeCompanionId === cmd.id;
      const statusLabel = cmd.id === "arad" ? "قهرمان اصلی" : cmd.isHerald ? "پیک خبررسان" : unlocked ? "متحد امپراتوری" : "قفل (فتح و بخشش)";

      let btnHtml = "";
      if (!cmd.isHerald && cmd.id !== "arad") {
        btnHtml = `
          <button class="cmd-action-btn ${isCompanion ? "selected" : ""}" data-companion="${cmd.id}" ${!unlocked ? "disabled" : ""}>
            ${!unlocked ? "🔒 در نبرد ببخش تا بپیوندد" : isCompanion ? "✅ همراه فعال در نبرد" : "⚔️ انتخاب به عنوان همراه"}
          </button>
        `;
      } else if (cmd.isHerald) {
        btnHtml = `<button class="cmd-action-btn" data-open-herald="1">📯 مشاهده گزارش‌های پیک</button>`;
      }

      return `
        <div class="commander-card ${cmd.isHerald ? "herald-wide" : ""} ${isCompanion ? "active-companion" : ""} ${!unlocked ? "locked-cmd" : ""}">
          <div class="cmd-img-wrap">
            <img src="${cmd.img}" alt="${cmd.name}" />
            <span class="cmd-status-pill">${statusLabel}</span>
          </div>
          <div class="cmd-body">
            <h4>${cmd.name}</h4>
            <div class="cmd-role">${cmd.role}</div>
            <div class="cmd-bonus">${cmd.bonusText}</div>
            ${btnHtml}
          </div>
        </div>
      `;
    }).join("");

    grid.querySelectorAll("[data-companion]").forEach(btn => {
      btn.addEventListener("click", () => {
        const cid = btn.dataset.companion;
        st.activeCompanionId = st.activeCompanionId === cid ? null : cid;
        S.save();
        window.AradEmpire.Audio.click();
        renderCommandersTab();
      });
    });

    grid.querySelectorAll("[data-open-herald]").forEach(btn => {
      btn.addEventListener("click", () => switchTab("story"));
    });
  }

  function renderStoryTab() {
    const st = window.AradEmpire.State.get();
    if (!st) return;

    document.getElementById("ending-status-card").textContent = window.AradEmpire.Story.getEndingSummary();

    const feed = document.getElementById("herald-feed");
    feed.innerHTML = st.dispatches.map(d => `
      <div class="herald-item">
        <img src="assets/characters/messenger_soldier.jpg" alt="سرباز خبررسان" />
        <div class="herald-item-body">
          <h5>${d.title}</h5>
          <p>${d.text}</p>
          <small>زمان گزارش: ${d.timeStr}</small>
        </div>
      </div>
    `).join("");

    const hist = document.getElementById("story-history-list");
    if (!st.storyDecisions.length) {
      hist.innerHTML = `<div class="story-history-card">هنوز تصمیم سیاسی مهمی ثبت نشده است. با فتح دژ تاج‌شکسته (فصل ۱)، پادشاه شکست‌خورده در برابر تو زانو خواهد زد!</div>`;
    } else {
      hist.innerHTML = st.storyDecisions.map(sd => `
        <div class="story-history-card">
          <strong>${sd.chapter} — ${sd.choiceTitle}</strong>
          <div>${sd.consequence}</div>
        </div>
      `).join("");
    }
  }

  function showHeraldPopup(item) {
    document.getElementById("herald-popup-title").textContent = item.title;
    document.getElementById("herald-popup-text").textContent = item.text;
    document.getElementById("modal-herald").classList.remove("hidden");
    window.AradEmpire.Audio.horn();
    updateUnreadIndicators();
  }

  function showBattleResult(res) {
    lastCampaignResult = res;
    document.getElementById("result-stars-display").textContent = "★".repeat(res.stars) + "☆".repeat(3 - res.stars);
    document.getElementById("result-title").textContent = res.aradDied
      ? "💀 شکست: آراد در نبرد کشته شد!"
      : res.isWin ? "پیروزی در محاصره!" : "شکست در میدان نبرد";
    document.getElementById("result-subtitle").textContent = `${res.camp.title} • تخریب: ${res.pct.toLocaleString("fa-IR")}٪`;
    document.getElementById("result-stats-grid").innerHTML = `
      <div class="result-stat-box"><span>طلای غنیمت</span><strong>+${res.goldGain.toLocaleString("fa-IR")} 🪙</strong></div>
      <div class="result-stat-box"><span>اکسیر غنیمت</span><strong>+${res.elixirGain.toLocaleString("fa-IR")} 🔮</strong></div>
    `;
    document.getElementById("result-tactical-review").textContent = res.review;
    document.getElementById("modal-result").classList.remove("hidden");
  }

  function onResultContinue() {
    document.getElementById("modal-result").classList.add("hidden");
    showScreen("screen-game");
    if (lastCampaignResult && lastCampaignResult.isWin) {
      window.AradEmpire.Story.triggerChapterStoryIfNeeded(lastCampaignResult.camp.id);
    }
    lastCampaignResult = null;
    refreshAll();
  }

  function refreshAll() {
    refreshHUD();
    if (currentTab === "manage") renderManageTab();
    if (currentTab === "war") renderWarTab();
    if (currentTab === "commanders") renderCommandersTab();
    if (currentTab === "story") renderStoryTab();
  }

  window.AradEmpire.UI = {
    showScreen,
    refreshSplash,
    renderCapitalSelection,
    switchTab,
    refreshHUD,
    updateCollectAllBtn,
    renderBuildingQuickCard,
    openShopModal,
    openCafeCampModal,
    openExpandModal,
    openTrainModal,
    openTaxModal,
    showHeraldPopup,
    showBattleResult,
    onResultContinue,
    refreshAll
  };
})();
