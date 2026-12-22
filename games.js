const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const mainMenu = document.getElementById("mainMenu");
const startBtn = document.getElementById("startBtn");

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
    { x: 110, y: 365, width: 150, height: 22, phase: 0.2, glow: "#38bdf8" },
    { x: 330, y: 315, width: 180, height: 24, phase: 1.4, glow: "#818cf8" },
    { x: 585, y: 385, width: 145, height: 22, phase: 2.6, glow: "#34d399" },
    { x: 60, y: 235, width: 95, height: 18, phase: 3.3, glow: "#f472b6" },
    { x: 645, y: 245, width: 105, height: 18, phase: 4.1, glow: "#38bdf8" },
  ];
}

const gameState = {
  screen: "menu", // "menu" | "playing"
  lastTime: 0,
  elapsed: 0,
  running: true,
  keys: new Set(),
  stars: createStars(130),
  clouds: createClouds(10),
  whales: createWhales(),
  platforms: createFloatingPlatforms(),
  player: {
    x: canvas.width / 2 - 20,
    y: canvas.height / 2 - 20,
    width: 40,
    height: 40,
    speed: 260,
    color: "#38bdf8",
  },
};

function startGame() {
  gameState.screen = "playing";
  gameState.player.x = canvas.width / 2 - gameState.player.width / 2;
  gameState.player.y = canvas.height - 90;
  mainMenu.classList.add("hidden");
}

function showMenu() {
  gameState.screen = "menu";
  gameState.keys.clear();
  mainMenu.classList.remove("hidden");
}

function setupInput() {
  startBtn.addEventListener("click", startGame);

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (key === "escape" && gameState.screen === "playing") {
      showMenu();
      return;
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
}

function update(deltaTime) {
  gameState.elapsed += deltaTime;
  updateStars(deltaTime);
  updateEnvironment(deltaTime);

  if (gameState.screen !== "playing") return;

  const { player, keys } = gameState;
  let dx = 0;
  let dy = 0;

  if (keys.has("arrowleft") || keys.has("a")) dx -= 1;
  if (keys.has("arrowright") || keys.has("d")) dx += 1;
  if (keys.has("arrowup") || keys.has("w")) dy -= 1;
  if (keys.has("arrowdown") || keys.has("s")) dy += 1;

  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }

  player.x += dx * player.speed * deltaTime;
  player.y += dy * player.speed * deltaTime;

  // Keep player inside canvas bounds
  player.x = Math.max(0, Math.min(canvas.width - player.width, player.x));
  player.y = Math.max(0, Math.min(canvas.height - player.height, player.y));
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

function drawPlayer() {
  const { player } = gameState;
  const cx = player.x + player.width / 2;

  ctx.save();
  ctx.fillStyle = player.color;
  ctx.beginPath();
  ctx.moveTo(cx, player.y);
  ctx.lineTo(player.x + player.width, player.y + player.height);
  ctx.lineTo(cx, player.y + player.height - 10);
  ctx.lineTo(player.x, player.y + player.height);
  ctx.closePath();
  ctx.fill();

  // Thruster glow
  ctx.fillStyle = "#f59e0b";
  ctx.beginPath();
  ctx.arc(cx, player.y + player.height - 2, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function render() {
  drawSpaceBackground();

  if (gameState.screen === "playing") {
    drawPlayer();
    ctx.fillStyle = "rgba(226, 232, 240, 0.85)";
    ctx.font = "13px system-ui, sans-serif";
    ctx.fillText("Press ESC for Menu", 16, 26);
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
  requestAnimationFrame(gameLoop);
}

initGame();
