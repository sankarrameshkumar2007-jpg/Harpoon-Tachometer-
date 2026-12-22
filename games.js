const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// Lightweight Web Audio synth for zero-dependency sound effects
const sfx = {
  ctx: null,
  ensure() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  },
  play(freq, endFreq, duration, type = "sine", gain = 0.08) {
    this.ensure();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  },
  shoot() { this.play(520, 180, 0.12, "triangle", 0.08); },
  latch() { this.play(320, 640, 0.09, "square", 0.06); },
  snap() { this.play(260, 55, 0.25, "sawtooth", 0.11); },
  hit() { this.play(150, 45, 0.18, "sawtooth", 0.1); },
  win() {
    this.play(523, 659, 0.16, "triangle", 0.09);
    setTimeout(() => this.play(659, 784, 0.18, "triangle", 0.09), 140);
    setTimeout(() => this.play(784, 1046, 0.28, "triangle", 0.1), 280);
  },
  lose() {
    this.play(240, 140, 0.22, "sawtooth", 0.08);
    setTimeout(() => this.play(180, 90, 0.3, "sawtooth", 0.08), 180);
  },
};
const mainMenu = document.getElementById("mainMenu");
const startBtn = document.getElementById("startBtn");
const level1Btn = document.getElementById("level1Btn");
const level2Btn = document.getElementById("level2Btn");
const level3Btn = document.getElementById("level3Btn");
const level4Btn = document.getElementById("level4Btn");
const level5Btn = document.getElementById("level5Btn");

function createStars(count) {
  return Array.from({ length: count }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    radius: Math.random() * 1.8 + 0.4,
    speed: Math.random() * 25 + 6,
    alpha: Math.random() * 0.65 + 0.35,
    twinkleOffset: Math.random() * Math.PI * 2,
  }));
}

function createClouds(count) {
  return Array.from({ length: count }, (_, i) => {
    const layer = i % 2; // 0 = far, 1 = near
    return {
      x: Math.random() * (canvas.width + 200) - 100,
      y: layer === 0 ? 120 + Math.random() * 240 : 280 + Math.random() * 190,
      scale: layer === 0 ? 0.7 + Math.random() * 0.45 : 1 + Math.random() * 0.6,
      speed: layer === 0 ? 10 + Math.random() * 12 : 22 + Math.random() * 18,
      alpha: layer === 0 ? 0.22 : 0.38,
      layer,
    };
  });
}

function createWhales() {
  return [
    { x: 160, y: 120, scale: 0.95, speed: 18, phase: 0, dir: 1 },
    { x: 650, y: 210, scale: 0.62, speed: 12, phase: 2.1, dir: -1 },
  ];
}

function createFloatingPlatforms() {
  return [
    { x: 110, baseX: 110, y: 365, width: 150, height: 22, phase: 0.2, glow: "#38bdf8", moveAmp: 55 },
    { x: 330, baseX: 330, y: 315, width: 180, height: 24, phase: 1.4, glow: "#818cf8", moveAmp: 75 },
    { x: 585, baseX: 585, y: 385, width: 145, height: 22, phase: 2.6, glow: "#34d399", moveAmp: 60 },
    { x: 60, baseX: 60, y: 235, width: 95, height: 18, phase: 3.3, glow: "#f472b6", moveAmp: 45 },
    { x: 645, baseX: 645, y: 245, width: 105, height: 18, phase: 4.1, glow: "#38bdf8", moveAmp: 50 },
  ];
}

function createCableHazards() {
  return [
    { x: 260, y: 260, vx: 72, vy: 42, radius: 18, phase: 0 },
    { x: 520, y: 290, vx: -64, vy: -50, radius: 20, phase: 1.8 },
    { x: 400, y: 170, vx: 58, vy: 48, radius: 16, phase: 3.2 },
  ];
}

function createPolarityBlocks() {
  return [
    { x: 150, y: 155, vx: 0, vy: 0, size: 32, polarity: 1, label: "+" },
    { x: 255, y: 205, vx: 0, vy: 0, size: 32, polarity: -1, label: "−" },
    { x: 525, y: 150, vx: 0, vy: 0, size: 32, polarity: 1, label: "+" },
    { x: 645, y: 315, vx: 0, vy: 0, size: 32, polarity: -1, label: "−" },
    { x: 240, y: 395, vx: 0, vy: 0, size: 32, polarity: 1, label: "+" },
  ];
}

const gameState = {
  screen: "menu", // "menu" | "playing"
  lastTime: 0,
  elapsed: 0,
  running: true,
  keys: new Set(),
  mouse: {
    x: canvas.width / 2,
    y: canvas.height / 2 - 120,
    leftDown: false,
    rightDown: false,
    active: false,
  },
  stars: createStars(130),
  clouds: createClouds(10),
  whales: createWhales(),
  platforms: createFloatingPlatforms(),
  polarityBlocks: createPolarityBlocks(),
  polarityLinks: [], // active magnetic interactions detected each frame
  bridges: [], // stable bridges formed by paired opposite-polarity blocks
  level: {
    number: 1,
    name: "Calm Cloud Dock",
    moveDist: 0,
    movedDone: false,
    harpoonDone: false,
    flywheelCharge: 0, // 0..1 while driver RPM >= 18
    flywheelDone: false,
    complete: false,
  },
  harpoons: [],
  tether: null, // { x, y, targetType, targetRef, offsetX, offsetY, restLength, tension, snapTimer }
  brokenCables: [], // active cable breaking animations + spark bursts
  hazards: [], // cable-snapping storm obstacles in Level 3+
  score: 0,
  levelTimer: 0,
  hitCooldown: 0,
  paused: false,
  particles: [],
  unlockedLevel: Number(localStorage.getItem("starVoyagerUnlocked") || 1),
  flywheels: {
    // Coupled driver (left) and driven (right) flywheels
    driver: {
      x: 380,
      y: 255,
      radius: 34,
      teeth: 12,
      angle: 0,
      angularVel: 1.4, // rad/s (positive = clockwise)
    },
    driven: {
      x: 380 + 34 + 24, // meshed center-to-center distance (r1 + r2)
      y: 255,
      radius: 24,
      teeth: 8,
      angle: Math.PI / 8, // offset so teeth mesh cleanly
      angularVel: 0, // calculated from driver shaft speed
    },
  },
  player: {
    x: canvas.width / 2,
    y: canvas.height - 90,
    vx: 0,
    vy: 0,
    width: 40,
    height: 44,
    speed: 280,
    angle: -Math.PI / 2,
    color: "#38bdf8",
    fireCooldown: 0,
    thrusting: false,
  },
};

function unlockNextLevel(currentNum) {
  const next = Math.min(5, currentNum + 1);
  if (next > gameState.unlockedLevel) {
    gameState.unlockedLevel = next;
    try {
      localStorage.setItem("starVoyagerUnlocked", String(next));
    } catch (_) {}
  }
  syncLevelButtons();
}

function syncLevelButtons() {
  const btns = [level1Btn, level2Btn, level3Btn, level4Btn, level5Btn];
  btns.forEach((btn, idx) => {
    if (!btn) return;
    const lvlNum = idx + 1;
    const locked = lvlNum > gameState.unlockedLevel;
    btn.disabled = locked;
    btn.style.opacity = locked ? "0.45" : "1";
    btn.style.cursor = locked ? "not-allowed" : "pointer";
  });
}

function startLevel(num) {
  if (num > gameState.unlockedLevel) return;
  gameState.screen = "playing";
  gameState.player.x = canvas.width / 2;
  gameState.player.y = canvas.height - 90;
  gameState.player.vx = 0;
  gameState.player.vy = 0;
  gameState.player.angle = -Math.PI / 2;
  gameState.player.fireCooldown = 0;
  gameState.harpoons = [];
  gameState.tether = null;
  gameState.brokenCables = [];
  gameState.platforms = createFloatingPlatforms();
  gameState.polarityBlocks = createPolarityBlocks();
  gameState.hazards = num === 3 ? createCableHazards() : [];
  gameState.score = 0;
  gameState.levelTimer = 0;
  gameState.hitCooldown = 0;
  gameState.paused = false;
  gameState.particles = [];

  if (num === 5) {
    gameState.hazards = createCableHazards().map((h) => ({
      ...h,
      vx: h.vx * 1.25,
      vy: h.vy * 1.25,
    }));
    gameState.level = {
      number: 5,
      name: "Ultimate Tachometer Core",
      bridgeDone: false,
      coreCharge: 0,
      timeLeft: 60,
      failed: false,
      targetRpm: 30,
      complete: false,
    };
  } else if (num === 4) {
    gameState.hazards = createCableHazards();
    gameState.level = {
      number: 4,
      name: "Split Lane Reactor",
      upperCharge: 0,
      lowerCharge: 0,
      timeLeft: 45,
      failed: false,
      targetRpm: 26,
      complete: false,
    };
  } else if (num === 3) {
    gameState.level = {
      number: 3,
      name: "Turbulent Whale Clouds",
      harpoonDone: false,
      bridgeCrossedDone: false,
      targetRpm: 28,
      flywheelCharge: 0,
      flywheelDone: false,
      complete: false,
    };
  } else if (num === 2) {
    gameState.level = {
      number: 2,
      name: "Floating Shaft Station",
      bridgeBuiltDone: false,
      bridgeCrossedDone: false,
      targetRpm: 22,
      flywheelCharge: 0,
      flywheelDone: false,
      complete: false,
    };
  } else {
    gameState.level = {
      number: 1,
      name: "Calm Cloud Dock",
      moveDist: 0,
      movedDone: false,
      harpoonDone: false,
      targetRpm: 18,
      flywheelCharge: 0,
      flywheelDone: false,
      complete: false,
    };
  }
  mainMenu.classList.add("hidden");
}

function startGame() {
  startLevel(1);
}

function showMenu() {
  gameState.screen = "menu";
  gameState.keys.clear();
  gameState.mouse.leftDown = false;
  gameState.mouse.rightDown = false;
  gameState.harpoons = [];
  gameState.tether = null;
  mainMenu.classList.remove("hidden");
}

function updateMousePosition(event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  gameState.mouse.x = (event.clientX - rect.left) * scaleX;
  gameState.mouse.y = (event.clientY - rect.top) * scaleY;
  gameState.mouse.active = true;
}

function releaseTether() {
  if (!gameState.tether) return;
  gameState.tether = null;
}

function snapTether() {
  const tether = gameState.tether;
  const { player } = gameState;
  if (!tether) return;

  const mx = (player.x + tether.x) / 2;
  const my = (player.y + tether.y) / 2;

  // Create whipping spark burst at the break point
  const sparks = Array.from({ length: 18 }, () => {
    const a = Math.random() * Math.PI * 2;
    const spd = 70 + Math.random() * 190;
    return {
      x: mx,
      y: my,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      color: Math.random() > 0.4 ? "#ef4444" : "#fde047",
    };
  });

  gameState.brokenCables.push({
    x1: player.x,
    y1: player.y,
    x2: tether.x,
    y2: tether.y,
    mx,
    my,
    age: 0,
    duration: 0.75,
    sparks,
  });

  // Small recoil impulse to the ship on snap
  const dx = player.x - tether.x;
  const dy = player.y - tether.y;
  const dist = Math.hypot(dx, dy) || 1;
  player.vx += (dx / dist) * 95;
  player.vy += (dy / dist) * 95;

  gameState.tether = null;
}

function fireHarpoon() {
  const { player, harpoons } = gameState;
  // Pressing fire while tethered releases the cable
  if (gameState.tether) {
    releaseTether();
    player.fireCooldown = 0.2;
    return;
  }
  if (player.fireCooldown > 0) return;

  const noseDist = 24;
  const startX = player.x + Math.cos(player.angle) * noseDist;
  const startY = player.y + Math.sin(player.angle) * noseDist;
  const speed = 680;

  harpoons.push({
    x: startX,
    y: startY,
    vx: Math.cos(player.angle) * speed,
    vy: Math.sin(player.angle) * speed,
    angle: player.angle,
    state: "out", // "out" | "retract"
    maxRange: 340,
    distance: 0,
  });

  player.fireCooldown = 0.35;
}

function setupInput() {
  startBtn.addEventListener("click", startGame);
  if (level1Btn) level1Btn.addEventListener("click", () => startLevel(1));
  if (level2Btn) level2Btn.addEventListener("click", () => startLevel(2));
  if (level3Btn) level3Btn.addEventListener("click", () => startLevel(3));
  if (level4Btn) level4Btn.addEventListener("click", () => startLevel(4));
  if (level5Btn) level5Btn.addEventListener("click", () => startLevel(5));

  canvas.addEventListener("mousemove", updateMousePosition);

  canvas.addEventListener("mousedown", (event) => {
    updateMousePosition(event);
    if (gameState.screen !== "playing") return;
    if (event.button === 0) {
      gameState.mouse.leftDown = true;
      fireHarpoon();
    } else if (event.button === 2) {
      gameState.mouse.rightDown = true;
    }
  });

  window.addEventListener("mouseup", (event) => {
    if (event.button === 0) gameState.mouse.leftDown = false;
    if (event.button === 2) gameState.mouse.rightDown = false;
  });

  canvas.addEventListener("contextmenu", (event) => {
    if (gameState.screen === "playing") {
      event.preventDefault();
    }
  });

  canvas.addEventListener("wheel", (event) => {
    if (gameState.screen !== "playing" || !gameState.tether) return;
    event.preventDefault();
    const step = event.deltaY > 0 ? 18 : -18;
    gameState.tether.restLength = Math.max(
      60,
      Math.min(360, gameState.tether.restLength + step)
    );
  }, { passive: false });

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "escape" && gameState.screen === "playing") {
      showMenu();
      return;
    }
    if (key === " " && gameState.screen === "playing") {
      event.preventDefault();
      fireHarpoon();
    }
    if (key === "r" && gameState.screen === "playing") {
      if (gameState.paused || (gameState.level && (gameState.level.complete || gameState.level.failed))) {
        startLevel(gameState.level.number);
      } else {
        releaseTether();
      }
    }
    if (key === "p" && gameState.screen === "playing") {
      gameState.paused = !gameState.paused;
    }
    gameState.keys.add(key);
  });

  window.addEventListener("keyup", (event) => {
    gameState.keys.delete(event.key.toLowerCase());
  });
}

function updateStars(deltaTime) {
  for (const star of gameState.stars) {
    star.x -= star.speed * deltaTime * 0.35;
    if (star.x < -2) {
      star.x = canvas.width + 2;
      star.y = Math.random() * canvas.height;
    }
  }
}

function updateEnvironment(deltaTime) {
  for (const cloud of gameState.clouds) {
    cloud.x += cloud.speed * deltaTime;
    if (cloud.x - 140 * cloud.scale > canvas.width) {
      cloud.x = -140 * cloud.scale;
    }
  }

  for (const whale of gameState.whales) {
    whale.x += whale.speed * whale.dir * deltaTime;
    if (whale.dir === 1 && whale.x > canvas.width + 140) {
      whale.x = -140;
    } else if (whale.dir === -1 && whale.x < -140) {
      whale.x = canvas.width + 140;
    }
  }

  // Level 3: Moving floating cloud-dock platforms
  if (gameState.level && gameState.level.number === 3) {
    for (const p of gameState.platforms) {
      p.x = p.baseX + Math.sin(gameState.elapsed * 0.9 + p.phase) * p.moveAmp;
    }
  }
}

function updateHazards(deltaTime) {
  const { hazards, tether, player } = gameState;
  if (!hazards.length) return;

  for (const hz of hazards) {
    hz.x += hz.vx * deltaTime;
    hz.y += hz.vy * deltaTime;

    if (hz.x < 40 || hz.x > canvas.width - 40) hz.vx *= -1;
    if (hz.y < 70 || hz.y > canvas.height - 50) hz.vy *= -1;

    // Cable-snapping check: distance from hazard center to tether segment
    if (tether) {
      const abx = tether.x - player.x;
      const aby = tether.y - player.y;
      const abLenSq = abx * abx + aby * aby || 1;
      const t = Math.max(
        0,
        Math.min(1, ((hz.x - player.x) * abx + (hz.y - player.y) * aby) / abLenSq)
      );
      const cx = player.x + t * abx;
      const cy = player.y + t * aby;
      if (Math.hypot(hz.x - cx, hz.y - cy) <= hz.radius + 4) {
        snapTether();
      }
    }
  }
}

function getPlatformBobY(p) {
  return p.y + Math.sin(gameState.elapsed * 1.6 + p.phase) * 5;
}

function getWhaleBobY(whale) {
  return whale.y + Math.sin(gameState.elapsed * 1.4 + whale.phase) * 9;
}

function checkHarpoonAnchor(h) {
  // Check floating cloud docks
  for (const p of gameState.platforms) {
    const py = getPlatformBobY(p);
    if (h.x >= p.x && h.x <= p.x + p.width && h.y >= py && h.y <= py + p.height + 8) {
      return {
        targetType: "platform",
        targetRef: p,
        offsetX: h.x - p.x,
        offsetY: h.y - py,
      };
    }
  }

  // Check sky-whales
  for (const whale of gameState.whales) {
    const wy = getWhaleBobY(whale);
    const rx = 56 * whale.scale;
    const ry = 24 * whale.scale;
    const nx = (h.x - whale.x) / rx;
    const ny = (h.y - wy) / ry;
    if (nx * nx + ny * ny <= 1) {
      return {
        targetType: "whale",
        targetRef: whale,
        offsetX: h.x - whale.x,
        offsetY: h.y - wy,
      };
    }
  }

  return null;
}

function updateHarpoons(deltaTime) {
  const { player, harpoons } = gameState;
  const retractSpeed = 760;

  for (let i = harpoons.length - 1; i >= 0; i--) {
    const h = harpoons[i];
    if (h.state === "out") {
      const stepX = h.vx * deltaTime;
      const stepY = h.vy * deltaTime;
      h.x += stepX;
      h.y += stepY;
      h.distance += Math.hypot(stepX, stepY);

      const anchor = checkHarpoonAnchor(h);
      if (anchor) {
        const dist = Math.hypot(h.x - player.x, h.y - player.y);
        gameState.tether = {
          x: h.x,
          y: h.y,
          ...anchor,
          restLength: Math.max(60, dist),
          tension: 0,
          snapTimer: 0,
        };
        if (gameState.level && !gameState.level.harpoonDone) {
          gameState.level.harpoonDone = true;
        }
        harpoons.splice(i, 1);
        continue;
      }

      const outOfBounds =
        h.x < 0 || h.x > canvas.width || h.y < 0 || h.y > canvas.height;
      if (h.distance >= h.maxRange || outOfBounds) {
        h.state = "retract";
      }
    } else {
      const dx = player.x - h.x;
      const dy = player.y - h.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 22) {
        harpoons.splice(i, 1);
      } else {
        h.x += (dx / dist) * retractSpeed * deltaTime;
        h.y += (dy / dist) * retractSpeed * deltaTime;
      }
    }
  }
}

function updateTether(deltaTime) {
  const tether = gameState.tether;
  const { player, keys } = gameState;
  if (!tether) return;

  // Keep anchor locked to moving platform or sky-whale
  if (tether.targetType === "platform") {
    tether.x = tether.targetRef.x + tether.offsetX;
    tether.y = getPlatformBobY(tether.targetRef) + tether.offsetY;
  } else if (tether.targetType === "whale") {
    tether.x = tether.targetRef.x + tether.offsetX;
    tether.y = getWhaleBobY(tether.targetRef) + tether.offsetY;
  }

  // Winch reel controls: Q reels in, E lets cable out
  const winchSpeed = 160;
  if (keys.has("q")) {
    tether.restLength = Math.max(55, tether.restLength - winchSpeed * deltaTime);
  }
  if (keys.has("e")) {
    tether.restLength = Math.min(360, tether.restLength + winchSpeed * deltaTime);
  }

  const dx = tether.x - player.x;
  const dy = tether.y - player.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;

  // Spring-damper tension physics when stretched beyond rest length
  const stretch = dist - tether.restLength;
  if (stretch > 0) {
    const springK = 14;
    const damping = 3.2;
    const radialVel = player.vx * nx + player.vy * ny;
    const force = stretch * springK - radialVel * damping;

    player.vx += nx * force * deltaTime;
    player.vy += ny * force * deltaTime;

    tether.tension = Math.min(1, stretch / 110);
  } else {
    tether.tension = Math.max(0, tether.tension - deltaTime * 3);
  }

  // Snap condition: instant snap if wildly over-stretched, or sustained overload
  if (tether.tension >= 0.92) {
    tether.snapTimer += deltaTime;
  } else {
    tether.snapTimer = Math.max(0, tether.snapTimer - deltaTime * 1.5);
  }

  if (stretch > 175 || tether.snapTimer >= 0.85) {
    snapTether();
  }
}

function updateBrokenCables(deltaTime) {
  const list = gameState.brokenCables;
  for (let i = list.length - 1; i >= 0; i--) {
    const bc = list[i];
    bc.age += deltaTime;
    for (const s of bc.sparks) {
      s.x += s.vx * deltaTime;
      s.y += s.vy * deltaTime;
      s.vx *= Math.exp(-3 * deltaTime);
      s.vy *= Math.exp(-3 * deltaTime);
      s.life = Math.max(0, s.life - deltaTime);
    }
    if (bc.age >= bc.duration) {
      list.splice(i, 1);
    }
  }
}

function updateFlywheels(deltaTime) {
  const { driver, driven } = gameState.flywheels;

  // Faster base speed in Level 3 (Turbulent Whale Clouds)
  const baseOmega = gameState.level && gameState.level.number === 3 ? 2.15 : 1.4;
  const tensionBoost = gameState.tether ? gameState.tether.tension * 2.1 : 0;
  const targetOmega = gameState.tether ? Math.max(baseOmega, 2.1) + tensionBoost : baseOmega;
  driver.angularVel += (targetOmega - driver.angularVel) * Math.min(1, deltaTime * 3);

  // Coupled shaft speed calculation: ω2 = -ω1 * (r1 / r2) (opposite direction)
  const ratio = driver.radius / driven.radius;
  driven.angularVel = -driver.angularVel * ratio;

  driver.angle += driver.angularVel * deltaTime;
  driven.angle += driven.angularVel * deltaTime;
}

function updatePolarityBlocks(deltaTime) {
  const blocks = gameState.polarityBlocks;
  const links = [];
  const bridges = [];
  const detectRange = 175;
  const bridgeRange = 118;
  const bridgeSpan = 96;
  const strength = 24000;

  // Pairwise polarity detection & magnetic force
  for (let i = 0; i < blocks.length; i++) {
    const a = blocks[i];
    for (let j = i + 1; j < blocks.length; j++) {
      const b = blocks[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 1;

      if (dist < detectRange) {
        const nx = dx / dist;
        const ny = dy / dist;
        const samePolarity = a.polarity === b.polarity;

        if (!samePolarity && dist <= bridgeRange) {
          // Stabilize opposite-polarity pair into a locked energy bridge
          const spanDiff = dist - bridgeSpan;
          const stabilizeForce = spanDiff * 9;
          a.vx += nx * stabilizeForce * deltaTime;
          a.vy += ny * stabilizeForce * deltaTime;
          b.vx -= nx * stabilizeForce * deltaTime;
          b.vy -= ny * stabilizeForce * deltaTime;

          // Gently level the bridge vertically for easier crossing
          const yDiff = b.y - a.y;
          a.vy += yDiff * 1.4 * deltaTime;
          b.vy -= yDiff * 1.4 * deltaTime;

          bridges.push({ a, b, dist });
        } else {
          const dir = samePolarity ? -1 : 1; // repel same, attract opposite
          const force = Math.min(220, strength / (dist * dist));
          a.vx += nx * force * dir * deltaTime;
          a.vy += ny * force * dir * deltaTime;
          b.vx -= nx * force * dir * deltaTime;
          b.vy -= ny * force * dir * deltaTime;
        }

        links.push({
          ax: a.x,
          ay: a.y,
          bx: b.x,
          by: b.y,
          type: samePolarity ? "repel" : dist <= bridgeRange ? "bridge" : "attract",
          intensity: 1 - dist / detectRange,
        });

        // Prevent overlap on contact
        const minDist = (a.size + b.size) * 0.58;
        if (dist < minDist) {
          const overlap = (minDist - dist) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
        }
      }
    }
  }

  // Integrate block motion with gentle damping and bounds
  const drag = Math.exp(-2.8 * deltaTime);
  for (const b of blocks) {
    // Subtle hover drift
    b.vy += Math.sin(gameState.elapsed * 1.5 + b.x * 0.02) * 8 * deltaTime;

    b.vx *= drag;
    b.vy *= drag;
    b.x += b.vx * deltaTime;
    b.y += b.vy * deltaTime;

    const pad = b.size / 2 + 12;
    if (b.x < pad) {
      b.x = pad;
      b.vx = Math.abs(b.vx) * 0.5;
    } else if (b.x > canvas.width - pad) {
      b.x = canvas.width - pad;
      b.vx = -Math.abs(b.vx) * 0.5;
    }
    if (b.y < pad + 40) {
      b.y = pad + 40;
      b.vy = Math.abs(b.vy) * 0.5;
    } else if (b.y > canvas.height - pad) {
      b.y = canvas.height - pad;
      b.vy = -Math.abs(b.vy) * 0.5;
    }
  }

  gameState.polarityLinks = links;
  gameState.bridges = bridges;
}

function isPlayerOnBridge() {
  const { player, bridges } = gameState;
  for (const br of bridges) {
    const abx = br.b.x - br.a.x;
    const aby = br.b.y - br.a.y;
    const abLenSq = abx * abx + aby * aby || 1;
    const t = Math.max(
      0,
      Math.min(1, ((player.x - br.a.x) * abx + (player.y - br.a.y) * aby) / abLenSq)
    );
    const closestX = br.a.x + t * abx;
    const closestY = br.a.y + t * aby;
    if (Math.hypot(player.x - closestX, player.y - closestY) <= 22) {
      return true;
    }
  }
  return false;
}

function updateLevelObjectives(deltaTime) {
  const lvl = gameState.level;
  if (!lvl || lvl.complete) return;

  // Objective 1: Basic movement
  const speed = Math.hypot(gameState.player.vx, gameState.player.vy);
  if (!lvl.movedDone) {
    lvl.moveDist += speed * deltaTime;
    if (lvl.moveDist >= 140) {
      lvl.movedDone = true;
    }
  }

  // Objective 3: Spin coupled flywheels to 18+ RPM
  const radToRpm = 60 / (Math.PI * 2);
  const driverRpm = Math.abs(gameState.flywheels.driver.angularVel * radToRpm);
  if (!lvl.flywheelDone) {
    if (driverRpm >= 18) {
      lvl.flywheelCharge = Math.min(1, lvl.flywheelCharge + deltaTime * 0.55);
      if (lvl.flywheelCharge >= 1) {
        lvl.flywheelDone = true;
      }
    } else {
      lvl.flywheelCharge = Math.max(0, lvl.flywheelCharge - deltaTime * 0.25);
    }
  }

  if (lvl.movedDone && lvl.harpoonDone && lvl.flywheelDone) {
    lvl.complete = true;
    unlockNextLevel(lvl.number);
  }
}

function updateLevel4(deltaTime) {
  const lvl = gameState.level;
  if (!lvl || lvl.number !== 4 || lvl.complete || lvl.failed) return;

  lvl.timeLeft = Math.max(0, lvl.timeLeft - deltaTime);
  if (lvl.timeLeft <= 0) {
    lvl.failed = true;
    return;
  }

  const midY = canvas.height / 2;
  if (gameState.player.y < midY) {
    lvl.upperCharge = Math.min(1, lvl.upperCharge + deltaTime * 0.22);
  } else {
    lvl.lowerCharge = Math.min(1, lvl.lowerCharge + deltaTime * 0.22);
  }

  if (lvl.upperCharge >= 1 && lvl.lowerCharge >= 1) {
    lvl.complete = true;
  }
}

function updateLevel5(deltaTime) {
  const lvl = gameState.level;
  if (!lvl || lvl.number !== 5 || lvl.complete || lvl.failed) return;

  lvl.timeLeft = Math.max(0, lvl.timeLeft - deltaTime);
  if (lvl.timeLeft <= 0) {
    lvl.failed = true;
    return;
  }

  if (gameState.bridges.length >= 2) {
    lvl.bridgeDone = true;
  }

  const radToRpm = 60 / (Math.PI * 2);
  const driverRpm = Math.abs(gameState.flywheels.driver.angularVel * radToRpm);
  if (driverRpm >= lvl.targetRpm) {
    lvl.coreCharge = Math.min(1, lvl.coreCharge + deltaTime * 0.25);
  } else {
    lvl.coreCharge = Math.max(0, lvl.coreCharge - deltaTime * 0.08);
  }

  if (lvl.bridgeDone && lvl.coreCharge >= 1) {
    lvl.complete = true;
  }
}

function updateCollisions(deltaTime) {
  const { player, polarityBlocks, hazards, platforms } = gameState;
  if (gameState.hitCooldown > 0) {
    gameState.hitCooldown = Math.max(0, gameState.hitCooldown - deltaTime);
  }

  // Player <-> Polarity block interaction (bump & push)
  const playerRadius = 18;
  for (const b of polarityBlocks) {
    const dx = b.x - player.x;
    const dy = b.y - player.y;
    const dist = Math.hypot(dx, dy) || 1;
    const minDist = playerRadius + b.size * 0.52;
    if (dist < minDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = minDist - dist;
      b.x += nx * overlap * 0.7;
      b.y += ny * overlap * 0.7;
      player.x -= nx * overlap * 0.3;
      player.y -= ny * overlap * 0.3;

      b.vx += nx * 160 * deltaTime * 8;
      b.vy += ny * 160 * deltaTime * 8;
      player.vx -= nx * 60 * deltaTime * 8;
      player.vy -= ny * 60 * deltaTime * 8;
    }
  }

  // Player <-> Floating platform soft bounce
  for (const p of platforms) {
    const py = getPlatformBobY(p);
    const closestX = Math.max(p.x, Math.min(player.x, p.x + p.width));
    const closestY = Math.max(py, Math.min(player.y, py + p.height));
    const dx = player.x - closestX;
    const dy = player.y - closestY;
    const dist = Math.hypot(dx, dy);
    if (dist < playerRadius && dist > 0) {
      const nx = dx / dist;
      const ny = dy / dist;
      player.x += nx * (playerRadius - dist);
      player.y += ny * (playerRadius - dist);
      player.vx += nx * 90;
      player.vy += ny * 90;
    }
  }

  // Player <-> Storm hazard collision (knockback + score penalty)
  for (const hz of hazards) {
    const dx = player.x - hz.x;
    const dy = player.y - hz.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist < playerRadius + hz.radius && gameState.hitCooldown <= 0) {
      const nx = dx / dist;
      const ny = dy / dist;
      player.vx = nx * 260;
      player.vy = ny * 260;
      hz.vx *= -1;
      hz.vy *= -1;
      gameState.score = Math.max(0, gameState.score - 15);
      gameState.hitCooldown = 0.75;
    }
  }
}

function spawnParticles(x, y, color, count = 10, speed = 120) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.4 + Math.random() * 0.8);
    gameState.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.35 + Math.random() * 0.35,
      maxLife: 0.7,
      radius: 1.5 + Math.random() * 2.5,
      color,
    });
  }
}

function updateParticles(deltaTime) {
  const list = gameState.particles;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.x += p.vx * deltaTime;
    p.y += p.vy * deltaTime;
    p.life -= deltaTime;
    if (p.life <= 0) list.splice(i, 1);
  }
}

function drawParticles() {
  for (const p of gameState.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPauseOverlay() {
  if (!gameState.paused) return;
  ctx.save();
  ctx.fillStyle = "rgba(2, 6, 23, 0.65)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.textAlign = "center";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 32px system-ui, sans-serif";
  ctx.fillText("PAUSED", canvas.width / 2, canvas.height / 2 - 12);
  ctx.fillStyle = "#94a3b8";
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillText("Press P to Resume · R to Restart · ESC for Menu", canvas.width / 2, canvas.height / 2 + 22);
  ctx.restore();
}

function update(deltaTime) {
  gameState.elapsed += deltaTime;
  if (gameState.paused) return;

  updateStars(deltaTime);
  updateEnvironment(deltaTime);
  updateFlywheels(deltaTime);
  updatePolarityBlocks(deltaTime);
  updateHazards(deltaTime);
  updateBrokenCables(deltaTime);
  updateParticles(deltaTime);

  if (gameState.screen !== "playing") return;
  if (gameState.player.thrusting && Math.random() < 0.45) {
    const backX = gameState.player.x - Math.cos(gameState.player.angle) * 20;
    const backY = gameState.player.y - Math.sin(gameState.player.angle) * 20;
    spawnParticles(backX, backY, "#fb923c", 1, 55);
  }
  gameState.levelTimer += deltaTime;
  updateCollisions(deltaTime);
  updateLevelObjectives(deltaTime);
  updateLevel4(deltaTime);
  updateLevel5(deltaTime);

  const { player, keys, mouse } = gameState;
  if (player.fireCooldown > 0) {
    player.fireCooldown = Math.max(0, player.fireCooldown - deltaTime);
  }

  let dx = 0;
  let dy = 0;

  if (keys.has("arrowleft") || keys.has("a")) dx -= 1;
  if (keys.has("arrowright") || keys.has("d")) dx += 1;
  if (keys.has("arrowup") || keys.has("w")) dy -= 1;
  if (keys.has("arrowdown") || keys.has("s")) dy += 1;

  if (dx === 0 && dy === 0 && mouse.rightDown) {
    const mdx = mouse.x - player.x;
    const mdy = mouse.y - player.y;
    const mdist = Math.hypot(mdx, mdy);
    if (mdist > 10) {
      dx = mdx / mdist;
      dy = mdy / mdist;
    }
  } else if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }

  player.thrusting = dx !== 0 || dy !== 0;

  // Apply thrust acceleration and damping for smooth cable swinging
  const accel = 980;
  player.vx += dx * accel * deltaTime;
  player.vy += dy * accel * deltaTime;

  const drag = Math.exp(-3.2 * deltaTime);
  player.vx *= drag;
  player.vy *= drag;

  updateTether(deltaTime);

  player.x += player.vx * deltaTime;
  player.y += player.vy * deltaTime;

  // Keep player inside canvas bounds
  const pad = 24;
  if (player.x < pad) {
    player.x = pad;
    player.vx = Math.max(0, player.vx);
  } else if (player.x > canvas.width - pad) {
    player.x = canvas.width - pad;
    player.vx = Math.min(0, player.vx);
  }
  if (player.y < pad) {
    player.y = pad;
    player.vy = Math.max(0, player.vy);
  } else if (player.y > canvas.height - pad) {
    player.y = canvas.height - pad;
    player.vy = Math.min(0, player.vy);
  }

  // Aim ship toward mouse cursor
  if (mouse.active) {
    player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  } else if (player.thrusting) {
    player.angle = Math.atan2(dy, dx);
  }

  updateHarpoons(deltaTime);
}

function drawPlanet() {
  // Distant ringed gas planet
  const px = 620;
  const py = 105;
  const r = 42;

  ctx.save();
  // Ring back half
  ctx.translate(px, py);
  ctx.rotate(-0.28);
  ctx.strokeStyle = "rgba(186, 230, 253, 0.35)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.9, r * 0.42, 0, Math.PI, Math.PI * 2);
  ctx.stroke();

  // Planet body
  const planetGrad = ctx.createRadialGradient(-14, -14, 6, 0, 0, r);
  planetGrad.addColorStop(0, "#7dd3fc");
  planetGrad.addColorStop(0.55, "#4f46e5");
  planetGrad.addColorStop(1, "#1e1b4b");
  ctx.fillStyle = planetGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Ring front half
  ctx.strokeStyle = "rgba(224, 242, 254, 0.55)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.9, r * 0.42, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();
}

function drawSkyWhale(whale) {
  const bob = Math.sin(gameState.elapsed * 1.4 + whale.phase) * 9;
  const tailWag = Math.sin(gameState.elapsed * 2.8 + whale.phase) * 6;

  ctx.save();
  ctx.translate(whale.x, whale.y + bob);
  ctx.scale(whale.dir * whale.scale, whale.scale);

  // Soft silhouette glow
  ctx.shadowColor = "rgba(56, 189, 248, 0.45)";
  ctx.shadowBlur = 18;

  // Body
  ctx.fillStyle = "rgba(30, 58, 138, 0.72)";
  ctx.beginPath();
  ctx.moveTo(-60, 4);
  ctx.quadraticCurveTo(-20, -28, 36, -18);
  ctx.quadraticCurveTo(64, -12, 68, 4);
  ctx.quadraticCurveTo(58, 22, 18, 22);
  ctx.quadraticCurveTo(-28, 22, -60, 4);
  ctx.closePath();
  ctx.fill();

  // Tail fluke
  ctx.beginPath();
  ctx.moveTo(-54, 4);
  ctx.lineTo(-82, -12 + tailWag);
  ctx.lineTo(-74, 4 + tailWag * 0.4);
  ctx.lineTo(-82, 20 + tailWag);
  ctx.closePath();
  ctx.fill();

  // Fin
  ctx.fillStyle = "rgba(56, 189, 248, 0.42)";
  ctx.beginPath();
  ctx.moveTo(8, 12);
  ctx.quadraticCurveTo(-8, 34, -22, 26);
  ctx.quadraticCurveTo(-6, 14, 8, 12);
  ctx.fill();

  // Bioluminescent spots
  ctx.shadowBlur = 8;
  ctx.fillStyle = "rgba(125, 211, 252, 0.9)";
  for (const [sx, sy, sr] of [
    [-22, 2, 2.2],
    [-4, -2, 2.6],
    [16, -3, 2.4],
    [36, -1, 2.0],
    [52, 2, 1.8],
  ]) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawCloud(cloud) {
  ctx.save();
  ctx.translate(cloud.x, cloud.y);
  ctx.scale(cloud.scale, cloud.scale);
  ctx.fillStyle = `rgba(186, 230, 253, ${cloud.alpha})`;

  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.arc(28, -10, 32, 0, Math.PI * 2);
  ctx.arc(62, -4, 28, 0, Math.PI * 2);
  ctx.arc(88, 6, 20, 0, Math.PI * 2);
  ctx.arc(-24, 8, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawFloatingPlatform(p) {
  const bob = Math.sin(gameState.elapsed * 1.6 + p.phase) * 5;
  const x = p.x;
  const y = p.y + bob;

  ctx.save();

  // Under-dock thruster / crystal glow
  const glowGrad = ctx.createRadialGradient(
    x + p.width / 2,
    y + p.height + 10,
    4,
    x + p.width / 2,
    y + p.height + 10,
    p.width * 0.48
  );
  glowGrad.addColorStop(0, `${p.glow}55`);
  glowGrad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glowGrad;
  ctx.fillRect(x - 10, y + p.height - 6, p.width + 20, 56);

  // Floating rock / hull underside
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.moveTo(x + 8, y + p.height);
  ctx.lineTo(x + p.width - 8, y + p.height);
  ctx.lineTo(x + p.width - 24, y + p.height + 18);
  ctx.lineTo(x + p.width / 2, y + p.height + 28);
  ctx.lineTo(x + 24, y + p.height + 18);
  ctx.closePath();
  ctx.fill();

  // Main dock deck
  const deckGrad = ctx.createLinearGradient(x, y, x, y + p.height);
  deckGrad.addColorStop(0, "#475569");
  deckGrad.addColorStop(1, "#0f172a");
  ctx.fillStyle = deckGrad;
  ctx.beginPath();
  ctx.roundRect(x, y, p.width, p.height, 7);
  ctx.fill();

  // Glowing top rail
  ctx.strokeStyle = p.glow;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + 2);
  ctx.lineTo(x + p.width - 8, y + 2);
  ctx.stroke();

  // Dock beacon lights
  const pulse = 0.55 + 0.45 * Math.sin(gameState.elapsed * 4 + p.phase);
  ctx.fillStyle = p.glow;
  ctx.globalAlpha = pulse;
  for (let lx = x + 22; lx < x + p.width - 14; lx += 32) {
    ctx.beginPath();
    ctx.arc(lx, y + p.height / 2 + 1, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawSpaceBackground() {
  // Deep twilight-to-space sky gradient
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, "#020617");
  bg.addColorStop(0.45, "#0f172a");
  bg.addColorStop(0.78, "#1e1b4b");
  bg.addColorStop(1, "#312e81");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Nebula glows
  const nebulaA = ctx.createRadialGradient(180, 120, 10, 180, 120, 240);
  nebulaA.addColorStop(0, "rgba(56, 189, 248, 0.16)");
  nebulaA.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = nebulaA;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const nebulaB = ctx.createRadialGradient(640, 360, 10, 640, 360, 270);
  nebulaB.addColorStop(0, "rgba(168, 85, 247, 0.18)");
  nebulaB.addColorStop(1, "rgba(168, 85, 247, 0)");
  ctx.fillStyle = nebulaB;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Twinkling stars
  for (const star of gameState.stars) {
    const twinkle = 0.7 + 0.3 * Math.sin(gameState.elapsed * 2.5 + star.twinkleOffset);
    ctx.fillStyle = `rgba(226, 232, 240, ${(star.alpha * twinkle).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Space scenery: ringed planet
  drawPlanet();

  // Far clouds
  for (const cloud of gameState.clouds) {
    if (cloud.layer === 0) drawCloud(cloud);
  }

  // Sky-whales swimming across the upper atmosphere
  for (const whale of gameState.whales) {
    drawSkyWhale(whale);
  }

  // Floating cloud docks
  for (const platform of gameState.platforms) {
    drawFloatingPlatform(platform);
  }

  // Near clouds
  for (const cloud of gameState.clouds) {
    if (cloud.layer === 1) drawCloud(cloud);
  }
}

function drawHarpoons() {
  const { player, harpoons } = gameState;

  for (const h of harpoons) {
    // Glowing tether line
    ctx.save();
    ctx.strokeStyle = "rgba(125, 211, 252, 0.85)";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(h.x, h.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Harpoon spearhead
    ctx.translate(h.x, h.y);
    ctx.rotate(h.angle);
    ctx.shadowColor = "#38bdf8";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "#e0f2fe";
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -6);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawPlayer() {
  const { player } = gameState;

  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  // Engine thruster flame
  const flameLen = player.thrusting ? 14 + Math.random() * 8 : 7 + Math.random() * 3;
  ctx.fillStyle = player.thrusting ? "#fb923c" : "#f59e0b";
  ctx.beginPath();
  ctx.moveTo(-14, -5);
  ctx.lineTo(-14 - flameLen, 0);
  ctx.lineTo(-14, 5);
  ctx.closePath();
  ctx.fill();

  // Wings
  ctx.fillStyle = "#0284c7";
  ctx.beginPath();
  ctx.moveTo(4, 0);
  ctx.lineTo(-14, -20);
  ctx.lineTo(-8, -6);
  ctx.lineTo(-8, 6);
  ctx.lineTo(-14, 20);
  ctx.closePath();
  ctx.fill();

  // Hull
  ctx.fillStyle = player.color;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(-14, -12);
  ctx.lineTo(-10, 0);
  ctx.lineTo(-14, 12);
  ctx.closePath();
  ctx.fill();

  // Cockpit canopy
  ctx.fillStyle = "#e0f2fe";
  ctx.beginPath();
  ctx.ellipse(4, 0, 7, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Harpoon cannon tip
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(25, 0);
  ctx.stroke();

  ctx.restore();
}

function drawReticle() {
  const { mouse } = gameState;
  if (!mouse.active) return;

  ctx.save();
  ctx.translate(mouse.x, mouse.y);
  ctx.strokeStyle = "rgba(125, 211, 252, 0.7)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(-6, 0);
  ctx.moveTo(6, 0);
  ctx.lineTo(14, 0);
  ctx.moveTo(0, -14);
  ctx.lineTo(0, -6);
  ctx.moveTo(0, 6);
  ctx.lineTo(0, 14);
  ctx.stroke();
  ctx.restore();
}

function drawTether() {
  const tether = gameState.tether;
  const { player } = gameState;
  if (!tether) return;

  const dx = tether.x - player.x;
  const dy = tether.y - player.y;
  const dist = Math.hypot(dx, dy);
  const slack = Math.max(0, tether.restLength - dist);

  // Cable color reflects tension: cyan -> amber -> red
  let color = "#38bdf8";
  if (tether.tension > 0.65) {
    color = "#ef4444";
  } else if (tether.tension > 0.3) {
    color = "#f59e0b";
  }

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5 + tether.tension * 1.5;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8 + tether.tension * 10;

  ctx.beginPath();
  ctx.moveTo(player.x, player.y);
  if (slack > 2) {
    // Subtle catenary sag when cable is slack
    const mx = (player.x + tether.x) / 2;
    const my = (player.y + tether.y) / 2 + Math.min(36, slack * 0.45);
    ctx.quadraticCurveTo(mx, my, tether.x, tether.y);
  } else {
    // Subtle vibration under high tension
    const jitter = tether.tension * 2.5;
    const mx = (player.x + tether.x) / 2 + (Math.random() - 0.5) * jitter;
    const my = (player.y + tether.y) / 2 + (Math.random() - 0.5) * jitter;
    ctx.quadraticCurveTo(mx, my, tether.x, tether.y);
  }
  ctx.stroke();

  // Anchor clamp ring
  ctx.fillStyle = "#e0f2fe";
  ctx.beginPath();
  ctx.arc(tether.x, tether.y, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSingleFlywheel(fw, color, dirLabel) {
  ctx.save();
  ctx.translate(fw.x, fw.y);
  ctx.rotate(fw.angle);

  // Gear teeth
  ctx.fillStyle = "#334155";
  const toothCount = fw.teeth;
  for (let i = 0; i < toothCount; i++) {
    const a = (i / toothCount) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    ctx.fillRect(fw.radius - 2, -4, 7, 8);
    ctx.restore();
  }

  // Outer rim
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, fw.radius - 2, 0, Math.PI * 2);
  ctx.stroke();

  // Inner body
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.beginPath();
  ctx.arc(0, 0, fw.radius - 5, 0, Math.PI * 2);
  ctx.fill();

  // Spokes
  ctx.strokeStyle = "rgba(226, 232, 240, 0.6)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * (fw.radius - 6), Math.sin(a) * (fw.radius - 6));
    ctx.stroke();
  }

  // Reference marker dot on rim so rotation direction is easy to read
  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.arc(fw.radius - 10, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Center shaft hub
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Direction indicator label below flywheel
  ctx.save();
  ctx.fillStyle = "rgba(226, 232, 240, 0.78)";
  ctx.font = "10px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(dirLabel, fw.x, fw.y + fw.radius + 16);
  ctx.restore();
}

function drawFlywheels() {
  const { driver, driven } = gameState.flywheels;

  // Coupling frame behind the two shafts
  ctx.save();
  ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(driver.x, driver.y);
  ctx.lineTo(driven.x, driven.y);
  ctx.stroke();
  ctx.restore();

  drawSingleFlywheel(driver, "#38bdf8", "CW");
  drawSingleFlywheel(driven, "#a78bfa", "CCW");
}

function drawTachometer() {
  const { driver, driven } = gameState.flywheels;
  const radToRpm = 60 / (Math.PI * 2);
  const driverRpm = Math.abs(driver.angularVel * radToRpm);
  const drivenRpm = Math.abs(driven.angularVel * radToRpm);

  const maxRpm = 40;
  const warnRpm = 24;
  const redlineRpm = 30;
  const clamped = Math.min(maxRpm, driverRpm);
  const pct = clamped / maxRpm;

  const cx = canvas.width - 102;
  const cy = 92;
  const r = 58;
  const startAngle = Math.PI * 0.8;
  const endAngle = Math.PI * 2.2;
  const sweep = endAngle - startAngle;
  const needleAngle = startAngle + pct * sweep;

  const isRedline = driverRpm >= redlineRpm;
  const isWarning = !isRedline && driverRpm >= warnRpm;
  const flash = Math.sin(gameState.elapsed * 14) > 0;

  ctx.save();

  // Gauge panel background
  ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
  ctx.strokeStyle =
    isRedline && flash
      ? "#ef4444"
      : isWarning
        ? "#f59e0b"
        : "rgba(148, 163, 184, 0.35)";
  ctx.lineWidth = isRedline ? 2.5 : 1.5;
  ctx.beginPath();
  ctx.roundRect(canvas.width - 192, 14, 178, 140, 12);
  ctx.fill();
  ctx.stroke();

  // Base dial track
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(51, 65, 85, 0.9)";
  ctx.beginPath();
  ctx.arc(cx, cy, r, startAngle, endAngle);
  ctx.stroke();

  // Warning zone (amber)
  const warnStart = startAngle + (warnRpm / maxRpm) * sweep;
  const redStart = startAngle + (redlineRpm / maxRpm) * sweep;
  ctx.strokeStyle = "rgba(245, 158, 11, 0.75)";
  ctx.beginPath();
  ctx.arc(cx, cy, r, warnStart, redStart);
  ctx.stroke();

  // Redline zone (red)
  ctx.strokeStyle = isRedline && flash ? "#ff4d4f" : "rgba(239, 68, 68, 0.9)";
  ctx.beginPath();
  ctx.arc(cx, cy, r, redStart, endAngle);
  ctx.stroke();

  // Active speed arc
  ctx.strokeStyle = isRedline ? "#ef4444" : isWarning ? "#f59e0b" : "#38bdf8";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 9, startAngle, needleAngle);
  ctx.stroke();

  // Tick marks
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
  for (let i = 0; i <= 8; i++) {
    const a = startAngle + (i / 8) * sweep;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
    ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
    ctx.stroke();
  }

  // Needle
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(needleAngle);
  ctx.strokeStyle = isRedline ? "#fca5a5" : "#f8fafc";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(r - 10, 0);
  ctx.stroke();
  ctx.restore();

  // Center hub
  ctx.fillStyle = isRedline ? "#ef4444" : isWarning ? "#f59e0b" : "#38bdf8";
  ctx.beginPath();
  ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Real-time RPM readouts
  ctx.textAlign = "center";
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 15px ui-monospace, monospace";
  ctx.fillText(`${driverRpm.toFixed(1)} RPM`, cx, cy + 28);

  ctx.fillStyle = "#c4b5fd";
  ctx.font = "10px ui-monospace, monospace";
  ctx.fillText(`DRIVEN: -${drivenRpm.toFixed(1)} RPM`, cx, cy + 43);

  ctx.fillStyle = "rgba(148, 163, 184, 0.9)";
  ctx.font = "bold 9px system-ui, sans-serif";
  ctx.fillText("TACHOMETER · REDLINE 30", cx, 29);

  // Warning signal badge
  if (isRedline) {
    ctx.fillStyle = flash ? "#ef4444" : "#991b1b";
    ctx.beginPath();
    ctx.roundRect(cx - 46, cy + 48, 92, 16, 4);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 9px system-ui, sans-serif";
    ctx.fillText("⚠ REDLINE!", cx, cy + 59);
  } else if (isWarning) {
    ctx.fillStyle = flash ? "#f59e0b" : "#92400e";
    ctx.beginPath();
    ctx.roundRect(cx - 46, cy + 48, 92, 16, 4);
    ctx.fill();
    ctx.fillStyle = "#020617";
    ctx.font = "bold 9px system-ui, sans-serif";
    ctx.fillText("HIGH RPM", cx, cy + 59);
  }

  ctx.restore();
}

function drawPolarityBlocks() {
  const { polarityBlocks, polarityLinks, bridges } = gameState;

  // Draw active polarity detection links first
  for (const link of polarityLinks) {
    if (link.type === "bridge") continue; // rendered as a solid bridge below
    const isAttract = link.type === "attract";
    ctx.save();
    ctx.strokeStyle = isAttract
      ? `rgba(52, 211, 153, ${0.25 + link.intensity * 0.6})`
      : `rgba(251, 146, 60, ${0.25 + link.intensity * 0.6})`;
    ctx.lineWidth = 1.5 + link.intensity * 2;
    ctx.setLineDash(isAttract ? [4, 4] : [8, 4]);
    ctx.beginPath();
    ctx.moveTo(link.ax, link.ay);
    ctx.lineTo(link.bx, link.by);
    ctx.stroke();
    ctx.setLineDash([]);

    // Midpoint status badge
    const mx = (link.ax + link.bx) / 2;
    const my = (link.ay + link.by) / 2;
    ctx.fillStyle = isAttract ? "#34d399" : "#fb923c";
    ctx.font = "bold 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isAttract ? "ATTRACT" : "REPEL", mx, my - 5);
    ctx.restore();
  }

  // Draw stable magnetic bridges formed by paired opposite-polarity blocks
  for (const br of bridges) {
    const angle = Math.atan2(br.b.y - br.a.y, br.b.x - br.a.x);
    const mx = (br.a.x + br.b.x) / 2;
    const my = (br.a.y + br.b.y) / 2;
    const len = br.dist;

    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(angle);

    // Outer bridge glow
    ctx.fillStyle = "rgba(52, 211, 153, 0.22)";
    ctx.beginPath();
    ctx.roundRect(-len / 2, -13, len, 26, 6);
    ctx.fill();

    // Solid magnetic deck
    ctx.fillStyle = "rgba(6, 78, 59, 0.85)";
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-len / 2, -8, len, 16, 4);
    ctx.fill();
    ctx.stroke();

    // Energy slats across the bridge
    ctx.strokeStyle = "rgba(167, 243, 208, 0.7)";
    ctx.lineWidth = 2;
    for (let sx = -len / 2 + 16; sx < len / 2 - 12; sx += 16) {
      ctx.beginPath();
      ctx.moveTo(sx, -6);
      ctx.lineTo(sx, 6);
      ctx.stroke();
    }

    ctx.restore();

    // Badge
    ctx.save();
    ctx.fillStyle = "#6ee7b7";
    ctx.font = "bold 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("STABLE BRIDGE", mx, my - 16);
    ctx.restore();
  }

  // Draw each positive / negative block
  for (const b of polarityBlocks) {
    const isPos = b.polarity > 0;
    const mainColor = isPos ? "#fb7185" : "#38bdf8";
    const glowColor = isPos ? "rgba(251, 113, 133, 0.35)" : "rgba(56, 189, 248, 0.35)";
    const half = b.size / 2;

    ctx.save();
    ctx.translate(b.x, b.y);

    // Subtle magnetic field ring
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, half + 8 + Math.sin(gameState.elapsed * 3 + b.x) * 2, 0, Math.PI * 2);
    ctx.stroke();

    // Block body
    ctx.fillStyle = isPos ? "#4c0519" : "#082f49";
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = mainColor;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.roundRect(-half, -half, b.size, b.size, 7);
    ctx.fill();
    ctx.stroke();

    // Polarity symbol
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 20px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(b.label, 0, 1);

    ctx.restore();
  }
}

function drawBrokenCables() {
  for (const bc of gameState.brokenCables) {
    const t = bc.age / bc.duration;
    const alpha = Math.max(0, 1 - t);
    const whip = Math.sin(bc.age * 28) * 18 * alpha;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 3 * alpha + 0.5;

    // Ship-side recoiling cable half
    const end1x = bc.mx + (bc.x1 - bc.mx) * (0.25 + t * 0.75);
    const end1y = bc.my + (bc.y1 - bc.my) * (0.25 + t * 0.75) + whip;
    ctx.beginPath();
    ctx.moveTo(bc.x1, bc.y1);
    ctx.quadraticCurveTo((bc.x1 + end1x) / 2, (bc.y1 + end1y) / 2 + whip, end1x, end1y);
    ctx.stroke();

    // Anchor-side recoiling cable half
    const end2x = bc.mx + (bc.x2 - bc.mx) * (0.25 + t * 0.75);
    const end2y = bc.my + (bc.y2 - bc.my) * (0.25 + t * 0.75) - whip;
    ctx.beginPath();
    ctx.moveTo(bc.x2, bc.y2);
    ctx.quadraticCurveTo((bc.x2 + end2x) / 2, (bc.y2 + end2y) / 2 - whip, end2x, end2y);
    ctx.stroke();

    // Spark particles
    for (const s of bc.sparks) {
      if (s.life <= 0) continue;
      ctx.fillStyle = s.color;
      ctx.globalAlpha = s.life / s.maxLife;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating alert text
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#fca5a5";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("CABLE SNAPPED!", bc.mx, bc.my - 14 - t * 24);
    ctx.restore();
  }
}

function drawLevelPanel() {
  const lvl = gameState.level;
  if (!lvl) return;

  const x = 16;
  const y = canvas.height - 108;
  const w = 264;
  const h = 92;

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
  ctx.strokeStyle = lvl.complete ? "#34d399" : "rgba(56, 189, 248, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = lvl.complete ? "#34d399" : "#7dd3fc";
  ctx.font = "bold 11px system-ui, sans-serif";
  ctx.fillText(`LEVEL ${lvl.number}: ${lvl.name.toUpperCase()}`, x + 12, y + 20);

  const items =
    lvl.number === 5
      ? [
          { done: lvl.bridgeDone, text: "Form 2+ stable bridges (+ & −)" },
          { done: lvl.coreCharge >= 1, text: `Hold ${lvl.targetRpm || 30}+ RPM (${Math.round(lvl.coreCharge * 100)}%)` },
          { done: !lvl.failed && lvl.timeLeft > 0, text: `Time left: ${Math.max(0, lvl.timeLeft).toFixed(1)}s` },
        ]
      : lvl.number === 4
      ? [
          { done: lvl.upperCharge >= 1, text: `Upper lane charge (${Math.round(lvl.upperCharge * 100)}%)` },
          { done: lvl.lowerCharge >= 1, text: `Lower lane charge (${Math.round(lvl.lowerCharge * 100)}%)` },
          { done: !lvl.failed && lvl.timeLeft > 0, text: `Time left: ${Math.max(0, lvl.timeLeft).toFixed(1)}s` },
        ]
      : lvl.number === 3
      ? [
          { done: lvl.harpoonDone, text: "Latch onto a moving dock" },
          { done: lvl.bridgeCrossedDone, text: "Cross a bridge in turbulence" },
          {
            done: lvl.flywheelDone,
            text: `Push flywheels ${lvl.targetRpm || 28}+ RPM (${Math.round(lvl.flywheelCharge * 100)}%)`,
          },
        ]
      : lvl.number === 2
      ? [
          { done: lvl.bridgeBuiltDone, text: "Form a stable bridge (+ & −)" },
          { done: lvl.bridgeCrossedDone, text: "Cross the stable bridge" },
          {
            done: lvl.flywheelDone,
            text: `Spin flywheels ${lvl.targetRpm || 22}+ RPM (${Math.round(lvl.flywheelCharge * 100)}%)`,
          },
        ]
      : [
          { done: lvl.movedDone, text: "Fly ship (WASD / Arrows)" },
          { done: lvl.harpoonDone, text: "Latch harpoon (Click / Space)" },
          {
            done: lvl.flywheelDone,
            text: `Spin flywheels ${lvl.targetRpm || 18}+ RPM (${Math.round(lvl.flywheelCharge * 100)}%)`,
          },
        ];

  ctx.font = "11px system-ui, sans-serif";
  items.forEach((item, idx) => {
    const iy = y + 40 + idx * 19;
    ctx.fillStyle = item.done ? "#34d399" : "#e2e8f0";
    ctx.fillText(`${item.done ? "✓" : "○"} ${item.text}`, x + 12, iy);
  });

  // Win / Fail banner for the current level
  if (lvl.complete) {
    ctx.fillStyle = "rgba(6, 78, 59, 0.92)";
    ctx.strokeStyle = "#34d399";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(canvas.width / 2 - 155, 20, 310, 44, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#ecfdf5";
    ctx.font = "bold 15px system-ui, sans-serif";
    ctx.fillText(`★ LEVEL ${lvl.number} COMPLETE! ★`, canvas.width / 2, 41);
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillStyle = "#a7f3d0";
    ctx.fillText(`${lvl.name} cleared — ESC for Menu`, canvas.width / 2, 56);
  } else if (lvl.failed) {
    ctx.fillStyle = "rgba(127, 29, 29, 0.92)";
    ctx.strokeStyle = "#ef4444";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(canvas.width / 2 - 140, 20, 280, 44, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#fef2f2";
    ctx.font = "bold 15px system-ui, sans-serif";
    ctx.fillText("TIME EXPIRED — LEVEL FAILED", canvas.width / 2, 41);
    ctx.font = "11px system-ui, sans-serif";
    ctx.fillStyle = "#fecaca";
    ctx.fillText("Press ESC for Menu to retry", canvas.width / 2, 56);
  }

  ctx.restore();
}

function drawHazards() {
  for (const hz of gameState.hazards) {
    const pulse = 0.85 + 0.15 * Math.sin(gameState.elapsed * 8 + hz.phase);
    ctx.save();
    ctx.translate(hz.x, hz.y);
    ctx.rotate(gameState.elapsed * 3.2 + hz.phase);

    // Outer storm aura
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, hz.radius * 1.45);
    grad.addColorStop(0, "rgba(239, 68, 68, 0.65)");
    grad.addColorStop(1, "rgba(239, 68, 68, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, hz.radius * 1.45 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Spinning jagged cutter spikes
    ctx.fillStyle = "#ef4444";
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const spikes = 6;
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? hz.radius : hz.radius * 0.52;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}

function drawSplitLaneReactor() {
  if (!gameState.level || gameState.level.number !== 4) return;
  const lvl = gameState.level;
  const midY = canvas.height / 2;

  ctx.save();
  // Central reactor divider beam creating upper & lower split pathways
  const pulse = 0.65 + 0.35 * Math.sin(gameState.elapsed * 6);
  ctx.strokeStyle = `rgba(244, 114, 182, ${pulse})`;
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 10]);
  ctx.beginPath();
  ctx.moveTo(90, midY);
  ctx.lineTo(canvas.width - 90, midY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Lane labels
  ctx.font = "bold 10px system-ui, sans-serif";
  ctx.fillStyle = "rgba(125, 211, 252, 0.85)";
  ctx.fillText("UPPER REACTOR LANE", 100, midY - 12);
  ctx.fillStyle = "rgba(196, 181, 253, 0.85)";
  ctx.fillText("LOWER REACTOR LANE", 100, midY + 20);

  // Countdown timer badge
  ctx.textAlign = "center";
  ctx.fillStyle = lvl.timeLeft < 10 ? "#ef4444" : "#fde047";
  ctx.font = "bold 14px ui-monospace, monospace";
  ctx.fillText(`TIME: ${Math.max(0, lvl.timeLeft).toFixed(1)}s`, canvas.width / 2, 26);

  // Dual-target reactor indicators (upper & lower flywheels)
  const drawTarget = (x, y, label, pct, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 26, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 9px system-ui, sans-serif";
    ctx.fillText(label, x, y + 3);
  };
  drawTarget(140, 115, `UP ${Math.round(lvl.upperCharge * 100)}%`, lvl.upperCharge, "#38bdf8");
  drawTarget(140, 385, `LO ${Math.round(lvl.lowerCharge * 100)}%`, lvl.lowerCharge, "#a78bfa");

  ctx.restore();
}

function drawHudBar() {
  const secs = Math.floor(gameState.levelTimer);
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(16, 12, 310, 26, 8);
  ctx.fill();
  ctx.stroke();

  ctx.font = "bold 11px ui-monospace, monospace";
  ctx.fillStyle = "#fde047";
  ctx.fillText(`SCORE: ${gameState.score}`, 26, 29);
  ctx.fillStyle = "#7dd3fc";
  ctx.fillText(`TIME: ${mm}:${ss}`, 122, 29);
  ctx.fillStyle = "#34d399";
  ctx.fillText(`BRIDGES: ${gameState.bridges.length}`, 214, 29);
  ctx.restore();
}

function render() {
  drawSpaceBackground();
  drawSplitLaneReactor();
  drawFlywheels();
  drawPolarityBlocks();
  drawHazards();

  if (gameState.screen === "playing") {
    drawTether();
    drawBrokenCables();
    drawParticles();
    drawHarpoons();
    drawPlayer();
    drawReticle();
    drawTachometer();
    drawLevelPanel();
    drawHudBar();
    drawPauseOverlay();
    ctx.fillStyle = "rgba(226, 232, 240, 0.85)";
    ctx.font = "13px system-ui, sans-serif";
    ctx.fillText(
      "WASD: Fly · Click/Space: Harpoon/Release · Q/E or Wheel: Winch · R: Detach · ESC: Menu",
      16,
      26
    );

    if (gameState.tether) {
      const pct = Math.round(gameState.tether.tension * 100);
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.fillRect(16, 38, 160, 12);
      ctx.fillStyle =
        pct > 65 ? "#ef4444" : pct > 30 ? "#f59e0b" : "#38bdf8";
      ctx.fillRect(16, 38, 1.6 * pct, 12);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "11px system-ui, sans-serif";
      ctx.fillText(`Cable Tension: ${pct}%`, 184, 48);
    }

    if (isPlayerOnBridge()) {
      ctx.fillStyle = "#34d399";
      ctx.font = "bold 12px system-ui, sans-serif";
      ctx.fillText("✓ CROSSING STABLE BRIDGE", 16, 68);
    }
  }
}

function gameLoop(timestamp) {
  if (!gameState.running) return;

  if (!gameState.lastTime) {
    gameState.lastTime = timestamp;
  }

  const deltaTime = Math.min((timestamp - gameState.lastTime) / 1000, 0.1);
  gameState.lastTime = timestamp;

  update(deltaTime);
  render();

  requestAnimationFrame(gameLoop);
}

function initGame() {
  setupInput();
  syncLevelButtons();
  requestAnimationFrame(gameLoop);
}

initGame();
