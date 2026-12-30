(function () {
  window.AradEmpire = window.AradEmpire || {};

  const CAPITALS = [
    {
      id: "ariana",
      name: "دژ زرین آریانا",
      biome: "دشت مرکزی",
      icon: "🏰",
      desc: "قلب سبز و حاصلخیز امپراتوری با دیوارهای سنگی متوازن و راه‌های تجاری پررونق.",
      perks: ["+۱۵٪ تولید طلا", "+۱۰٪ سرعت تمام نیروها", "تعادل دفاع و حمله"],
      groundHex: 0x3b6e3c,
      groundAltHex: 0x457d46,
      groundColor: "#24432a",
      groundAlt: "#2b4f32",
      accentColor: "#d4af37",
      mods: { goldRate: 1.15, troopSpeed: 1.10, wallHp: 1.0, taxRate: 1.0, cavDmg: 1.0 }
    },
    {
      id: "frosthold",
      name: "دژ سپید شمال",
      biome: "کوهستان یخی",
      icon: "❄️",
      desc: "قلعه‌ای تسخیرناپذیر بر فراز قله‌های برفی؛ دیوارهای یخ‌آهن و سربازان زره‌پوش.",
      perks: ["+۲۵٪ استحکام دیوار و برج", "+۱۵٪ جان پیاده‌نظام", "مقاومت در محاصره"],
      groundHex: 0x5c738a,
      groundAltHex: 0x7089a3,
      groundColor: "#2b3b4e",
      groundAlt: "#354960",
      accentColor: "#7dd3fc",
      mods: { goldRate: 1.0, troopSpeed: 1.0, wallHp: 1.25, infantryHp: 1.15, taxRate: 1.0, cavDmg: 1.0 }
    },
    {
      id: "sunveil",
      name: "واحه خورشید",
      biome: "سرزمین صحرا",
      icon: "🏜️",
      desc: "مرکز کاروان‌های طلایی و سواره‌نظام بادپا؛ خزانه‌ای لبریز از عوارض بازرگانی.",
      perks: ["+۲۵٪ درآمد مالیات", "+۲۰٪ قدرت سواره‌نظام", "حمله جناحی مرگبار"],
      groundHex: 0xb08a52,
      groundAltHex: 0xc29b61,
      groundColor: "#6e5633",
      groundAlt: "#7f633b",
      accentColor: "#fbbf24",
      mods: { goldRate: 1.05, troopSpeed: 1.05, wallHp: 1.0, taxRate: 1.25, cavDmg: 1.20 }
    }
  ];

  // Expandable territory tiers (plus +1 ring per conquered campaign chapter!)
  const TERRITORY_TIERS = [
    { tier: 1, extraHalf: 0, label: "پایه (۹×۹)", area: 400, costGold: 0 },
    { tier: 2, extraHalf: 1, label: "گسترش ۱", area: 700, costGold: 950 },
    { tier: 3, extraHalf: 2, label: "گسترش ۲", area: 1100, costGold: 1650 },
    { tier: 4, extraHalf: 3, label: "گسترش ۳", area: 1600, costGold: 2500 },
    { tier: 5, extraHalf: 4, label: "گسترش ۴", area: 2200, costGold: 3600 },
    { tier: 6, extraHalf: 5, label: "امپراتوری بزرگ", area: 3000, costGold: 5000 }
  ];

  const BUILDING_DEFS = {
    townhall: {
      id: "townhall",
      name: "تالار فرمانروایی",
      icon: "🏰",
      category: "core",
      unique: true,
      canVisit: true,
      halfW: 1.9,
      halfD: 1.9,
      desc: "قلب سه‌بعدی پایتخت؛ ارتقای آن سقف سطح ساختمان‌ها، ظرفیت انرژی و اعتبار سلطنتی را بالا می‌برد.",
      helpEffect: "آزادسازی ارتقاهای جدید و تالار تخت شاهنشاهی",
      maxLevel: 5,
      baseGold: 900,
      baseElixir: 0
    },
    armycamp: {
      id: "armycamp",
      name: "کمپ نظامی",
      icon: "⛺",
      category: "military",
      unique: false,
      canVisit: true,
      halfW: 1.35,
      halfD: 1.35,
      desc: "اردوگاه سه‌بعدی سپاه با آتش اردو و فرماندهان؛ ظرفیت ارتش را افزایش می‌دهد و می‌توانی واقعاً وارد چادر فرماندهی شوی!",
      helpEffect: "+۳٬۵۰۰ ظرفیت سپاه و تمرین تقویت نیروها",
      maxLevel: 5,
      baseGold: 420,
      baseElixir: 240
    },
    cafe: {
      id: "cafe",
      name: "کافه قهرمانان و سپاه",
      icon: "☕",
      category: "support",
      unique: false,
      canVisit: true,
      halfW: 1.35,
      halfD: 1.35,
      desc: "کافه سه‌بعدی دنج امپراتوری! وارد سالن کافه شو، پشت پیشخوان نوشیدنی انرژی ⚡ سفارش بده و افرادت را تقویت کن.",
      helpEffect: "بازیابی انرژی ⚡ و تقویت دائمی قدرت و جان سربازان (+۵٪ هر سطح + ضیافت)",
      maxLevel: 5,
      baseGold: 450,
      baseElixir: 220,
      prodEnergyPerMin: 20
    },
    energyshrine: {
      id: "energyshrine",
      name: "معبد انرژی و قدرت",
      icon: "⚡",
      category: "support",
      unique: false,
      canVisit: true,
      halfW: 1.1,
      halfD: 1.1,
      desc: "معبد کریستالی انرژی؛ سقف انرژی ⚡ را افزایش می‌دهد و با ورود به آن می‌توانی انرژی قهرمان را پر کنی.",
      helpEffect: "+۲۵ سقف انرژی ⚡ و شارژ ضربات اول‌شخص",
      maxLevel: 5,
      baseGold: 500,
      baseElixir: 300,
      prodEnergyPerMin: 24
    },
    goldmine: {
      id: "goldmine",
      name: "معدن طلا",
      icon: "⛏️",
      category: "resource",
      unique: false,
      canVisit: true,
      halfW: 1.15,
      halfD: 1.15,
      desc: "به‌طور مداوم طلا تولید می‌کند. هرچه معدن بیشتری بسازی، خزانه سریع‌تر پر می‌شود!",
      helpEffect: "تولید خودکار طلا (قابل برداشت روی نقشه یا صفحه مدیریت)",
      maxLevel: 5,
      baseGold: 320,
      baseElixir: 140,
      prodPerMin: 250,
      cap: 1200
    },
    elixirwell: {
      id: "elixirwell",
      name: "چشمه اکسیر نبرد",
      icon: "🔮",
      category: "resource",
      unique: false,
      canVisit: true,
      halfW: 1.15,
      halfD: 1.15,
      desc: "انرژی و اکسیر لازم برای تربیت سپاه چند هزار نفری و تهیه معجون‌های تقویت را می‌سازد.",
      helpEffect: "تولید خودکار اکسیر برای تربیت و تقویت ارتش",
      maxLevel: 5,
      baseGold: 340,
      baseElixir: 120,
      prodPerMin: 230,
      cap: 1100
    },
    barracks: {
      id: "barracks",
      name: "پادگان بزرگ",
      icon: "⚔️",
      category: "military",
      unique: false,
      canVisit: true,
      halfW: 1.3,
      halfD: 1.2,
      desc: "محل آموزش پیاده‌نظام، کماندار، سواره‌نظام و منجنیق. می‌توانی وارد تالار تمرین پادگان شوی!",
      helpEffect: "تربیت سریع سپاه و تقویت آمادگی رزم",
      maxLevel: 5,
      baseGold: 460,
      baseElixir: 240
    },
    archertower: {
      id: "archertower",
      name: "برج دیده‌بانی",
      icon: "🗼",
      category: "defense",
      unique: false,
      canVisit: true,
      halfW: 1.0,
      halfD: 1.0,
      desc: "برج دفاعی بلند برای حفاظت از قلمرو و بالا بردن امنیت پایتخت.",
      helpEffect: "+۱۵ امتیاز دفاعی قلعه و محافظت از منابع",
      maxLevel: 5,
      baseGold: 400,
      baseElixir: 160
    },
    cannon: {
      id: "cannon",
      name: "توپ و منجنیق دفاعی",
      icon: "💣",
      category: "defense",
      unique: false,
      canVisit: false,
      halfW: 1.1,
      halfD: 1.1,
      desc: "سلاح سنگین سه‌بعدی دفاع از قلمرو در برابر مهاجمان (قابل چرخش به ۴ جهت!).",
      helpEffect: "+۲۲ امتیاز دفاعی و پشتیبانی توپخانه‌ای از قلمرو",
      maxLevel: 5,
      baseGold: 520,
      baseElixir: 180
    },
    market: {
      id: "market",
      name: "دیوان مالیات و بازار",
      icon: "⚖️",
      category: "support",
      unique: false,
      canVisit: true,
      halfW: 1.3,
      halfD: 1.15,
      desc: "مرکز مدیریت مالیات و تجارت؛ با ورود به بازار می‌توانی خزانه و نرخ مالیات را تنظیم کنی.",
      helpEffect: "افزایش درآمد مالیات و تجارت امپراتوری",
      maxLevel: 5,
      baseGold: 400,
      baseElixir: 180
    },
    wall: {
      id: "wall",
      name: "دیوار سنگی دفاعی",
      icon: "🧱",
      category: "defense",
      unique: false,
      canVisit: false,
      halfW: 1.52,
      halfD: 0.72,
      desc: "دیوار دفاعی آزاد کلش‌مانند! هنگام ساخت یا بعد از آن با دکمه چرخش می‌توانید جهت آن را افقی یا عمودی کنید.",
      helpEffect: "+۵ امتیاز دفاعی و مانع فیزیکی محکم دور قلعه",
      maxLevel: 5,
      baseGold: 85,
      baseElixir: 0
    }
  };

  const TROOP_DEFS = {
    infantry: {
      id: "infantry",
      name: "پیاده‌نظام",
      icon: "🛡️",
      soldiersPerUnit: 500,
      costElixir: 110,
      hp: 260,
      dmg: 24,
      speed: 52,
      range: 26,
      attackCd: 0.9,
      wallMult: 1.0,
      color: "#60a5fa",
      tactic: "خط مقدم مقاوم؛ مناسب شکستن مقاومت مدافعان پس از تخریب دیوار."
    },
    archer: {
      id: "archer",
      name: "کماندار",
      icon: "🏹",
      soldiersPerUnit: 400,
      costElixir: 135,
      hp: 130,
      dmg: 30,
      speed: 48,
      range: 145,
      attackCd: 0.95,
      wallMult: 0.65,
      color: "#34d399",
      tactic: "روی ارتفاعات (منطقه آبی بالا/کنار) +۴۰٪ برد و +۳۵٪ قدرت می‌گیرد!"
    },
    cavalry: {
      id: "cavalry",
      name: "سواره‌نظام",
      icon: "🐎",
      soldiersPerUnit: 350,
      costElixir: 190,
      hp: 310,
      dmg: 42,
      speed: 90,
      range: 30,
      attackCd: 0.8,
      wallMult: 0.85,
      color: "#fbbf24",
      tactic: "از جناحین چپ و راست وارد کن تا برج‌ها و مخازن را برق‌آسا غارت کند!"
    },
    catapult: {
      id: "catapult",
      name: "منجنیق",
      icon: "🪨",
      soldiersPerUnit: 150,
      costElixir: 260,
      hp: 270,
      dmg: 62,
      speed: 30,
      range: 175,
      attackCd: 2.1,
      wallMult: 4.8,
      splash: 38,
      color: "#f97316",
      tactic: "تخصص در شکستن دیوارهای دفاعی و کوبیدن برج‌های دشمن با ضربه انفجاری."
    }
  };

  const CAFE_BOOSTS = [
    {
      id: "coffee_energy",
      name: "اسپرسو و معجون انرژی آریانا",
      icon: "☕",
      costGold: 220,
      costElixir: 0,
      energyGain: 45,
      moraleGain: 6,
      buffLevelGain: 0,
      desc: "فوراً ۴۵ انرژی ⚡ و +۶٪ رضایت مردم می‌بخشد تا آراد در نبرد اول‌شخص پرقدرت ظاهر شود."
    },
    {
      id: "feast_buff",
      name: "ضیافت تقویت افراد در کافه",
      icon: "🍖",
      costGold: 450,
      costElixir: 260,
      energyGain: 25,
      moraleGain: 8,
      buffLevelGain: 1,
      desc: "سطح «تقویت افراد» را +۱ بالا می‌برد (+۸٪ قدرت حمله و +۸٪ جان دائمی کل ارتش در نبردها)!"
    },
    {
      id: "camp_drill",
      name: "تمرین ویژه و رژه کمپ نظامی",
      icon: "🔥",
      costGold: 0,
      costElixir: 380,
      energyCost: 25,
      moraleGain: 4,
      buffLevelGain: 1,
      desc: "با مصرف ۲۵ انرژی ⚡ و ۳۸۰ اکسیر در کمپ، سطح «تقویت افراد» را +۱ افزایش می‌دهد!"
    }
  ];

  const ARMOR_TIERS = [
    { level: 1, name: "زره پولادی سرباز", bonusHp: 0, costGold: 0 },
    { level: 2, name: "جوشن سلطنتی آریانا", bonusHp: 220, costGold: 800 },
    { level: 3, nameJust: "زره زرین نگهبان نور", nameRuthless: "زره سیاه جبار آهنین", name: "زره فرمانروایی", bonusHp: 520, costGold: 1600 },
    { level: 4, nameJust: "زره افسانه‌ای خورشید", nameRuthless: "زره اهریمنی آتش‌خون", name: "زره امپراتور بزرگ", bonusHp: 950, costGold: 2800 }
  ];

  const WEAPON_TIERS = [
    { level: 1, name: "شمشیر آهنی آراد", bonusDmg: 0, costGold: 0 },
    { level: 2, name: "تیغه دودم فرماندهی", bonusDmg: 28, costGold: 750 },
    { level: 3, nameJust: "شمشیر درخشان عدالت", nameRuthless: "تیغ خون‌افشان فتح", name: "شمشیر سلطنتی", bonusDmg: 65, costGold: 1550 },
    { level: 4, nameJust: "تیغ مقدس آریانا", nameRuthless: "شمشیر ویرانگر امپراتور", name: "سلاح اسطوره‌ای", bonusDmg: 120, costGold: 2700 }
  ];

  const COMMANDER_DEFS = [
    {
      id: "arad",
      name: "آراد • شخصیت اصلی",
      role: "فرمانروا و قهرمان اول‌شخص نبرد",
      img: "assets/characters/arad.jpg",
      stars: 4,
      alwaysUnlocked: true,
      bonusText: "می‌توانی هم از نمای کلش و هم به صورت اول‌شخص سه‌بعدی با شمشیر آراد بجنگی و وارد کافه و کمپ شوی.",
      battleBuff: { allDmg: 1.0 }
    },
    {
      id: "defeated_king",
      name: "پادشاه شکست‌خورده",
      role: "حاکم سابق دژ مرزی",
      img: "assets/characters/defeated_king.jpg",
      stars: 3,
      alwaysUnlocked: false,
      bonusText: "در صورت بخشش و اتحاد: +۲۰٪ جان پیاده‌نظام و باج طلای دوره‌ای برای خزانه.",
      battleBuff: { infantryHp: 1.2 }
    },
    {
      id: "northern_commander",
      name: "فرمانده سرزمین شمال",
      role: "توروالد • تبرزن یخستان",
      img: "assets/characters/northern_commander.jpg",
      stars: 4,
      alwaysUnlocked: false,
      bonusText: "در صورت اتحاد: +۲۵٪ استحکام و جان کل سپاه در محاصره‌های سنگین.",
      battleBuff: { allHp: 1.25 }
    },
    {
      id: "desert_commander",
      name: "فرمانده سرزمین صحرا",
      role: "سهیل • شاهزاده شنزار",
      img: "assets/characters/desert_commander.jpg",
      stars: 4,
      alwaysUnlocked: false,
      bonusText: "در صورت اتحاد: +۲۵٪ سرعت و قدرت حمله سواره‌نظام جناحی.",
      battleBuff: { cavDmg: 1.25 }
    },
    {
      id: "shadow_commander",
      name: "فرمانده سرزمین سایه‌ها",
      role: "شبح • استاد خنجرهای شب",
      img: "assets/characters/shadow_commander.jpg",
      stars: 3,
      alwaysUnlocked: false,
      bonusText: "در صورت اتحاد: +۳۰٪ قدرت کمانداران و نفوذ مرگبار از پشت خطوط.",
      battleBuff: { archerDmg: 1.3 }
    },
    {
      id: "fire_commander",
      name: "فرمانده سرزمین آتش",
      role: "آذرخش • سالار آتشفشان",
      img: "assets/characters/fire_commander.jpg",
      stars: 4,
      alwaysUnlocked: false,
      bonusText: "در صورت اتحاد: +۳۵٪ قدرت تخریب منجنیق‌ها و ضربات آتشین.",
      battleBuff: { catapultDmg: 1.35 }
    },
    {
      id: "messenger_soldier",
      name: "سرباز خبررسان",
      role: "آرمان • پیک سلطنتی امپراتوری",
      img: "assets/characters/messenger_soldier.jpg",
      stars: 4,
      alwaysUnlocked: true,
      isHerald: true,
      bonusText: "گزارش تحرکات دشمن، وضعیت اقتصاد، هشدارهای تاکتیکی و اخبار سرزمین‌ها را لحظه‌به‌لحظه می‌رساند.",
      battleBuff: {}
    }
  ];

  const CAMPAIGNS = [
    {
      id: "ch1_king",
      chapter: 1,
      title: "محاصره دژ تاج‌شکسته",
      commanderId: "defeated_king",
      biomeColor: "#294128",
      groundHex: 0x324d2f,
      enemySoldiers: 4500,
      recommendedSoldiers: 3500,
      lootGold: 1300,
      lootElixir: 900,
      areaReward: 250,
      desc: "پادشاه پیر دژ مرزی سر به شورش برداشته است. فتح این قلعه قلمرو سه‌بعدی تو را یک حلقه کامل بزرگ‌تر می‌کند!",
      tacticTip: "ابتدا دیوارها را با منجنیق یا شمشیر بشکن تا بتوانی از شکاف دیوار وارد دژ شوی!",
      structures: [
        { type: "townhall", name: "قلعه پادشاه", x: 210, y: 120, hp: 720, size: 32 },
        { type: "gold", name: "خزانه طلا", x: 135, y: 150, hp: 320, size: 22 },
        { type: "elixir", name: "چشمه اکسیر", x: 285, y: 150, hp: 320, size: 22 },
        { type: "tower", name: "برج کمان", x: 145, y: 205, hp: 340, dmg: 18, range: 135, fireCd: 1.0, size: 21 },
        { type: "tower", name: "برج کمان", x: 275, y: 205, hp: 340, dmg: 18, range: 135, fireCd: 1.0, size: 21 },
        { type: "wall", x: 115, y: 255, hp: 420, size: 24 },
        { type: "wall", x: 153, y: 255, hp: 420, size: 24 },
        { type: "wall", x: 191, y: 255, hp: 420, size: 24 },
        { type: "wall", x: 229, y: 255, hp: 420, size: 24 },
        { type: "wall", x: 267, y: 255, hp: 420, size: 24 },
        { type: "wall", x: 305, y: 255, hp: 420, size: 24 }
      ],
      garrison: [
        { x: 210, y: 185, hp: 230, dmg: 18, soldiers: 2000 },
        { x: 170, y: 225, hp: 180, dmg: 15, soldiers: 1250 },
        { x: 250, y: 225, hp: 180, dmg: 15, soldiers: 1250 }
      ]
    },
    {
      id: "ch2_north",
      chapter: 2,
      title: "نبرد عظیم شمال (۱۰٬۰۰۰ در برابر ۱۵٬۰۰۰)",
      commanderId: "northern_commander",
      biomeColor: "#2d3c4e",
      groundHex: 0x4b5f75,
      enemySoldiers: 15000,
      recommendedSoldiers: 8500,
      lootGold: 2200,
      lootElixir: 1600,
      areaReward: 400,
      desc: "دشمن از سمت شمال با ۱۵٬۰۰۰ سرباز نزدیک می‌شود! نیروها را تقسیم کن، سواره‌نظام را از جناحین بفرست، کمانداران را روی ارتفاعات بگذار و منجنیق را به دیوار بکوب.",
      tacticTip: "سواره‌نظام در جناحین + کماندار در ارتفاعات + حضور اول‌شخص آراد کلید شکست سپاه ۱۵٬۰۰۰ نفری است!",
      structures: [
        { type: "townhall", name: "ارگ یخی شمال", x: 210, y: 105, hp: 1100, size: 34 },
        { type: "gold", name: "خزانه شمال", x: 115, y: 125, hp: 420, size: 22 },
        { type: "elixir", name: "مخزن یخ‌اکسیر", x: 305, y: 125, hp: 420, size: 22 },
        { type: "mortar", name: "منجنیق سنگین", x: 210, y: 165, hp: 480, dmg: 38, range: 165, fireCd: 2.3, splash: 30, size: 23 },
        { type: "tower", name: "برج برفی", x: 120, y: 195, hp: 440, dmg: 23, range: 145, fireCd: 0.95, size: 21 },
        { type: "tower", name: "برج برفی", x: 300, y: 195, hp: 440, dmg: 23, range: 145, fireCd: 0.95, size: 21 },
        { type: "wall", x: 100, y: 245, hp: 560, size: 24 },
        { type: "wall", x: 144, y: 245, hp: 560, size: 24 },
        { type: "wall", x: 188, y: 245, hp: 560, size: 24 },
        { type: "wall", x: 232, y: 245, hp: 560, size: 24 },
        { type: "wall", x: 276, y: 245, hp: 560, size: 24 },
        { type: "wall", x: 320, y: 245, hp: 560, size: 24 }
      ],
      garrison: [
        { x: 210, y: 205, hp: 340, dmg: 24, soldiers: 5000 },
        { x: 145, y: 215, hp: 280, dmg: 20, soldiers: 5000 },
        { x: 275, y: 215, hp: 280, dmg: 20, soldiers: 5000 }
      ]
    },
    {
      id: "ch3_desert",
      chapter: 3,
      title: "یورش به دژ شن‌های زرین",
      commanderId: "desert_commander",
      biomeColor: "#634c2b",
      groundHex: 0xa17f4d,
      enemySoldiers: 18000,
      recommendedSoldiers: 11000,
      lootGold: 3200,
      lootElixir: 2100,
      areaReward: 500,
      desc: "فرمانده صحرا کاروان‌های امپراتوری را بسته است. پیش از یورش در کافه افرادت را تقویت کن و قلمرو صحرا را به خاک خودت بیفزا.",
      tacticTip: "سواره‌نظام از جناحین و حمله اول‌شخص با موج انرژی دیوار و برج‌های صحرا را در هم می‌شکند.",
      structures: [
        { type: "townhall", name: "قصر آفتاب", x: 210, y: 100, hp: 1350, size: 34 },
        { type: "gold", name: "گنجینه صحرا", x: 110, y: 110, hp: 500, size: 22 },
        { type: "gold", name: "کاروان طلا", x: 310, y: 110, hp: 500, size: 22 },
        { type: "mortar", name: "توپ آتشین", x: 155, y: 165, hp: 520, dmg: 42, range: 170, fireCd: 2.2, splash: 32, size: 23 },
        { type: "mortar", name: "توپ آتشین", x: 265, y: 165, hp: 520, dmg: 42, range: 170, fireCd: 2.2, splash: 32, size: 23 },
        { type: "tower", name: "برج شنزار", x: 210, y: 205, hp: 500, dmg: 26, range: 150, fireCd: 0.9, size: 22 },
        { type: "wall", x: 110, y: 245, hp: 620, size: 24 },
        { type: "wall", x: 150, y: 245, hp: 620, size: 24 },
        { type: "wall", x: 190, y: 245, hp: 620, size: 24 },
        { type: "wall", x: 230, y: 245, hp: 620, size: 24 },
        { type: "wall", x: 270, y: 245, hp: 620, size: 24 },
        { type: "wall", x: 310, y: 245, hp: 620, size: 24 }
      ],
      garrison: [
        { x: 135, y: 195, hp: 360, dmg: 26, soldiers: 6000 },
        { x: 285, y: 195, hp: 360, dmg: 26, soldiers: 6000 },
        { x: 210, y: 150, hp: 400, dmg: 28, soldiers: 6000 }
      ]
    },
    {
      id: "ch4_shadow",
      chapter: 4,
      title: "کمین در جنگل سایه‌ها",
      commanderId: "shadow_commander",
      biomeColor: "#1f1d36",
      groundHex: 0x2f2b4f,
      enemySoldiers: 22000,
      recommendedSoldiers: 14000,
      lootGold: 4200,
      lootElixir: 2900,
      areaReward: 650,
      desc: "فرمانده سرزمین سایه‌ها از تاریکی جنگل تله‌های دوطبقه چیده است. برای پیروزی هم سپاه بزرگ لازم داری هم تقویت افراد در کمپ و کافه.",
      tacticTip: "در حالت اول‌شخص سه‌بعدی با سپر دفاعی از تیر برج‌ها محافظت کن و با منجنیق دیوار را بشکن!",
      structures: [
        { type: "townhall", name: "محراب سایه‌ها", x: 210, y: 95, hp: 1650, size: 35 },
        { type: "elixir", name: "مخزن ارواح", x: 115, y: 105, hp: 560, size: 22 },
        { type: "gold", name: "خزانه تاریک", x: 305, y: 105, hp: 560, size: 22 },
        { type: "tower", name: "برج جادویی", x: 120, y: 175, hp: 580, dmg: 30, range: 155, fireCd: 0.85, size: 22 },
        { type: "tower", name: "برج جادویی", x: 300, y: 175, hp: 580, dmg: 30, range: 155, fireCd: 0.85, size: 22 },
        { type: "mortar", name: "منجنیق سایه", x: 210, y: 155, hp: 620, dmg: 48, range: 175, fireCd: 2.1, splash: 36, size: 24 },
        { type: "wall", x: 145, y: 205, hp: 680, size: 24 },
        { type: "wall", x: 275, y: 205, hp: 680, size: 24 },
        { type: "wall", x: 105, y: 255, hp: 700, size: 24 },
        { type: "wall", x: 157, y: 255, hp: 700, size: 24 },
        { type: "wall", x: 210, y: 255, hp: 700, size: 24 },
        { type: "wall", x: 263, y: 255, hp: 700, size: 24 },
        { type: "wall", x: 315, y: 255, hp: 700, size: 24 }
      ],
      garrison: [
        { x: 160, y: 190, hp: 420, dmg: 31, soldiers: 7000 },
        { x: 260, y: 190, hp: 420, dmg: 31, soldiers: 7000 },
        { x: 210, y: 225, hp: 460, dmg: 34, soldiers: 8000 }
      ]
    },
    {
      id: "ch5_fire",
      chapter: 5,
      title: "ارگ آتشفشانی اژدها",
      commanderId: "fire_commander",
      biomeColor: "#3a1a1a",
      groundHex: 0x5c2620,
      enemySoldiers: 30000,
      recommendedSoldiers: 18000,
      lootGold: 6500,
      lootElixir: 4500,
      areaReward: 950,
      desc: "آخرین دژ امپراتوری در دهانه آتشفشان! فرمانده سرزمین آتش تمام قدرت جهنمی خود را برای نبرد نهایی صف‌آرایی کرده است.",
      tacticTip: "تمام نیروهای تقویت‌شده را بفرست و با آراد در نمای اول‌شخص سه‌بعدی آخرین دژ را فتح کن!",
      structures: [
        { type: "townhall", name: "تخت‌گاه آذرخش", x: 210, y: 92, hp: 2200, size: 36 },
        { type: "gold", name: "گداخته‌طلا", x: 105, y: 98, hp: 650, size: 22 },
        { type: "elixir", name: "چشمه گدازه", x: 315, y: 98, hp: 650, size: 22 },
        { type: "mortar", name: "توپ آتشفشان", x: 140, y: 155, hp: 700, dmg: 55, range: 180, fireCd: 2.0, splash: 38, size: 24 },
        { type: "mortar", name: "توپ آتشفشان", x: 280, y: 155, hp: 700, dmg: 55, range: 180, fireCd: 2.0, splash: 38, size: 24 },
        { type: "tower", name: "برج شعله", x: 105, y: 205, hp: 660, dmg: 35, range: 160, fireCd: 0.85, size: 22 },
        { type: "tower", name: "برج شعله", x: 210, y: 195, hp: 720, dmg: 38, range: 165, fireCd: 0.85, size: 23 },
        { type: "tower", name: "برج شعله", x: 315, y: 205, hp: 660, dmg: 35, range: 160, fireCd: 0.85, size: 22 },
        { type: "wall", x: 96, y: 255, hp: 820, size: 24 },
        { type: "wall", x: 141, y: 255, hp: 820, size: 24 },
        { type: "wall", x: 187, y: 255, hp: 820, size: 24 },
        { type: "wall", x: 233, y: 255, hp: 820, size: 24 },
        { type: "wall", x: 279, y: 255, hp: 820, size: 24 },
        { type: "wall", x: 324, y: 255, hp: 820, size: 24 }
      ],
      garrison: [
        { x: 145, y: 220, hp: 520, dmg: 36, soldiers: 10000 },
        { x: 275, y: 220, hp: 520, dmg: 36, soldiers: 10000 },
        { x: 210, y: 145, hp: 600, dmg: 40, soldiers: 10000 }
      ]
    }
  ];

  const STORY_EVENTS = {
    ch1_king: {
      chapterTag: "فصل ۱ • سرنوشت پادشاه شکست‌خورده",
      characterId: "defeated_king",
      characterName: "پادشاه شکست‌خورده (کیانوش)",
      img: "assets/characters/defeated_king.jpg",
      dialogue: "پادشاه پیر با زره‌ای ترک‌خورده مقابل تو زانو زده و شمشیرش را بر زمین نهاده است: «آراد... سرزمینم در آستانه نابودی است. سرنوشت من و تاجم در دستان توست. با من چه می‌کنی؟»",
      choices: [
        {
          id: "forgive",
          title: "۱. او را ببخش و به متحد خود تبدیل کن",
          hint: "+۲۵ عدالت • پادشاه به فرمانده متحد می‌پیوندد و خراج طلا می‌فرستد",
          alignmentDelta: 25,
          goldBonus: 600,
          moraleDelta: 10,
          diplomacy: "ally",
          unlockCommander: true,
          consequenceText: "کیانوش با اشک شوق پیمان وفاداری بست و پرچم آریانا را بر فراز دژ خود برافراشت."
        },
        {
          id: "imprison",
          title: "۲. او را زندانی کن و سرزمینش را تصرف کن",
          hint: "-۱۰ بی‌رحمی • +۱٬۳۰۰ طلای مصادره و کنترل مستقیم قلعه",
          alignmentDelta: -10,
          goldBonus: 1300,
          moraleDelta: -4,
          diplomacy: "conquered",
          unlockCommander: false,
          consequenceText: "پادشاه به سیاه‌چال منتقل شد و تمام خزانه دژ مرزی به پایتخت آراد سرازیر گردید."
        },
        {
          id: "depose",
          title: "۳. از قدرت برکنار کن و پادشاه دیگری منصوب کن",
          hint: "-۲۵ بی‌رحمی • +۹۰۰ طلا و +۷۰۰ اکسیر • ایجاد بیم در حاکمان همسایه",
          alignmentDelta: -25,
          goldBonus: 900,
          elixirBonus: 700,
          moraleDelta: -8,
          diplomacy: "conquered",
          unlockCommander: false,
          consequenceText: "حاکم دست‌نشانده تازه‌ای بر تخت نشست؛ سرزمین‌های مجاور از قدرت سخت‌گیرانه آراد به هراس افتادند."
        }
      ]
    },
    ch2_north: {
      chapterTag: "فصل ۲ • پیمان یخستان",
      characterId: "northern_commander",
      characterName: "فرمانده سرزمین شمال (توروالد)",
      img: "assets/characters/northern_commander.jpg",
      dialogue: "با وجود شکست ارتش ۱۵٬۰۰۰ نفری شمال، توروالد سرفرود نمی‌آورد: «اگر توان نبرد داری یا عدالت می‌فهمی، بگو با جنگجویان سرزمین یخ چه خواهی کرد؟»",
      choices: [
        {
          id: "forgive",
          title: "۱. پیمان برادری ببند و او را سردار سپاه کن",
          hint: "+۲۰ عدالت • استخدام فرمانده شمال (+۲۵٪ جان کل سپاه)",
          alignmentDelta: 20,
          goldBonus: 700,
          moraleDelta: 8,
          diplomacy: "ally",
          unlockCommander: true,
          consequenceText: "تبر توروالد اکنون در رکاب آراد می‌چرخد و سپاه شمال دیوارهای آریانا را بیمه کرده است."
        },
        {
          id: "imprison",
          title: "۲. قلعه را تصرف کن و معادن آهن شمال را بگیر",
          hint: "-۱۵ بی‌رحمی • +۱٬۷۰۰ طلای معادن یخی",
          alignmentDelta: -15,
          goldBonus: 1700,
          moraleDelta: -5,
          diplomacy: "conquered",
          unlockCommander: false,
          consequenceText: "معادن شمال تحت کنترل مستقیم آراد درآمدند و چکش‌های اسلحه‌سازی شبانه‌روز کوبیدند."
        },
        {
          id: "depose",
          title: "۳. شوراهای محلی را منحل و خراج سنگین وضع کن",
          hint: "-۳۰ بی‌رحمی • +۱٬۲۰۰ طلا و +۱٬۱۰۰ اکسیر",
          alignmentDelta: -30,
          goldBonus: 1200,
          elixirBonus: 1100,
          moraleDelta: -10,
          diplomacy: "conquered",
          unlockCommander: false,
          consequenceText: "نظم آهنین در کوهستان شمال برقرار شد و لقب مخوف آراد بر سر زبان‌ها افتاد."
        }
      ]
    },
    ch3_desert: {
      chapterTag: "فصل ۳ • عهد واحه‌های زرین",
      characterId: "desert_commander",
      characterName: "فرمانده سرزمین صحرا (سهیل)",
      img: "assets/characters/desert_commander.jpg",
      dialogue: "در میان طوفان شن، شمشیر زرین سهیل بر زمین می‌افتد: «شجاعتت را در میدان دیدم آراد. سرنوشت جاده‌های ابریشم و صحرا را تو رقم بزن.»",
      choices: [
        {
          id: "forgive",
          title: "۱. اتحاد تجاری و نظامی با شاهزاده صحرا",
          hint: "+۲۰ عدالت • استخدام فرمانده صحرا (+۲۵٪ قدرت سواره‌نظام)",
          alignmentDelta: 20,
          goldBonus: 1000,
          moraleDelta: 10,
          diplomacy: "ally",
          unlockCommander: true,
          consequenceText: "سواره‌نظام بادپای صحرا به امپراتوری پیوست و کاروان‌های زرین دوباره به راه افتادند."
        },
        {
          id: "imprison",
          title: "۲. مصادره گنجینه کاروان‌ها و الحاق واحه",
          hint: "-۱۵ بی‌رحمی • +۲٬۴۰۰ طلا",
          alignmentDelta: -15,
          goldBonus: 2400,
          moraleDelta: -6,
          diplomacy: "conquered",
          unlockCommander: false,
          consequenceText: "تمام صندوق‌های جواهر و طلای واحه به خزانه سلطنتی منتقل شد."
        },
        {
          id: "depose",
          title: "۳. برکناری سهیل و انتصاب فرماندار نظامی",
          hint: "-۲۵ بی‌رحمی • +۱٬۵۰۰ طلا و +۱٬۴۰۰ اکسیر",
          alignmentDelta: -25,
          goldBonus: 1500,
          elixirBonus: 1400,
          moraleDelta: -9,
          diplomacy: "conquered",
          unlockCommander: false,
          consequenceText: "پادگان‌های سخت‌گیر در مسیرهای صحرایی مستقر شدند."
        }
      ]
    },
    ch4_shadow: {
      chapterTag: "فصل ۴ • راز جنگل مهتاب",
      characterId: "shadow_commander",
      characterName: "فرمانده سرزمین سایه‌ها (شبح)",
      img: "assets/characters/shadow_commander.jpg",
      dialogue: "چشمان بنفش شبح از زیر کلاه تاریک می‌درخشد: «کمتر کسی از کمینگاه ما زنده بیرون آمده... یا در تاریکی به ما بپیوند یا ما را در بند بکش!»",
      choices: [
        {
          id: "forgive",
          title: "۱. عفو شبح و به‌خدمت‌گیری شبکه اطلاعاتی سایه",
          hint: "+۱۸ عدالت • استخدام فرمانده سایه‌ها (+۳۰٪ قدرت کمانداران)",
          alignmentDelta: 18,
          goldBonus: 1100,
          moraleDelta: 6,
          diplomacy: "ally",
          unlockCommander: true,
          consequenceText: "کمانداران و دیده‌بان‌های سایه اکنون چشم و گوش پنهان آراد شده‌اند."
        },
        {
          id: "imprison",
          title: "۲. پاکسازی کامل جنگل و تصرف منابع جادویی",
          hint: "-۱۸ بی‌رحمی • +۲٬۵۰۰ اکسیر و +۱٬۴۰۰ طلا",
          alignmentDelta: -18,
          goldBonus: 1400,
          elixirBonus: 2500,
          moraleDelta: -6,
          diplomacy: "conquered",
          unlockCommander: false,
          consequenceText: "چشمه‌های جادویی جنگل به تسخیر درآمد و موج تازه‌ای از اکسیر به سپاه سرازیر شد."
        },
        {
          id: "depose",
          title: "۳. جایگزینی رهبر جدید و سوزاندن دژ مخفی",
          hint: "-۳۰ بی‌رحمی • +۲٬۸۰۰ طلا",
          alignmentDelta: -30,
          goldBonus: 2800,
          moraleDelta: -10,
          diplomacy: "conquered",
          unlockCommander: false,
          consequenceText: "دژ سایه‌ها در آتش عدالت یا خشم آراد فرو ریخت."
        }
      ]
    },
    ch5_fire: {
      chapterTag: "فصل ۵ • پایان جنگ تاج‌وتخت",
      characterId: "fire_commander",
      characterName: "فرمانده سرزمین آتش (آذرخش)",
      img: "assets/characters/fire_commander.jpg",
      dialogue: "آذرخش نیزه شعله‌ورش را بر سنگ آتشفشان می‌کوبد: «اکنون تمام سرزمین آریانا پیش روی توست! به عنوان امپراتوری عادل حکومت می‌کنی یا فرمانروایی بی‌رحم و شکست‌ناپذیر؟»",
      choices: [
        {
          id: "forgive",
          title: "۱. صلح بزرگ و تاج‌گذاری امپراتوری متحد آریانا",
          hint: "+۳۰ عدالت • استخدام فرمانده آتش (+۳۵٪ قدرت منجنیق) • پایان طلایی عدالت",
          alignmentDelta: 30,
          goldBonus: 2500,
          elixirBonus: 1500,
          moraleDelta: 15,
          diplomacy: "ally",
          unlockCommander: true,
          consequenceText: "پنج سرزمین زیر پرچم صلح و عظمت آراد متحد شدند؛ نام تو به عنوان «سلطان دادگر آریانا» جاودانه شد!"
        },
        {
          id: "imprison",
          title: "۲. زنجیر کردن آذرخش و اعلام سلطنت مطلق",
          hint: "-۲۰ بی‌رحمی • +۴٬۵۰۰ طلا • پایان سلطنت آهنین",
          alignmentDelta: -20,
          goldBonus: 4500,
          moraleDelta: -8,
          diplomacy: "conquered",
          unlockCommander: false,
          consequenceText: "آخرین رقیب در زنجیر کشیده شد و امپراتوری آهنین آراد بر تمام جهان سایه افکند."
        },
        {
          id: "depose",
          title: "۳. ویرانی ارگ آتشفشان و فرمانروایی با رعب و وحشت",
          hint: "-۳۵ بی‌رحمی • +۳٬۵۰۰ طلا و +۳٬۰۰۰ اکسیر • پایان فرمانروای بی‌رحم",
          alignmentDelta: -35,
          goldBonus: 3500,
          elixirBonus: 3000,
          moraleDelta: -15,
          diplomacy: "conquered",
          unlockCommander: false,
          consequenceText: "هیچ پادشاهی یارای نافرمانی از نام «آراد خون‌شکن» را ندارد؛ سرنوشت امپراتوری با آتش نوشته شد."
        }
      ]
    }
  };

  window.AradEmpire.Data = {
    CAPITALS,
    TERRITORY_TIERS,
    BUILDING_DEFS,
    TROOP_DEFS,
    CAFE_BOOSTS,
    ARMOR_TIERS,
    WEAPON_TIERS,
    COMMANDER_DEFS,
    CAMPAIGNS,
    STORY_EVENTS
  };
})();
