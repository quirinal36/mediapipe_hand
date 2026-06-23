const GAME_DURATION = 30;
const SPAWN_INTERVAL = 500;
const BLOCK_SIZE = 74;
const BLOCK_MIN_SPEED = 180;
const BLOCK_MAX_SPEED = 300;
const MOUTH_RADIUS_MIN = 18;
const MOUTH_GUIDE_RADIUS = 24;
const BLOCK_FILL = '#ffb15c';
const BLOCK_STROKE = '#f08a5d';
const BACKGROUND_GRADIENT_TOP = '#09111c';
const BACKGROUND_GRADIENT_BOTTOM = '#15263a';

const video = document.getElementById('video');
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const timeValue = document.getElementById('timeValue');
const scoreValue = document.getElementById('scoreValue');
const startOverlay = document.getElementById('startOverlay');
const endOverlay = document.getElementById('endOverlay');
const finalScore = document.getElementById('finalScore');
const startButton = document.getElementById('startButton');
const restartButton = document.getElementById('restartButton');

let camera = null;
let faceMesh = null;
let canvasWidth = 0;
let canvasHeight = 0;
let isRunning = false;
let isReady = false;
let score = 0;
let blocks = [];
let mouthPoint = null;
let mouthRadius = MOUTH_RADIUS_MIN;
let mouthOpenEnough = false;
let spawnTimer = 0;
let gameStartTime = 0;
let remainingTime = GAME_DURATION;
let lastFrameTime = performance.now();
let animationId = 0;
let detectBusy = false;

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  canvasWidth = Math.floor(rect.width);
  canvasHeight = Math.floor(rect.height);
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;
}

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

function createBlock() {
  const size = BLOCK_SIZE;
  const minX = 12;
  const maxX = Math.max(minX, canvasWidth - size - 12);

  blocks.push({
    x: randomBetween(minX, maxX),
    y: -size,
    size,
    speed: randomBetween(BLOCK_MIN_SPEED, BLOCK_MAX_SPEED),
  });
}

function resetGame() {
  score = 0;
  blocks = [];
  mouthPoint = null;
  mouthRadius = MOUTH_RADIUS_MIN;
  mouthOpenEnough = false;
  spawnTimer = 0;
  remainingTime = GAME_DURATION;
  gameStartTime = performance.now();
  lastFrameTime = performance.now();
  scoreValue.textContent = '0';
  timeValue.textContent = GAME_DURATION.toFixed(1);
  finalScore.textContent = '0';
  endOverlay.classList.add('hidden');
}

function startGame() {
  resizeCanvas();
  resetGame();
  isRunning = true;
  startOverlay.classList.add('hidden');
  if (!isReady) {
    initCameraAndHands().catch((error) => {
      console.error(error);
      isRunning = false;
      startOverlay.classList.remove('hidden');
      alert('카메라 또는 MediaPipe 초기화에 실패했습니다. 브라우저 권한과 네트워크를 확인해 주세요.');
    });
  }
}

function endGame() {
  isRunning = false;
  finalScore.textContent = String(score);
  endOverlay.classList.remove('hidden');
}

function updateTimer(now) {
  const elapsed = (now - gameStartTime) / 1000;
  remainingTime = Math.max(0, GAME_DURATION - elapsed);
  timeValue.textContent = remainingTime.toFixed(1);
  if (remainingTime <= 0) {
    endGame();
  }
}

function updateBlocks(dt) {
  spawnTimer += dt * 1000;
  while (spawnTimer >= SPAWN_INTERVAL) {
    spawnTimer -= SPAWN_INTERVAL;
    createBlock();
  }

  blocks = blocks.filter((block) => {
    block.y += block.speed * dt;
    return block.y < canvasHeight + block.size;
  });
}

function handleCollisions() {
  if (!mouthPoint) {
    return;
  }

  const { x, y } = mouthPoint;
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    const block = blocks[i];
    const nearestX = Math.max(block.x, Math.min(x, block.x + block.size));
    const nearestY = Math.max(block.y, Math.min(y, block.y + block.size));
    const dx = x - nearestX;
    const dy = y - nearestY;
    const hit = (dx * dx) + (dy * dy) <= mouthRadius * mouthRadius;

    if (hit && mouthOpenEnough) {
      blocks.splice(i, 1);
      score += 1;
      scoreValue.textContent = String(score);
    }
  }
}

function drawRoundedRect(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawScene() {
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  if (video.readyState >= 2) {
    ctx.drawImage(video, 0, 0, canvasWidth, canvasHeight);
  } else {
    const gradient = ctx.createLinearGradient(0, 0, canvasWidth, canvasHeight);
    gradient.addColorStop(0, BACKGROUND_GRADIENT_TOP);
    gradient.addColorStop(1, BACKGROUND_GRADIENT_BOTTOM);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  }

  blocks.forEach((block) => {
    const x = block.x;
    const y = block.y;
    const size = block.size;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.16)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 8;
    drawRoundedRect(x, y, size, size, 14);
    ctx.fillStyle = BLOCK_FILL;
    ctx.fill();
    ctx.shadowColor = 'transparent';

    ctx.lineWidth = 3;
    ctx.strokeStyle = BLOCK_STROKE;
    ctx.stroke();
  });

  if (mouthPoint) {
    ctx.beginPath();
    ctx.arc(mouthPoint.x, mouthPoint.y, MOUTH_GUIDE_RADIUS, 0, Math.PI * 2);
    ctx.strokeStyle = mouthOpenEnough ? 'rgba(71, 199, 182, 0.95)' : 'rgba(233, 241, 251, 0.2)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(mouthPoint.x, mouthPoint.y, mouthRadius + 18, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(71, 199, 182, 0.42)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(mouthPoint.x, mouthPoint.y, mouthRadius + 10, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(71, 199, 182, 0.16)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(mouthPoint.x, mouthPoint.y, mouthRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#47c7b6';
    ctx.fill();
  }
}

function loop(now) {
  const dt = Math.min(0.032, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  if (isRunning) {
    updateTimer(now);
    if (isRunning) {
      updateBlocks(dt);
      handleCollisions();
    }
  }

  drawScene();
  animationId = requestAnimationFrame(loop);
}

async function initCameraAndHands() {
  if (isReady) {
    return;
  }

  faceMesh = new FaceMesh({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`,
  });
  faceMesh.setOptions({
    maxNumFaces: 1,
    refineLandmarks: true,
    minDetectionConfidence: 0.75,
    minTrackingConfidence: 0.75,
  });
  faceMesh.onResults((results) => {
    const landmarks = results.multiFaceLandmarks?.[0];
    if (landmarks?.length) {
      const upperLip = landmarks[13];
      const lowerLip = landmarks[14];
      const leftCorner = landmarks[61];
      const rightCorner = landmarks[291];
      const centerX = ((upperLip.x + lowerLip.x) * 0.5) * canvasWidth;
      const centerY = (upperLip.y + lowerLip.y) * 0.5 * canvasHeight;
      const lipWidth = Math.hypot(leftCorner.x - rightCorner.x, leftCorner.y - rightCorner.y) * canvasWidth;
      const lipHeight = Math.hypot(upperLip.x - lowerLip.x, upperLip.y - lowerLip.y) * canvasHeight;

      mouthPoint = {
        x: centerX,
        y: centerY,
      };
      mouthRadius = Math.max(
        MOUTH_RADIUS_MIN,
        lipWidth * 0.22,
        lipHeight * 1.4
      );
      mouthOpenEnough = lipHeight >= MOUTH_GUIDE_RADIUS;
    } else {
      mouthPoint = null;
      mouthOpenEnough = false;
    }
  });

  camera = new Camera(video, {
    onFrame: async () => {
      if (detectBusy) {
        return;
      }
      detectBusy = true;
      try {
        await faceMesh.send({ image: video });
      } finally {
        detectBusy = false;
      }
    },
    width: 1280,
    height: 720,
  });

  await camera.start();
  isReady = true;
}

window.addEventListener('resize', resizeCanvas);
startButton.addEventListener('click', startGame);
restartButton.addEventListener('click', startGame);

resizeCanvas();
requestAnimationFrame(loop);
