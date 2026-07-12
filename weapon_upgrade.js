// =========================================================
//  SYSTÈME D'AMÉLIORATION DES ARMES — module additif
//  Ce fichier se charge APRÈS testpanic.js et vient étendre
//  le jeu sans toucher au fichier original.
// =========================================================
(function () {
  'use strict';

  // ---------------------------------------------------------
  //  DONNÉES : coûts, descriptions
  // ---------------------------------------------------------
  const WEAPON_UPGRADE_COSTS = {
    default: 50, shotgun: 100, crossbow: 80, sniper: 100, bazooka: 150, trap: 50
  };

  const WEAPON_UPGRADE_LABELS = {
    default: '🔫 Arme de base', shotgun: '💥 Shotgun', crossbow: '🏹 Arbalète',
    sniper: '🎯 Sniper', bazooka: '💣 Bazooka', trap: '🪤 Piège à ours explosif'
  };

  const WEAPON_UPGRADE_DESCS = {
    default: [
      "Augmente la vitesse de déplacement de 10%.",
      "Augmente la vitesse de tir de 10%.",
      "Augmente la vitesse de rechargement de 10%.",
      "Augmente les dégâts de 2 points.",
      "Vos tirs ont 5% de chance de mettre le feu à l'ennemi touché, infligeant 3 dégâts/seconde pendant 3 secondes.",
      "Augmente la vitesse de déplacement de 10% supplémentaire.",
      "Augmente la vitesse de tir de 10% supplémentaire.",
      "Augmente la vitesse de rechargement de 10% supplémentaire.",
      "Augmente les dégâts de 2 points supplémentaire.",
      "Augmente les dégâts de l'effet de feu de 3 points et sa durée de 3 secondes supplémentaire."
    ],
    shotgun: [
      "Augmente le nombre de projectiles tirés de 1.",
      "Augmente la vitesse de rechargement de 10%.",
      "Augmente la portée des projectiles de 10%.",
      "Augmente les dégâts de 1 point par projectile.",
      "Chaque fragment a 5% de chance de transpercer 1 ennemi supplémentaire.",
      "Augmente la capacité du chargeur de 1.",
      "Augmente le nombre de projectiles tirés de 1 supplémentaire.",
      "Réduit de 15% le coût des munitions du shotgun en magasin.",
      "Augmente les dégâts de 1 point supplémentaire par projectile.",
      "Augmente les chances de transpercer un ennemi de 10% supplémentaire."
    ],
    crossbow: [
      "Augmente la vitesse de rechargement de 10%.",
      "Augmente la vitesse de déplacement de 10% (en plus du bonus de base).",
      "Augmente la capacité du chargeur de 1.",
      "Augmente les dégâts de base de 5 points.",
      "Vos tirs ont 5% de chance de ne pas consommer de munition.",
      "Augmente la vitesse de rechargement de 10% supplémentaire.",
      "Augmente la vitesse de déplacement de 10% supplémentaire (en plus du bonus de base).",
      "Réduit de 15% le coût des munitions de l'arbalète en magasin.",
      "Augmente les dégâts de 5 points supplémentaire.",
      "Augmente de 10% supplémentaire les chances de ne pas consommer de munition."
    ],
    sniper: [
      "Augmente la vitesse de tir de 10%.",
      "Augmente la zone d'impact de 10%.",
      "Augmente le nombre d'ennemis transpercés de 1.",
      "Augmente les dégâts de base de 5 points.",
      "Vos tirs ont 5% de chance de tuer instantanément l'ennemi touché directement.",
      "Augmente la vitesse de rechargement de 10%.",
      "Augmente la capacité du chargeur de 2.",
      "Réduit de 15% le coût des munitions du sniper en magasin.",
      "Augmente les dégâts de base de 5 points supplémentaire.",
      "Augmente la zone d'impact de 10% supplémentaire et les chances de one-shot de 5% supplémentaire."
    ],
    bazooka: [
      "Augmente la zone d'impact de 10%.",
      "Réduit la baisse de vitesse de déplacement de 15%.",
      "Augmente la portée du tir de 10%.",
      "Augmente les dégâts de base de 20 points.",
      "Crée un cercle de feu dans la zone d'impact infligeant 10 dégâts/seconde pendant 5 secondes.",
      "Augmente la vitesse de rechargement de 10%.",
      "Augmente la zone d'impact de 10% supplémentaire.",
      "Réduit de 15% le coût des munitions du bazooka en magasin.",
      "Augmente les dégâts de base de 30 points supplémentaire.",
      "Augmente les dégâts du cercle de feu de 10 points supplémentaire."
    ],
    trap: [
      "Augmente la zone d'explosion de 10%.",
      "Augmente la durée d'étourdissement de 1 seconde.",
      "Augmente les dégâts de base de 10 points.",
      "Augmente la zone d'explosion de 10% supplémentaire.",
      "5% de chance de déclencher une seconde explosion (double dégâts).",
      "Réduit de 10% le prix en magasin.",
      "Augmente la durée d'étourdissement de 1 seconde supplémentaire.",
      "Augmente les dégâts de base de 10 points supplémentaire.",
      "Réduit le prix de 10% supplémentaire supplémentaire.",
      "Augmente de 10% les chances de double explosion supplémentaire."
    ]
  };

  const UPGRADE_IDS = ['default', 'shotgun', 'crossbow', 'sniper', 'bazooka', 'trap'];
  const STORAGE_KEY = 'arbresColereWeaponUpgrades';

  let weaponUpgradeLevels = { default: 0, shotgun: 0, crossbow: 0, sniper: 0, bazooka: 0, trap: 0 };
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) Object.assign(weaponUpgradeLevels, JSON.parse(stored));
  } catch (e) {}

  function saveWeaponUpgradeLevels() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(weaponUpgradeLevels)); } catch (e) {}
  }

  function getUpgLevel(id) { return weaponUpgradeLevels[id] || 0; }
  function getUpgCost(id, level) { return WEAPON_UPGRADE_COSTS[id] * level; }

  // ---------------------------------------------------------
  //  ÉTATS DÉRIVÉS (effets qui ne sont pas de simples champs
  //  numériques mutables dans WEAPON_CONFIGS)
  // ---------------------------------------------------------
  const defaultUpgradeState  = { dmgFlat: 0, speedFrac: 0, fireRateFrac: 0, igniteChance: 0, igniteDmg: 0, igniteDur: 0 };
  const shotgunUpgradeState  = { pierceChance: 0 };
  const crossbowUpgradeState = { freeAmmoChance: 0 };
  const sniperUpgradeState   = { oneShotChance: 0 };
  const bazookaUpgradeState  = { fireRingActive: false, fireRingDmg: 0 };
  const trapUpgradeState     = { doubleExplosionChance: 0 };

  function recomputeDerivedStates() {
    const dl = getUpgLevel('default');
    defaultUpgradeState.dmgFlat      = (dl >= 4 ? 2 : 0) + (dl >= 9 ? 2 : 0);
    defaultUpgradeState.speedFrac    = (dl >= 1 ? 0.05 : 0) + (dl >= 6 ? 0.10 : 0);
    defaultUpgradeState.fireRateFrac = (dl >= 2 ? 0.05 : 0) + (dl >= 7 ? 0.10 : 0);
    defaultUpgradeState.igniteChance = (dl >= 5 ? 0.05 : 0);
    defaultUpgradeState.igniteDmg    = (dl >= 5 ? 3 : 0) + (dl >= 10 ? 3 : 0);
    defaultUpgradeState.igniteDur    = (dl >= 5 ? 3 : 0) + (dl >= 10 ? 3 : 0);

    const sl = getUpgLevel('shotgun');
    shotgunUpgradeState.pierceChance = (sl >= 5 ? 0.05 : 0) + (sl >= 10 ? 0.10 : 0);

    const cl = getUpgLevel('crossbow');
    crossbowUpgradeState.freeAmmoChance = (cl >= 5 ? 0.05 : 0) + (cl >= 10 ? 0.10 : 0);

    const nl = getUpgLevel('sniper');
    sniperUpgradeState.oneShotChance = (nl >= 5 ? 0.05 : 0) + (nl >= 10 ? 0.10 : 0);

    const bl = getUpgLevel('bazooka');
    bazookaUpgradeState.fireRingActive = bl >= 5;
    bazookaUpgradeState.fireRingDmg    = (bl >= 5 ? 10 : 0) + (bl >= 10 ? 10 : 0);

    const tl = getUpgLevel('trap');
    trapUpgradeState.doubleExplosionChance = (tl >= 5 ? 0.05 : 0) + (tl >= 10 ? 0.10 : 0);
  }

  // ---------------------------------------------------------
  //  MUTATION DES CONFIGS D'ARMES (champs numériques simples)
  //  On recalcule toujours depuis une copie de base, jamais
  //  de façon incrémentale, pour éviter tout cumul erroné.
  // ---------------------------------------------------------
  let BASE_CFG = null;
  let BASE_AMMO_PRICES = null;

  function snapshotBaseConfigs() {
    if (BASE_CFG) return;
    BASE_CFG = JSON.parse(JSON.stringify(WEAPON_CONFIGS));
    BASE_AMMO_PRICES = {};
    for (const w of SHOP_WEAPONS) BASE_AMMO_PRICES[w.id] = w.ammoPrice;
  }

  function recomputeWeaponConfig(id) {
    const lv = getUpgLevel(id);
    const base = BASE_CFG[id];
    const cfg = WEAPON_CONFIGS[id];
    if (!base || !cfg) return;

    if (id === 'default') {
      cfg.reloadTime = base.reloadTime * (1 - ((lv >= 3 ? 0.10 : 0) + (lv >= 8 ? 0.10 : 0)));
    } else if (id === 'shotgun') {
      cfg.pellets      = base.pellets + (lv >= 1 ? 1 : 0) + (lv >= 7 ? 1 : 0);
      cfg.reloadTime    = base.reloadTime * (1 - (lv >= 2 ? 0.10 : 0));
      cfg.pelletLife    = base.pelletLife * (1 + (lv >= 3 ? 0.10 : 0));
      cfg.baseDmg       = base.baseDmg + (lv >= 4 ? 1 : 0) + (lv >= 9 ? 1 : 0);
      cfg.magazineSize  = base.magazineSize + (lv >= 6 ? 1 : 0);
      const ammoW = SHOP_WEAPONS.find(w => w.id === 'shotgun');
      if (ammoW) ammoW.ammoPrice = Math.round(BASE_AMMO_PRICES.shotgun * (1 - (lv >= 8 ? 0.15 : 0)));
    } else if (id === 'crossbow') {
      cfg.reloadTime   = base.reloadTime * (1 - ((lv >= 1 ? 0.10 : 0) + (lv >= 6 ? 0.10 : 0)));
      cfg.speedBonus   = base.speedBonus + (lv >= 2 ? 0.10 : 0) + (lv >= 7 ? 0.10 : 0);
      cfg.magazineSize = base.magazineSize + (lv >= 3 ? 1 : 0);
      cfg.baseDmg      = base.baseDmg + (lv >= 4 ? 5 : 0) + (lv >= 9 ? 5 : 0);
      const ammoW = SHOP_WEAPONS.find(w => w.id === 'crossbow');
      if (ammoW) ammoW.ammoPrice = Math.round(BASE_AMMO_PRICES.crossbow * (1 - (lv >= 8 ? 0.15 : 0)));
    } else if (id === 'sniper') {
      cfg.shootCooldownOverride = base.shootCooldownOverride * (1 - (lv >= 1 ? 0.10 : 0));
      cfg.zoneDmgRadius = base.zoneDmgRadius * (1 + (lv >= 2 ? 0.10 : 0) + (lv >= 10 ? 0.10 : 0));
      cfg.piercePlus    = base.piercePlus + (lv >= 3 ? 1 : 0);
      cfg.baseDmg       = base.baseDmg + (lv >= 4 ? 5 : 0) + (lv >= 9 ? 5 : 0);
      cfg.reloadTime    = base.reloadTime * (1 - (lv >= 6 ? 0.10 : 0));
      cfg.magazineSize  = base.magazineSize + (lv >= 7 ? 2 : 0);
      const ammoW = SHOP_WEAPONS.find(w => w.id === 'sniper');
      if (ammoW) ammoW.ammoPrice = Math.round(BASE_AMMO_PRICES.sniper * (1 - (lv >= 8 ? 0.15 : 0)));
    } else if (id === 'bazooka') {
      cfg.explosionRadius = base.explosionRadius * (1 + (lv >= 1 ? 0.10 : 0) + (lv >= 7 ? 0.10 : 0));
      cfg.speedMinus      = base.speedMinus * (1 - (lv >= 2 ? 0.15 : 0));
      cfg.bulletLife      = base.bulletLife * (1 + (lv >= 3 ? 0.10 : 0));
      cfg.baseDmg         = base.baseDmg + (lv >= 4 ? 20 : 0) + (lv >= 9 ? 30 : 0);
      cfg.reloadTime      = base.reloadTime * (1 - (lv >= 6 ? 0.10 : 0));
      const ammoW = SHOP_WEAPONS.find(w => w.id === 'bazooka');
      if (ammoW) ammoW.ammoPrice = Math.round(BASE_AMMO_PRICES.bazooka * (1 - (lv >= 8 ? 0.15 : 0)));
    } else if (id === 'trap') {
      cfg.explosionRadius = base.explosionRadius * (1 + (lv >= 1 ? 0.10 : 0) + (lv >= 4 ? 0.10 : 0));
      cfg.stunDuration    = base.stunDuration + (lv >= 2 ? 1 : 0) + (lv >= 7 ? 1 : 0);
      cfg.baseDmg         = base.baseDmg + (lv >= 3 ? 10 : 0) + (lv >= 8 ? 10 : 0);
      const ammoW = SHOP_WEAPONS.find(w => w.id === 'trap');
      if (ammoW) ammoW.ammoPrice = Math.round(BASE_AMMO_PRICES.trap * (1 - (lv >= 6 ? 0.10 : 0) - (lv >= 9 ? 0.10 : 0)));
    }
  }

  function recomputeAll() {
    snapshotBaseConfigs();
    for (const id of UPGRADE_IDS) recomputeWeaponConfig(id);
    recomputeDerivedStates();
  }

  function buyUpgrade(id) {
    const lv = getUpgLevel(id);
    if (lv >= 10) return false;
    const cost = getUpgCost(id, lv + 1);
    if (typeof totalMoney === 'undefined' || totalMoney < cost) return false;
    totalMoney -= cost;
    weaponUpgradeLevels[id] = lv + 1;
    saveWeaponUpgradeLevels();
    if (typeof saveTotalMoney === 'function') saveTotalMoney();
    recomputeAll();
    return true;
  }

  // ---------------------------------------------------------
  //  ATTENTE QUE LE JEU SOIT CHARGÉ AVANT DE PATCHER
  // ---------------------------------------------------------
  function whenReady(cb) {
    if (typeof WEAPON_CONFIGS !== 'undefined' && typeof SHOP_WEAPONS !== 'undefined' &&
        typeof computedAttackDmg === 'function') {
      cb();
    } else {
      setTimeout(() => whenReady(cb), 20);
    }
  }

  whenReady(function () {
    recomputeAll();


    // -------------------------------------------------------
    //  CHEAT — "addmoney<valeur>" + Entrée
    // -------------------------------------------------------
    let cheatMoneyBuffer = '';
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        const match = cheatMoneyBuffer.match(/addmoney(\d+)$/i);
        if (match) {
          const amount = parseInt(match[1], 10);
          if (!isNaN(amount) && amount > 0) {
            totalMoney += amount;
            if (typeof saveTotalMoney === 'function') saveTotalMoney();
            displayedTotalMoney = totalMoney;
            if (typeof updateMoneyHUD === 'function') updateMoneyHUD();
            if (typeof updateShopMoneyDisplay === 'function') updateShopMoneyDisplay();
            if (typeof showWaveAnnounce === 'function') showWaveAnnounce('💰 +' + amount + ' $ (CHEAT)');
          }
        }
        cheatMoneyBuffer = '';
        return;
      }
      if (e.key.length === 1 && /[a-z0-9]/i.test(e.key)) {
        cheatMoneyBuffer += e.key.toLowerCase();
        if (cheatMoneyBuffer.length > 30) cheatMoneyBuffer = cheatMoneyBuffer.slice(-30);
      } else if (e.key === 'Backspace') {
        cheatMoneyBuffer = cheatMoneyBuffer.slice(0, -1);
      }
    });

    // -------------------------------------------------------
    //  WRAPPERS LÉGERS SUR LES STATS DE BASE
    // -------------------------------------------------------
    const _origComputedAttackDmg = computedAttackDmg;
    computedAttackDmg = function () {
      let val = _origComputedAttackDmg();
      if (currentWeapon === 'default') val += defaultUpgradeState.dmgFlat;
      return val;
    };

    const _origComputedPlayerSpeed = computedPlayerSpeed;
    computedPlayerSpeed = function () {
      let val = _origComputedPlayerSpeed();
      if (currentWeapon === 'default' && defaultUpgradeState.speedFrac > 0) {
        val = val * (1 + defaultUpgradeState.speedFrac);
      }
      return val;
    };

    const _origComputedShootCooldown = computedShootCooldown;
    computedShootCooldown = function () {
      let val = _origComputedShootCooldown();
      if (currentWeapon === 'default' && !cheatActive && defaultUpgradeState.fireRateFrac > 0) {
        val = val / (1 + defaultUpgradeState.fireRateFrac);
      }
      return val;
    };

    // -------------------------------------------------------
    //  SHOTGUN — chance de perforation supplémentaire
    // -------------------------------------------------------
    const _origFireShotgun = fireShotgun;
    fireShotgun = function () {
      const before = bullets.length;
      _origFireShotgun();
      if (shotgunUpgradeState.pierceChance > 0) {
        for (let i = before; i < bullets.length; i++) {
          const b = bullets[i];
          if (b && b.isShotgunPellet && Math.random() < shotgunUpgradeState.pierceChance) {
            b.pierce = (b.pierce || 0) + 1;
          }
        }
      }
    };

    // -------------------------------------------------------
    //  ARBALÈTE — chance de ne pas consommer de munition
    // -------------------------------------------------------
    const _origFireCrossbow = fireCrossbow;
    fireCrossbow = function () {
      const mag = weaponMagazines['crossbow'];
      const before = mag ? mag.current : null;
      _origFireCrossbow();
      if (mag && before !== null && crossbowUpgradeState.freeAmmoChance > 0) {
        const consumed = before - mag.current;
        if (consumed > 0 && Math.random() < crossbowUpgradeState.freeAmmoChance) {
          mag.current = Math.min(WEAPON_CONFIGS.crossbow.magazineSize, mag.current + 1);
          // Annule le rechargement si celui-ci vient d'être lancé alors que
          // la munition remboursée rend le chargeur non-vide.
          if (mag.current > 0 && reloadState.isReloading && reloadState.weapon === 'crossbow') {
            reloadState.isReloading = false;
            reloadState.timer       = 0;
            reloadState.weapon      = null;
          }
          if (typeof updateHUD === 'function') updateHUD();
        }
      }
    };

    // -------------------------------------------------------
    //  PIÈGE À OURS — double explosion
    // -------------------------------------------------------
    const _origExplodeBearTrap = explodeBearTrap;
    let _trapDoubleInProgress = false;
    explodeBearTrap = function (trap) {
      _origExplodeBearTrap(trap);
      if (!_trapDoubleInProgress && trapUpgradeState.doubleExplosionChance > 0 &&
          Math.random() < trapUpgradeState.doubleExplosionChance) {
        _trapDoubleInProgress = true;
        setTimeout(() => {
          _trapDoubleInProgress = false;
          try { _origExplodeBearTrap(trap); } catch (e) {}
        }, 250);
      }
    };

    // -------------------------------------------------------
    //  UPDATE — étourdissement sniper, cercle de feu bazooka,
    //  effet de feu de l'arme par défaut
    // -------------------------------------------------------
    let fireRingZones = [];
    window.fireRingZones = fireRingZones;
    const _origUpdate = update;
    update = function (dt) {
      const beforeSF = (typeof sniperZoneFlashes !== 'undefined') ? sniperZoneFlashes.length : 0;
      const beforeBE = (typeof bazookaExplosions !== 'undefined') ? bazookaExplosions.length : 0;
      const beforeP  = (typeof particles !== 'undefined') ? particles.length : 0;

      _origUpdate(dt);

      // --- One-shot sniper (remplace l'étourdissement) ---
      // Se déclenche uniquement sur la cible directement touchée par la balle,
      // pas sur les ennemis pris dans la zone de dégâts secondaire.
      // --- One-shot sniper (utilise la même logique que le laser) ---
      if (sniperUpgradeState.oneShotChance > 0 && typeof sniperZoneFlashes !== 'undefined') {
        for (let i = beforeSF; i < sniperZoneFlashes.length; i++) {
          const f = sniperZoneFlashes[i];
          if (Math.random() >= sniperUpgradeState.oneShotChance) continue;
          for (let ti = trees.length - 1; ti >= 0; ti--) {
            const t = trees[ti];
            if (t.hp <= 0 || t.dying) continue;
            const dist = Math.hypot(t.x - f.x, t.y - f.y);
            if (dist <= t.r + 4) {
              t.skipAsh = true;
              if (typeof triggerElectrocution === 'function') triggerElectrocution(t);
              break; // une seule cible one-shot par tir
            }
          }
        }
      }

      // --- Création du cercle de feu du bazooka ---
      if (bazookaUpgradeState.fireRingActive && typeof bazookaExplosions !== 'undefined') {
        for (let i = beforeBE; i < bazookaExplosions.length; i++) {
          const e = bazookaExplosions[i];
          if (e.isFlash) continue;
          fireRingZones.push({ x: e.x, y: e.y, radius: e.maxRadius, dmgPerSec: bazookaUpgradeState.fireRingDmg, timeLeft: 5, tick: 0 });
        }
      }

      // --- Tick des cercles de feu ---
      if (fireRingZones.length && gameRunning) {
        for (let i = fireRingZones.length - 1; i >= 0; i--) {
          const z = fireRingZones[i];
          z.timeLeft -= dt;
          z.tick += dt;
          if (z.tick >= 1) {
            z.tick -= 1;
            for (let ti = trees.length - 1; ti >= 0; ti--) {
              const t = trees[ti];
              if (Math.hypot(t.x - z.x, t.y - z.y) <= z.radius + t.r) {
                t.hp -= z.dmgPerSec;
                if (typeof spawnParticles === 'function') spawnParticles(t.x, t.y, '#ff5500', 3);
                if (t.hp <= 0 && typeof onTreeKilled === 'function') onTreeKilled(t, ti);
              }
            }
          }
          if (z.timeLeft <= 0) fireRingZones.splice(i, 1);
        }
      }

      // --- Effet de feu (arme par défaut) : détection via les étincelles
      //     vertes standards générées à chaque impact ---
      if (defaultUpgradeState.igniteChance > 0 && currentWeapon === 'default' &&
          typeof particles !== 'undefined' && gameRunning) {
        for (let i = beforeP; i < particles.length; i++) {
          const p = particles[i];
          if (p.color !== '#7fff7f') continue;
          for (let ti = trees.length - 1; ti >= 0; ti--) {
            const t = trees[ti];
            if (t.hp <= 0 || t.igniteTimer > 0) continue;
            if (Math.hypot(t.x - p.x, t.y - p.y) < 40) {
              if (Math.random() < defaultUpgradeState.igniteChance) {
                t.igniteTimer     = defaultUpgradeState.igniteDur;
                t.igniteDmgPerSec = defaultUpgradeState.igniteDmg;
                t.igniteTick      = 0;
              }
              break;
            }
          }
        }
      }

      // --- Tick de l'effet de feu ---
      if (gameRunning) {
        for (let ti = trees.length - 1; ti >= 0; ti--) {
          const t = trees[ti];
          if (t.igniteTimer > 0) {
            t.igniteTimer -= dt;
            t.igniteTick = (t.igniteTick || 0) + dt;
            if (t.igniteTick >= 1) {
              t.igniteTick -= 1;
              t.hp -= (t.igniteDmgPerSec || 3);
              if (typeof spawnParticles === 'function') spawnParticles(t.x, t.y, '#ff8800', 4);
              if (t.hp <= 0 && typeof onTreeKilled === 'function') onTreeKilled(t, ti);
            }
            if (t.igniteTimer <= 0) t.igniteTimer = 0;
          }
        }
      }
    };

    // -------------------------------------------------------
    //  DESSIN DES CERCLES DE FEU (bazooka) — greffé sur la boucle
    // -------------------------------------------------------
    const _origLoop = loop;
    loop = function (ts) {
      _origLoop(ts);
      if (fireRingZones.length) {
        ctx.save();
        for (const z of fireRingZones) {
          const a = Math.max(0, Math.min(1, z.timeLeft / 5));
          ctx.beginPath();
          ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,100,0,' + (0.12 * a) + ')';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,140,0,' + (0.5 * a) + ')';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      }
    };

    // -------------------------------------------------------
    //  UI — TOOLTIP FLOTTANT PARTAGÉ
    // -------------------------------------------------------
    let tooltipEl = null;
    function ensureTooltip() {
      if (tooltipEl) return tooltipEl;
      tooltipEl = document.createElement('div');
      tooltipEl.className = 'upg-tooltip';
      document.body.appendChild(tooltipEl);
      return tooltipEl;
    }
    function showTooltip(target, html) {
      const el = ensureTooltip();
      el.innerHTML = html;
      el.style.display = 'block';
      const r = target.getBoundingClientRect();
      const elW = el.offsetWidth;
      let left = r.left + r.width / 2 - elW / 2;
      left = Math.max(8, Math.min(window.innerWidth - elW - 8, left));
      el.style.left = left + 'px';
      el.style.top = (r.top - el.offsetHeight - 10) + 'px';
    }
    function hideTooltip() {
      if (tooltipEl) tooltipEl.style.display = 'none';
    }

    // -------------------------------------------------------
    //  UI — CONSTRUCTION D'UN BLOC D'AMÉLIORATION POUR UNE ARME
    // -------------------------------------------------------
    function buildUpgradeBlock(id) {
      const lv = getUpgLevel(id);
      const descs = WEAPON_UPGRADE_DESCS[id];
      const wrap = document.createElement('div');
      wrap.className = 'weapon-upgrade-block';

      const title = document.createElement('div');
      title.className = 'upg-title';
      title.textContent = '| AMÉLIORATIONS';
      wrap.appendChild(title);

      const row = document.createElement('div');
      row.className = 'upg-row';

      const track = document.createElement('div');
      track.className = 'upg-track';

      for (let i = 0; i < 10; i++) {
        const level = i + 1;
        const cell = document.createElement('div');
        cell.className = 'upg-cell';
        if (level <= lv) cell.classList.add('filled');
        else if (level === lv + 1) cell.classList.add('next');
        else cell.classList.add('locked');

        cell.addEventListener('mouseenter', () => {
          let html;
          if (level <= lv) {
            html = '<b>Niveau ' + level + ' (acquis)</b><br>' + descs[i];
          } else if (level === lv + 1) {
            const cost = getUpgCost(id, level);
            html = '<b>Niveau ' + level + ' — 💰 ' + cost + '</b><br>' + descs[i];
          } else {
            html = '<b>Niveau ' + level + '</b><br>' + descs[i] +
              '<br><span style="color:#ff8888;">Débloquez d\'abord le niveau ' + (level - 1) + '.</span>';
          }
          showTooltip(cell, html);
        });
        cell.addEventListener('mouseleave', hideTooltip);

        if (level === lv + 1) {
          cell.addEventListener('click', () => {
            if (buyUpgrade(id)) {
              hideTooltip();
              renderShopUpgrades();
              if (typeof updateShopMoneyDisplay === 'function') updateShopMoneyDisplay();
              if (typeof updateHUD === 'function') updateHUD();
            }
          });
        }

        track.appendChild(cell);
      }
      row.appendChild(track);

      const priceEl = document.createElement('div');
      priceEl.className = 'upg-price';
      if (lv >= 10) {
        priceEl.innerHTML = '<span class="upg-max">NIVEAU MAX</span>';
      } else {
        const cost = getUpgCost(id, lv + 1);
        const afford = (typeof totalMoney !== 'undefined' && totalMoney >= cost);
        priceEl.innerHTML = 'Prochain niveau<br><b style="color:' + (afford ? '#ffcc00' : '#aa6666') + ';">💰 ' + cost + '</b>';
      }
      row.appendChild(priceEl);

      wrap.appendChild(row);
      return wrap;
    }

    // -------------------------------------------------------
    //  SURCHARGE COMPLÈTE DE renderShop()
    // -------------------------------------------------------
    function renderShopUpgrades() {
      if (typeof updateShopMoneyDisplay === 'function') updateShopMoneyDisplay();
      const list = document.getElementById('shop-list');
      if (!list) return;
      list.innerHTML = '';

      // --- Arme par défaut, toujours en premier, toujours possédée ---
      const defRow = document.createElement('div');
      defRow.className = 'shop-row owned';
      const defIcon = document.createElement('div');
      defIcon.className = 'shop-icon';
      defIcon.textContent = '🔫';
      defRow.appendChild(defIcon);
      const defInfo = document.createElement('div');
      defInfo.className = 'shop-info';
      defInfo.style.flex = '1';
      defInfo.innerHTML =
        '<div class="si-name">ARME DE BASE</div>' +
        '<div class="si-desc">Votre arme de départ, disponible dès le début. Elle peut être améliorée immédiatement.</div>' +
        '<div class="si-owned">✅ TOUJOURS DISPONIBLE</div>';
      defInfo.appendChild(buildUpgradeBlock('default'));
      defRow.appendChild(defInfo);
      list.appendChild(defRow);

      // --- Armes du magasin ---
      SHOP_WEAPONS.forEach(w => {
        const owned = w.consumableOnly ? true : ownedWeapons[w.id];
        const row = document.createElement('div');
        row.className = 'shop-row' + (owned && !w.consumableOnly ? ' owned' : '');

        const icon = document.createElement('div');
        icon.className = 'shop-icon';
        icon.textContent = w.icon;
        row.appendChild(icon);

        const info = document.createElement('div');
        info.className = 'shop-info';
        let buyHtml = '';
        if (w.consumableOnly) {
          buyHtml = '';
        } else if (owned) {
          buyHtml = '<div class="si-owned">✅ POSSÉDÉE</div>';
        } else {
          const canAfford = totalMoney >= w.price;
          buyHtml = '<button class="si-buy" ' + (canAfford ? '' : 'disabled') + ' data-buy-weapon="' + w.id + '">' +
            (canAfford ? 'ACHETER — 💰 ' + w.price : '🔒 PAS ASSEZ (💰 ' + w.price + ')') + '</button>';
        }
        info.innerHTML =
          '<div class="si-name">' + w.name + '</div>' +
          '<div class="si-desc">' + w.desc + '</div>' +
          '<div class="si-stats">' + w.stats().join('<br>') + '</div>' +
          buyHtml;
        if (owned) info.appendChild(buildUpgradeBlock(w.id));
        row.appendChild(info);

        const ammo = document.createElement('div');
        ammo.className = 'shop-ammo' + (owned ? '' : ' locked');
        const currentStock = ammoStock[w.id] || 0;
        const canBuyAmmo = owned && totalMoney >= w.ammoPrice;
        ammo.innerHTML =
          '<div class="sa-label">MUNITIONS</div>' +
          '<div class="sa-count">' + (owned ? currentStock + ' en stock' : "Débloquez l'arme d'abord") + '</div>' +
          '<div class="sa-btns">' +
          '<button class="sa-buy" ' + (canBuyAmmo ? '' : 'disabled') + ' data-buy-ammo="' + w.id + '" data-qty="1">+1 — 💰 ' + w.ammoPrice + '</button>' +
          '<button class="sa-buy" ' + ((owned && totalMoney >= w.ammoPrice * 10) ? '' : 'disabled') + ' data-buy-ammo="' + w.id + '" data-qty="10">+10 — 💰 ' + (w.ammoPrice * 10) + '</button>' +
          '</div>';
        row.appendChild(ammo);

        list.appendChild(row);
      });

      list.querySelectorAll('[data-buy-weapon]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-buy-weapon');
          const w = SHOP_WEAPONS.find(x => x.id === id);
          if (!w || ownedWeapons[id] || totalMoney < w.price) return;
          totalMoney -= w.price;
          ownedWeapons[id] = true;
          saveTotalMoney(); saveOwnedWeapons();
          renderShopUpgrades();
          const key = WEAPON_KEY_LABELS[id];
          if (key && typeof showKeyBindPopup === 'function') {
            showKeyBindPopup(
              w.icon + ' <b>' + w.name + '</b> achetée !<br>' +
              '<span style="font-size:16px;color:#fff;">Appuyez sur ' +
              '<span style="color:#44ff44;">[' + key + ']</span> pour l\'équiper</span>'
            );
          }
        });
      });

      list.querySelectorAll('[data-buy-ammo]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id  = btn.getAttribute('data-buy-ammo');
          const qty = parseInt(btn.getAttribute('data-qty'), 10);
          const w   = SHOP_WEAPONS.find(x => x.id === id);
          if (!w) return;
          if (!w.consumableOnly && !ownedWeapons[id]) return;
          const cost = w.ammoPrice * qty;
          if (totalMoney < cost) return;
          totalMoney -= cost;
          ammoStock[id] = (ammoStock[id] || 0) + qty;
          saveTotalMoney(); saveAmmoStock();
          renderShopUpgrades();
        });
      });
    }

    // Remplace la fonction d'origine par notre version enrichie
    renderShop = renderShopUpgrades;

    // Si le magasin est déjà affiché au moment où ce script se charge, on rafraîchit
    const shopScreen = document.getElementById('shop-screen');
    if (shopScreen && shopScreen.style.display === 'flex') renderShopUpgrades();
  });
})();