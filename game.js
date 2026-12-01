const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

// --- 게임 기본 설정 ---
const TILE_SIZE = 32;
const ZOOM = 1.5;
let debugMask = false; // G키: 칠한 마스크 이미지를 겹쳐서 확인 가능

// --- 캐릭터 이미지 불러오기 ---
const playerImg = new Image();
playerImg.src = 'assets/character/mona_sheet_.png';

// --- 맵 데이터 정의 ---
const MAPS = {
    village: {
        mapSrc: 'assets/map/village.jpg',
        maskSrc: 'assets/map/village_marked.jpg',
        portals: [
            {
                portalColor: 'cyan',
                side: 'any',
                targetMap: 'path1',
                spawnXRatio: 0.05,
                spawnYRatio: 0.72,
                spawnDir: 3,
            },
        ],
    },
    path1: {
        mapSrc: 'assets/map/path1.jpg',
        maskSrc: 'assets/map/path1_marked.jpg',
        portals: [
            {
                portalColor: 'cyan',
                side: 'left',
                targetMap: 'village',
                spawnXRatio: 0.85,
                spawnYRatio: 0.11,
                spawnDir: 2,
            },
            {
                portalColor: 'cyan',
                side: 'right',
                targetMap: 'path2',
                spawnXRatio: 0.05,
                spawnYRatio: 0.43,
                spawnDir: 3,
            },
        ],
    },
    path2: {
        mapSrc: 'assets/map/path2.jpg',
        maskSrc: 'assets/map/path2_marked.jpg',
        portals: [
            {
                portalColor: 'cyan',
                side: 'left',
                targetMap: 'path1',
                spawnXRatio: 0.93,
                spawnYRatio: 0.43,
                spawnDir: 2,
            },
            {
                portalColor: 'cyan',
                side: 'right',
                targetMap: 'entrance1',
                spawnXRatio: 0.12,
                spawnYRatio: 0.85,
                spawnDir: 3,
            },
        ],
    },
    entrance1: {
        mapSrc: 'assets/map/entrance1.jpg',
        maskSrc: 'assets/map/entrance1_marked.jpg',
        portals: [
            {
                portalColor: 'cyan',
                side: 'bottom',
                targetMap: 'path2',
                spawnXRatio: 0.93,
                spawnYRatio: 0.43,
                spawnDir: 2,
            },
            {
                portalColor: 'cyan',
                side: 'top',
                targetMap: 'entrance2',
                spawnXRatio: 0.48,
                spawnYRatio: 0.92,
                spawnDir: 1,
            },
        ],
    },
    entrance2: {
        mapSrc: 'assets/map/entrance2.jpg',
        maskSrc: 'assets/map/entrance2_marked.jpg',
        portals: [
            {
                portalColor: 'cyan',
                side: 'bottom',
                targetMap: 'entrance1',
                spawnXRatio: 0.48,
                spawnYRatio: 0.07,
                spawnDir: 0,
            },
            {
                portalColor: 'cyan',
                side: 'top',
                targetMap: 'castle',
                spawnXRatio: 0.48,
                spawnYRatio: 0.88,
                spawnDir: 1,
            },
        ],
    },
    castle: {
        mapSrc: 'assets/map/map_castle.jpg',
        maskSrc: 'assets/map/map_castle_marked.jpg',
        portals: [
            {
                portalColor: 'cyan',
                side: 'any',
                targetMap: 'entrance2',
                spawnXRatio: 0.48,
                spawnYRatio: 0.16,
                spawnDir: 0,
            },
            {
                portalColor: 'red',
                side: 'any',
                targetMap: 'room1',
                spawnXRatio: 0.65,
                spawnYRatio: 0.8,
                spawnDir: 1,
            },
            {
                portalColor: 'blue', // castle 파란 문 -> room2 방 한가운데로 소환!
                side: 'any',
                targetMap: 'room2',
                spawnXRatio: 0.5, // 가로 정중앙!
                spawnYRatio: 0.6, // 세로 정중앙 넓은 바닥!
                spawnDir: 2,
            },
        ],
    },
    room1: {
        mapSrc: 'assets/map/room1.jpg',
        maskSrc: 'assets/map/room1_marked.jpg',
        portals: [
            {
                portalColor: 'red',
                side: 'any',
                targetMap: 'castle',
                spawnXRatio: 0.72,
                spawnYRatio: 0.49,
                spawnDir: 0,
            },
        ],
    },
    room2: {
        mapSrc: 'assets/map/room2.jpg',
        maskSrc: 'assets/map/room2_marked.jpg',
        portals: [
            {
                portalColor: 'blue', // 오른쪽 파란색 출구 -> 다시 castle로!
                side: 'any',
                targetMap: 'castle',
                spawnXRatio: 0.27,
                spawnYRatio: 0.49,
                spawnDir: 0,
            },
        ],
    },
};

// --- 현재 활성화된 맵 관리 ---
let currentMapKey = 'village';
const mapImg = new Image();
const walkMaskImg = new Image();

const maskCanvas = document.createElement('canvas');
const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
let maskReady = false;

// 화면 전환 페이드 효과 상태
let fadeAlpha = 0;
let isTransitioning = false;

// --- 플레이어 상태 ---
const player = {
    x: 0,
    y: 0,
    speed: 1.5,
    direction: 0, // 0: 앞, 1: 뒤, 2: 좌, 3: 우
    drawWidth: 26,
    drawHeight: 44,
};

// --- 맵 불러오기 함수 ---
function loadMap(mapKey, spawnXRatio, spawnYRatio, spawnDir, onComplete) {
    const mapData = MAPS[mapKey];
    if (!mapData) return;

    currentMapKey = mapKey;
    maskReady = false;

    let mapLoaded = false;
    let maskLoaded = false;

    function finishLoading() {
        if (!mapLoaded || !maskLoaded) return;

        if (spawnXRatio !== undefined && spawnYRatio !== undefined) {
            player.x = Math.floor(mapImg.naturalWidth * spawnXRatio);
            player.y = Math.floor(mapImg.naturalHeight * spawnYRatio);
            if (spawnDir !== undefined) player.direction = spawnDir;
        }
        maskReady = true;
        if (onComplete) onComplete();
    }

    mapImg.onload = () => {
        mapLoaded = true;
        finishLoading();
    };

    walkMaskImg.onload = () => {
        maskCanvas.width = walkMaskImg.naturalWidth;
        maskCanvas.height = walkMaskImg.naturalHeight;
        maskCtx.drawImage(walkMaskImg, 0, 0);
        maskLoaded = true;
        finishLoading();
    };

    mapImg.src = mapData.mapSrc;
    walkMaskImg.src = mapData.maskSrc;
}

// 첫 시작 맵(마을 아래쪽 광장) 로드
loadMap('village', 0.48, 0.8, 0);

// --- 키보드 입력 처리 ---
const keys = {};
window.addEventListener('keydown', (e) => {
    keys[e.key] = true;
    if (e.key === 'g' || e.key === 'G') {
        debugMask = !debugMask;
    }
});
window.addEventListener('keyup', (e) => {
    keys[e.key] = false;
});

// --- 픽셀 색상 판독 (길 + 4가지 포탈 색상 구분) ---
function getPixelType(px, py) {
    if (!maskReady) return 'walk';
    if (px < 0 || py < 0 || px >= maskCanvas.width || py >= maskCanvas.height) {
        return 'wall';
    }

    try {
        const pixel = maskCtx.getImageData(Math.floor(px), Math.floor(py), 1, 1).data;
        const r = pixel[0];
        const g = pixel[1];
        const b = pixel[2];

        // 1. 하늘색 포탈 (cyan)
        if (b > 170 && g > 150 && b - r > 50) {
            return 'cyan';
        }
        // 2. 진한 파란색 문 (blue)
        if (b > 140 && g < 110 && r < 80) {
            return 'blue';
        }
        // 3. 노란색 문 (yellow)
        if (r > 180 && g > 180 && b < 100) {
            return 'yellow';
        }
        // 4. 진한 빨간색 문 (red)
        if (r > 130 && g < 65 && b < 65) {
            return 'red';
        }
        // 5. 연분홍색 길 (walk)
        if (r > 160 && r - g > 20 && r - b > 20) {
            return 'walk';
        }
        return 'wall';
    } catch (err) {
        return 'walk';
    }
}

// --- 캐릭터 발밑 충돌 체크 ---
function canMoveTo(nextX, nextY) {
    const footLeft = nextX + 8;
    const footRight = nextX + TILE_SIZE - 8;
    const footTop = nextY + TILE_SIZE - 8;
    const footBottom = nextY + TILE_SIZE - 2;

    const points = [
        getPixelType(footLeft, footTop),
        getPixelType(footRight, footTop),
        getPixelType(footLeft, footBottom),
        getPixelType(footRight, footBottom),
    ];

    return !points.includes('wall');
}

// --- 포탈 접촉 체크 ---
function checkPortals() {
    if (isTransitioning || !maskReady) return;

    const footCenterX = player.x + TILE_SIZE / 2;
    const footCenterY = player.y + TILE_SIZE - 6;
    const tileType = getPixelType(footCenterX, footCenterY);

    if (['cyan', 'blue', 'red', 'yellow'].includes(tileType)) {
        const portals = MAPS[currentMapKey]?.portals;
        if (!portals || portals.length === 0) return;

        const ratioX = footCenterX / maskCanvas.width;
        const ratioY = footCenterY / maskCanvas.height;

        for (let p of portals) {
            const colorMatch = (p.portalColor || 'cyan') === tileType;
            const sideMatch =
                p.side === 'any' ||
                (p.side === 'left' && ratioX < 0.5) ||
                (p.side === 'right' && ratioX >= 0.5) ||
                (p.side === 'top' && ratioY < 0.5) ||
                (p.side === 'bottom' && ratioY >= 0.5);

            if (colorMatch && sideMatch) {
                triggerMapTransition(p);
                break;
            }
        }
    }
}

function triggerMapTransition(nextInfo) {
    isTransitioning = true;

    const fadeOut = setInterval(() => {
        fadeAlpha += 0.06;
        if (fadeAlpha >= 1) {
            fadeAlpha = 1;
            clearInterval(fadeOut);

            loadMap(
                nextInfo.targetMap,
                nextInfo.spawnXRatio,
                nextInfo.spawnYRatio,
                nextInfo.spawnDir,
                () => {
                    setTimeout(() => {
                        const fadeIn = setInterval(() => {
                            fadeAlpha -= 0.06;
                            if (fadeAlpha <= 0) {
                                fadeAlpha = 0;
                                clearInterval(fadeIn);
                                isTransitioning = false;
                            }
                        }, 25);
                    }, 350);
                }
            );
        }
    }, 25);
}

// --- 이동 업데이트 ---
function update() {
    if (isTransitioning) return;

    let dx = 0;
    let dy = 0;

    if (keys['ArrowDown'] || keys['s'] || keys['S']) {
        dy = player.speed;
        player.direction = 0;
    } else if (keys['ArrowUp'] || keys['w'] || keys['W']) {
        dy = -player.speed;
        player.direction = 1;
    } else if (keys['ArrowLeft'] || keys['a'] || keys['A']) {
        dx = -player.speed;
        player.direction = 2;
    } else if (keys['ArrowRight'] || keys['d'] || keys['D']) {
        dx = player.speed;
        player.direction = 3;
    }

    if (dx !== 0 && canMoveTo(player.x + dx, player.y)) {
        player.x += dx;
    }
    if (dy !== 0 && canMoveTo(player.x, player.y + dy)) {
        player.y += dy;
    }

    checkPortals();
}

// --- 화면 그리기 ---
function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!mapImg.complete || mapImg.naturalWidth === 0 || !playerImg.complete) return;

    ctx.save();
    ctx.scale(ZOOM, ZOOM);

    const viewWidth = canvas.width / ZOOM;
    const viewHeight = canvas.height / ZOOM;

    let camX = player.x + TILE_SIZE / 2 - viewWidth / 2;
    let camY = player.y + TILE_SIZE / 2 - viewHeight / 2;

    if (mapImg.naturalWidth <= viewWidth) {
        camX = (mapImg.naturalWidth - viewWidth) / 2;
    } else {
        camX = Math.max(0, Math.min(camX, mapImg.naturalWidth - viewWidth));
    }

    if (mapImg.naturalHeight <= viewHeight) {
        camY = (mapImg.naturalHeight - viewHeight) / 2;
    } else {
        camY = Math.max(0, Math.min(camY, mapImg.naturalHeight - viewHeight));
    }

    ctx.translate(-Math.floor(camX), -Math.floor(camY));

    // 1. 현재 맵 그리기
    ctx.drawImage(mapImg, 0, 0);

    // 2. G키 디버그 모드
    if (debugMask && maskReady) {
        ctx.globalAlpha = 0.45;
        ctx.drawImage(walkMaskImg, 0, 0);
        ctx.globalAlpha = 1.0;
    }

    // 3. 캐릭터 그리기
    const frameWidth = playerImg.naturalWidth / 4;
    const frameHeight = playerImg.naturalHeight;
    const drawX = player.x + (TILE_SIZE - player.drawWidth) / 2;
    const drawY = player.y + TILE_SIZE - player.drawHeight;

    ctx.drawImage(
        playerImg,
        player.direction * frameWidth,
        0,
        frameWidth,
        frameHeight,
        Math.floor(drawX),
        Math.floor(drawY),
        player.drawWidth,
        player.drawHeight
    );

    ctx.restore();

    // 4. 암전(페이드) 효과
    if (fadeAlpha > 0) {
        ctx.fillStyle = `rgba(0, 0, 0, ${fadeAlpha})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
}

function gameLoop() {
    update();
    draw();
    requestAnimationFrame(gameLoop);
}

gameLoop();
