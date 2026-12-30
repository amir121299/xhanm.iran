(function () {
  window.AradEmpire = window.AradEmpire || {};

  let chosenSplashMode = "2d";

  function applyGraphicsMode(mode) {
    const m = mode === "3d" ? "3d" : "2d";
    chosenSplashMode = m;
    const S = window.AradEmpire.State;
    const st = S.get();
    if (st) {
      st.graphicsMode = m;
      S.save();
    }

    const V2 = window.AradEmpire.Village2D;
    const V3 = window.AradEmpire.Village3D;
    const B2 = window.AradEmpire.Battle2D;
    const B3 = window.AradEmpire.Battle3D;

    if (V2 && V3) {
      V2.setVisible(m === "2d");
      V3.setVisible(m === "3d");
      window.AradEmpire.Village = m === "2d" ? V2 : V3;
    }
    if (B2 && B3) {
      B2.setVisible(m === "2d");
      B3.setVisible(m === "3d");
      window.AradEmpire.Battle = m === "2d" ? B2 : B3;
    }

    document.querySelectorAll(".mode-choice-card").forEach(btn => {
      btn.classList.toggle("selected", btn.dataset.mode === m);
    });
  }

  function initSplashParticles() {
    const canvas = document.getElementById("splash-particles");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const pts = [];

    function resize() {
      const rect = canvas.parentElement.getBoundingClientRect();
      canvas.width = rect.width || 600;
      canvas.height = rect.height || 800;
    }
    resize();
    window.addEventListener("resize", resize);

    for (let i = 0; i < 42; i++) {
      pts.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: 1.2 + Math.random() * 2.4,
        vy: 15 + Math.random() * 30,
        vx: (Math.random() - 0.5) * 14,
        a: 0.25 + Math.random() * 0.65
      });
    }

    let last = 0;
    function tick(ts) {
      if (!last) last = ts;
      const dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      pts.forEach(p => {
        p.y -= p.vy * dt;
        p.x += p.vx * dt;
        if (p.y < -8) { p.y = canvas.height + 8; p.x = Math.random() * canvas.width; }
        ctx.fillStyle = `rgba(255, 224, 125, ${p.a})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      });
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function syncSoundButtons() {
    const on = window.AradEmpire.Audio.isEnabled();
    const s1 = document.getElementById("btn-splash-sound");
    const s2 = document.getElementById("btn-hud-sound");
    if (s1) s1.querySelector(".sound-icon").textContent = on ? "🔊" : "🔇";
    if (s2) s2.textContent = on ? "🔊" : "🔇";
  }

  function toggleFullscreen() {
    window.AradEmpire.Audio.click();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  function openAbout() {
    window.AradEmpire.Audio.click();
    document.getElementById("modal-about").classList.remove("hidden");
  }

  document.addEventListener("DOMContentLoaded", () => {
    const S = window.AradEmpire.State;
    const UI = window.AradEmpire.UI;
    const Audio = window.AradEmpire.Audio;

    initSplashParticles();
    window.AradEmpire.Village2D.init();
    window.AradEmpire.Village3D.init();
    window.AradEmpire.Battle2D.init();
    window.AradEmpire.Battle3D.init();

    // Default to 2D Recommended mode!
    const existing = S.load();
    applyGraphicsMode(existing ? existing.graphicsMode : "2d");
    UI.refreshSplash();
    syncSoundButtons();

    // Mode Selector Cards on Splash Screen
    document.querySelectorAll(".mode-choice-card").forEach(btn => {
      btn.addEventListener("click", () => {
        Audio.click();
        applyGraphicsMode(btn.dataset.mode);
      });
    });

    // In-game Quick Mode Switcher
    document.getElementById("btn-hud-mode-switch").addEventListener("click", () => {
      const st = S.get();
      if (!st) return;
      const next = st.graphicsMode === "3d" ? "2d" : "3d";
      if (window.AradEmpire.Village) {
        if (window.AradEmpire.Village.isWalking()) window.AradEmpire.Village.exitWalkMode();
        window.AradEmpire.Village.cancelPlacement();
      }
      applyGraphicsMode(next);
      Audio.click();
      UI.refreshAll();
      if (document.getElementById("tab-village").classList.contains("active")) {
        window.AradEmpire.Village.start();
        window.AradEmpire.Village.resize();
      }
    });

    // Splash Buttons
    document.getElementById("btn-continue-game").addEventListener("click", () => {
      Audio.click();
      S.load();
      applyGraphicsMode(chosenSplashMode);
      S.tickEconomy();
      UI.showScreen("screen-game");
    });

    document.getElementById("btn-new-game").addEventListener("click", () => {
      Audio.click();
      if (S.hasSave() && !confirm("یک امپراتوری ذخیره‌شده داری. آیا مطمئنی می‌خواهی امپراتوری جدیدی را از ابتدا بسازی؟")) {
        return;
      }
      UI.renderCapitalSelection();
      UI.showScreen("screen-capital");
    });

    document.getElementById("btn-back-splash").addEventListener("click", () => {
      Audio.click();
      UI.refreshSplash();
      UI.showScreen("screen-splash");
    });

    document.getElementById("btn-confirm-capital").addEventListener("click", () => {
      const selectedCard = document.querySelector(".capital-card.selected");
      const capId = selectedCard ? selectedCard.dataset.cap : "ariana";
      S.initNew(capId, chosenSplashMode);
      applyGraphicsMode(chosenSplashMode);
      Audio.horn();
      UI.showScreen("screen-game");
      const st = S.get();
      if (st && st.dispatches[0]) {
        UI.showHeraldPopup(st.dispatches[0]);
      }
    });

    // Sound, Fullscreen & About
    document.getElementById("btn-splash-sound").addEventListener("click", () => { Audio.toggle(); syncSoundButtons(); });
    document.getElementById("btn-hud-sound").addEventListener("click", () => { Audio.toggle(); syncSoundButtons(); });
    document.getElementById("btn-splash-fullscreen").addEventListener("click", toggleFullscreen);
    document.getElementById("btn-hud-fullscreen").addEventListener("click", toggleFullscreen);
    document.getElementById("btn-splash-about").addEventListener("click", openAbout);
    document.getElementById("btn-splash-about-main").addEventListener("click", openAbout);
    document.getElementById("btn-hud-about").addEventListener("click", openAbout);

    // Top HUD shortcuts
    document.getElementById("btn-hud-hero").addEventListener("click", () => { Audio.click(); UI.switchTab("commanders"); });
    document.getElementById("btn-hud-herald").addEventListener("click", () => {
      Audio.click();
      const st = S.get();
      if (st && st.dispatches.length) UI.showHeraldPopup(st.dispatches[0]);
      else UI.switchTab("story");
    });

    // Bottom Navigation
    document.querySelectorAll(".nav-btn").forEach(btn => {
      btn.addEventListener("click", () => { Audio.click(); UI.switchTab(btn.dataset.tab); });
    });

    // Management Dashboard Buttons
    document.getElementById("btn-go-3d-kingdom").addEventListener("click", () => { Audio.click(); UI.switchTab("village"); });
    document.getElementById("btn-go-war-map").addEventListener("click", () => { Audio.click(); UI.switchTab("war"); });
    document.getElementById("mgr-btn-cafe").addEventListener("click", () => { Audio.click(); UI.openCafeCampModal("cafe"); });
    document.getElementById("mgr-btn-visit-cafe").addEventListener("click", () => {
      const cafes = S.getBuildingsByType("cafe");
      if (!cafes.length) { alert("ابتدا یک کافه در قلمرو بساز!"); return; }
      UI.switchTab("village");
      window.AradEmpire.Village.enterWalkMode(cafes[0].uid, true);
    });
    document.getElementById("mgr-btn-train").addEventListener("click", () => { Audio.click(); UI.openTrainModal(); });
    document.getElementById("mgr-btn-visit-camp").addEventListener("click", () => {
      const camps = S.getBuildingsByType("armycamp");
      if (!camps.length) { alert("ابتدا یک کمپ نظامی در قلمرو بساز!"); return; }
      UI.switchTab("village");
      window.AradEmpire.Village.enterWalkMode(camps[0].uid, true);
    });
    document.getElementById("mgr-btn-tax").addEventListener("click", () => { Audio.click(); UI.openTaxModal(); });
    document.getElementById("mgr-btn-collect").addEventListener("click", () => {
      const c = window.AradEmpire.Village.collectAll();
      UI.refreshAll();
      if (c === 0) alert("در حال حاضر منابع انباشته‌شده‌ای در معادن وجود ندارد.");
    });
    document.getElementById("mgr-btn-expand").addEventListener("click", () => { Audio.click(); UI.openExpandModal(); });
    document.getElementById("mgr-btn-shop").addEventListener("click", () => { Audio.click(); UI.openShopModal(); });
    document.getElementById("mgr-herald-preview").addEventListener("click", () => { Audio.click(); UI.switchTab("story"); });

    // Village Toolbar & Placement/Walk Controls (proxied cleanly to active 2D/3D engine)
    document.getElementById("btn-open-shop").addEventListener("click", () => { Audio.click(); UI.openShopModal(); });
    document.getElementById("btn-enter-walk-mode").addEventListener("click", () => window.AradEmpire.Village.enterWalkMode(null, false));
    document.getElementById("btn-expand-territory").addEventListener("click", () => { Audio.click(); UI.openExpandModal(); });
    document.getElementById("btn-open-cafe-camp").addEventListener("click", () => { Audio.click(); UI.openCafeCampModal("cafe"); });
    document.getElementById("btn-collect-all").addEventListener("click", () => { window.AradEmpire.Village.collectAll(); UI.refreshAll(); });

    document.getElementById("btn-rotate-placement").addEventListener("click", () => window.AradEmpire.Village.rotatePlacementOrSelected());
    document.getElementById("btn-cancel-placement").addEventListener("click", () => window.AradEmpire.Village.cancelPlacement());
    document.getElementById("btn-exit-walk").addEventListener("click", () => window.AradEmpire.Village.exitWalkMode());
    document.getElementById("btn-exit-interior").addEventListener("click", () => window.AradEmpire.Village.exitInterior());

    // Battle Controls (proxied cleanly to active 2D/3D engine)
    document.getElementById("btn-toggle-fps").addEventListener("click", () => window.AradEmpire.Battle.toggleFirstPerson());
    document.getElementById("btn-fps-slash").addEventListener("click", () => window.AradEmpire.Battle.doFpsSlash());
    document.getElementById("btn-fps-blast").addEventListener("click", () => window.AradEmpire.Battle.doFpsBlast());

    const blockBtn = document.getElementById("btn-fps-block");
    blockBtn.addEventListener("pointerdown", () => {
      window.AradEmpire.Battle.setBlocking(true);
      blockBtn.classList.add("active");
    });
    const unBlock = () => {
      window.AradEmpire.Battle.setBlocking(false);
      blockBtn.classList.remove("active");
    };
    blockBtn.addEventListener("pointerup", unBlock);
    blockBtn.addEventListener("pointerleave", unBlock);
    blockBtn.addEventListener("pointercancel", unBlock);

    document.getElementById("btn-hero-skill").addEventListener("click", () => window.AradEmpire.Battle.triggerHeroSkill());
    document.getElementById("btn-battle-speed").addEventListener("click", () => {
      const spd = window.AradEmpire.Battle.toggleSpeed();
      document.getElementById("btn-battle-speed").textContent = spd + "x";
    });
    document.getElementById("btn-battle-retreat").addEventListener("click", () => window.AradEmpire.Battle.retreat());

    document.getElementById("btn-result-continue").addEventListener("click", () => { Audio.click(); UI.onResultContinue(); });

    document.querySelectorAll("[data-close]").forEach(btn => {
      btn.addEventListener("click", () => {
        Audio.click();
        document.getElementById(btn.dataset.close).classList.add("hidden");
      });
    });

    setInterval(() => {
      const st = S.get();
      if (!st) return;
      if (S.tickEconomy()) {
        UI.refreshAll();
      }
    }, 3000);
  });
})();
