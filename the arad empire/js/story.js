(function () {
  window.AradEmpire = window.AradEmpire || {};

  function triggerChapterStoryIfNeeded(campaignId) {
    const S = window.AradEmpire.State;
    const D = window.AradEmpire.Data;
    const st = S.get();
    if (!st) return false;

    // Only trigger if diplomacy is still 'enemy' and story event exists
    if (st.diplomacy[campaignId] !== "enemy") return false;
    const ev = D.STORY_EVENTS[campaignId];
    if (!ev) return false;

    openStoryModal(campaignId, ev);
    return true;
  }

  function openStoryModal(campaignId, ev) {
    document.getElementById("story-character-img").src = ev.img;
    document.getElementById("story-chapter-tag").textContent = ev.chapterTag;
    document.getElementById("story-character-name").textContent = ev.characterName;
    document.getElementById("story-narrative-text").textContent = ev.dialogue;

    const container = document.getElementById("story-choices-container");
    container.innerHTML = "";

    ev.choices.forEach(ch => {
      const btn = document.createElement("button");
      btn.className = "story-choice-btn";
      btn.innerHTML = `
        <strong>${ch.title}</strong>
        <small>${ch.hint}</small>
      `;
      btn.addEventListener("click", () => applyChoice(campaignId, ev, ch));
      container.appendChild(btn);
    });

    document.getElementById("modal-story").classList.remove("hidden");
  }

  function applyChoice(campaignId, ev, ch) {
    const S = window.AradEmpire.State;
    const st = S.get();
    if (!st) return;

    window.AradEmpire.Audio.build();
    st.alignment = Math.max(-100, Math.min(100, st.alignment + ch.alignmentDelta));
    st.gold += ch.goldBonus || 0;
    st.elixir += ch.elixirBonus || 0;
    st.morale = Math.max(20, Math.min(100, st.morale + (ch.moraleDelta || 0)));
    st.diplomacy[campaignId] = ch.diplomacy;

    if (ch.unlockCommander) {
      st.commandersUnlocked[ev.characterId] = true;
      if (!st.activeCompanionId) {
        st.activeCompanionId = ev.characterId;
      }
    }

    st.storyDecisions.unshift({
      chapter: ev.chapterTag,
      character: ev.characterName,
      choiceTitle: ch.title,
      consequence: ch.consequenceText
    });

    S.save();
    document.getElementById("modal-story").classList.add("hidden");

    // Messenger Soldier delivers immediate political aftermath news!
    let nextAlert = ch.consequenceText;
    if (campaignId === "ch1_king") {
      nextAlert += " ⚠️ هشدار فوری پیک: دیده‌بان‌های مرزی گزارش دادند که فرمانده شمال با ۱۵٬۰۰۰ سرباز از گذرگاه یخی به سمت ما در حرکت است!";
    } else if (campaignId === "ch5_fire") {
      nextAlert += " 👑 امپراتوری آریانا یکپارچه شد! به بخش «اخبار و داستان» سر بزن تا پایان داستان خودت را ببینی.";
    }

    S.addDispatch(`گزارش سیاسی: ${ev.characterName}`, nextAlert, true);
    window.AradEmpire.UI.refreshAll();
  }

  function getEndingSummary() {
    const st = window.AradEmpire.State.get();
    if (!st) return "";
    const cleared = Object.values(st.diplomacy).filter(v => v !== "enemy").length;
    const allies = Object.values(st.diplomacy).filter(v => v === "ally").length;
    if (cleared < 5) {
      return `پیشرفت فتح امپراتوری: ${cleared} از ۵ سرزمین • متحدان فعلی: ${allies} فرمانده. هر تصمیم سرنوشت امپراتوری و پایان داستان را تغییر می‌دهد!`;
    }
    if (st.alignment >= 35 && allies >= 3) {
      return "🌟 پایان طلایی — «پیمان بزرگ آریانا»: تو به عنوان امپراتوری عادل بر تخت نشستی، دشمنان دیروز به متحدان وفادار تبدیل شدند و صلح در پنج سرزمین برقرار شد!";
    }
    if (st.alignment <= -35) {
      return "🔥 پایان آهنین — «سلطنت رعب و آتش»: هیچ حاکمی جرئت نافرمانی از اراده بی‌رحم آراد را ندارد؛ امپراتوری با شمشیر و اقتدار مطلق حکومت می‌کند!";
    }
    return "⚔️ پایان فاتح — «تاج‌وتخت آریانا»: با ترکیبی از سیاست و شمشیر، هر پنج سرزمین را تحت پرچم امپراتوری آراد متحد ساختی!";
  }

  window.AradEmpire.Story = {
    triggerChapterStoryIfNeeded,
    getEndingSummary
  };
})();
