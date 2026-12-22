const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const mainMenu = document.getElementById("mainMenu");
const startBtn = document.getElementById("startBtn");

function createStars(count) {
  return Array.from({ length: count }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    radius: Math.random() * 1.8 + 0.4,
    speed: Math.random() * 55 + 15,
    alpha: Math.random() * 0.65 + 0.35,
    twinkleOffset: Math.random() * Math.PI * 2,
  }));
}

const gameState = {
  screen: "menu", // "menu" | "playing"
  lastTime: 0,
  elapsed: 0,
  running: true,
  keys: new Set(),
  stars: createStars(120),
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
    star.y += star.speed * deltaTime;
    if (star.y > canvas.height) {
      star.y = -2;
      star.x = Math.random() * canvas.width;
    }
  }
}

function update(deltaTime) {
  gameState.elapsed += deltaTime;
  updateStars(deltaTime);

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

function drawSpaceBackground() {
  // Deep space gradient
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, "#020617");
  bg.addColorStop(0.55, "#0b1120");
  bg.addColorStop(1, "#131231");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle nebula glows
  const nebulaA = ctx.createRadialGradient(180, 120, 10, 180, 120, 220);
  nebulaA.addColorStop(0, "rgba(56, 189, 248, 0.14)");
  nebulaA.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = nebulaA;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const nebulaB = ctx.createRadialGradient(640, 380, 10, 640, 380, 250);
  nebulaB.addColorStop(0, "rgba(168, 85, 247, 0.16)");
  nebulaB.addColorStop(1, "rgba(168, 85, 247, 0)");
  ctx.fillStyle = nebulaB;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Twinkling drifting stars
  for (const star of gameState.stars) {
    const twinkle = 0.75 + 0.25 * Math.sin(gameState.elapsed * 2.5 + star.twinkleOffset);
    ctx.fillStyle = `rgba(226, 232, 240, ${(star.alpha * twinkle).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
    ctx.fill();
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
