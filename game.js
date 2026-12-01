const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

// --- 게임 기본 설정 ---
const TILE_SIZE = 32;
const ZOOM = 1.5;
let debugMask = false; // G키: 칠한 마스크 이미지를 겹쳐서 확인 가능

// --- 이미지 캐시 관리 ---
const imageCache = {};
function getImage(src, callback) {
    if (imageCache[src] && imageCache[src].complete && imageCache[src].naturalWidth > 0) {
        if (callback) callback(imageCache[src]);
        return imageCache[src];
    }
    const img = new Image();
    img.onload = () => {
        imageCache[src] = img;
        if (callback) callback(img);
    };
    img.src = src;
    return img;
}

// --- 캐릭터 이미지 불러오기 ---
const playerImg = getImage('assets/character/mona_sheet_.png');
const followerImg = getImage('assets/character/mono_sheet_.png');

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
                portalColor: 'blue',
                side: 'any',
                targetMap: 'room2',
                spawnXRatio: 0.89,
                spawnYRatio: 0.43,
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
                portalColor: 'blue',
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
let currentMapImg = null;
let currentMaskImg = null;

const maskCanvas = document.createElement('canvas');
const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
let maskReady = false;

// 화면 전환 페이드 효과 상태
let fadeAlpha = 0;
let isTransitioning = false;
let waitExitPortal = false; // 스폰 직후 출구에서 한 번 벗어날 때까지 포탈 재발동 방지

// --- 플레이어(모나) & 팔로워(모노) 상태 ---
const player = {
    x: 0,
    y: 0,
    speed: 1.5,
    direction: 0, // 0: 앞, 1: 뒤, 2: 좌, 3: 우
    drawWidth: 20,
    drawHeight: 35,
};

const follower = {
    active: true, // false로 하면 따라다니지 않음
    x: 0,
    y: 0,
    direction: 0,
    drawWidth: 24, // 자동 계산되므로 참고용
    drawHeight: 41,
    followDistance: 22, // 모나랑 겹치지 않게 간격 확보
};

let playerHistory = [];

function resetFollowerPosition() {
    const gap = follower.followDistance * player.speed; // 모나와의 간격(픽셀)

    // 모나가 바라보는 방향의 반대쪽(뒤쪽) 오프셋 계산
    // direction: 0(앞/아래), 1(뒤/위), 2(좌), 3(우)
    let offsetX = 0;
    let offsetY = 0;
    if (player.direction === 0)
        offsetY = -gap; // 앞을 보면 뒤(위)에 배치
    else if (player.direction === 1)
        offsetY = gap; // 뒤를 보면 앞(아래)에 배치
    else if (player.direction === 2)
        offsetX = gap; // 왼쪽을 보면 오른쪽에 배치
    else if (player.direction === 3) offsetX = -gap; // 오른쪽을 보면 왼쪽에 배치

    // 후보 위치 목록 (1순위: 정반대 뒤쪽, 2~4순위: 주변 대각선/옆, 마지막: 모나 위치)
    const candidates = [
        { x: player.x + offsetX, y: player.y + offsetY },
        { x: player.x - offsetY, y: player.y + offsetX },
        { x: player.x + offsetY, y: player.y - offsetX },
        { x: player.x, y: player.y },
    ];

    let spawnPos = { x: player.x, y: player.y };
    for (const pos of candidates) {
        if (canMoveTo(pos.x, pos.y)) {
            spawnPos = pos;
            break;
        }
    }

    follower.x = spawnPos.x;
    follower.y = spawnPos.y;
    follower.direction = player.direction;

    // 스폰 위치에서 모나 위치까지 발자국 히스토리를 부드럽게 채워둠
    playerHistory = [];
    for (let i = 0; i <= follower.followDistance; i++) {
        const t = i / follower.followDistance;
        playerHistory.push({
            x: spawnPos.x + (player.x - spawnPos.x) * t,
            y: spawnPos.y + (player.y - spawnPos.y) * t,
            direction: player.direction,
        });
    }
}

// --- 맵 불러오기 함수 ---
function loadMap(mapKey, spawnXRatio, spawnYRatio, spawnDir, onComplete) {
    const mapData = MAPS[mapKey];
    if (!mapData) return;

    currentMapKey = mapKey;
    maskReady = false;

    let loadedMap = null;
    let loadedMask = null;

    function finishLoading() {
        if (!loadedMap || !loadedMask) return;

        currentMapImg = loadedMap;
        currentMaskImg = loadedMask;

        maskCanvas.width = loadedMask.naturalWidth;
        maskCanvas.height = loadedMask.naturalHeight;
        maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
        maskCtx.drawImage(loadedMask, 0, 0);

        if (spawnXRatio !== undefined && spawnYRatio !== undefined) {
            player.x = Math.floor(loadedMap.naturalWidth * spawnXRatio);
            player.y = Math.floor(loadedMap.naturalHeight * spawnYRatio);
            if (spawnDir !== undefined) player.direction = spawnDir;
        }

        maskReady = true;
        waitExitPortal = true; // 스폰 직후 출구에서 벗어날 때까지 포탈 잠금
        resetFollowerPosition();
        if (onComplete) onComplete();
    }

    getImage(mapData.mapSrc, (img) => {
        loadedMap = img;
        finishLoading();
    });

    getImage(mapData.maskSrc, (img) => {
        loadedMask = img;
        finishLoading();
    });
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
window.addEventListener('blur', () => {
    for (const key in keys) {
        keys[key] = false;
    }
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

    const footLeft = player.x + 8;
    const footRight = player.x + TILE_SIZE - 8;
    const footTop = player.y + TILE_SIZE - 8;
    const footBottom = player.y + TILE_SIZE - 2;

    const checkPoints = [
        { x: footLeft, y: footTop },
        { x: footRight, y: footTop },
        { x: footLeft, y: footBottom },
        { x: footRight, y: footBottom },
    ];

    let detectedType = null;
    let hitPoint = null;

    for (const pt of checkPoints) {
        const type = getPixelType(pt.x, pt.y);
        if (['cyan', 'blue', 'red', 'yellow'].includes(type)) {
            detectedType = type;
            hitPoint = pt;
            break;
        }
    }

    // 스폰 직후 포탈 위에 서 있다면, 완전히 포탈을 벗어날 때까지 대기
    if (waitExitPortal) {
        if (!detectedType) {
            waitExitPortal = false;
        }
        return;
    }

    if (detectedType && hitPoint) {
        const portals = MAPS[currentMapKey]?.portals;
        if (!portals || portals.length === 0) return;

        const ratioX = hitPoint.x / maskCanvas.width;
        const ratioY = hitPoint.y / maskCanvas.height;

        for (const p of portals) {
            const colorMatch = (p.portalColor || 'cyan') === detectedType;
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
    if (isTransitioning || !maskReady) return;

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

    const prevX = player.x;
    const prevY = player.y;

    if (dx !== 0 && canMoveTo(player.x + dx, player.y)) {
        player.x += dx;
    }
    if (dy !== 0 && canMoveTo(player.x, player.y + dy)) {
        player.y += dy;
    }

    // 실제로 좌표가 이동했을 때만 발자국 기록
    const moved = player.x !== prevX || player.y !== prevY;
    if (moved) {
        playerHistory.push({
            x: player.x,
            y: player.y,
            direction: player.direction,
        });

        if (playerHistory.length > follower.followDistance + 1) {
            const target = playerHistory.shift();
            follower.x = target.x;
            follower.y = target.y;
            follower.direction = target.direction;
        }
    } else {
        // 제자리에서 방향만 바꿨을 때도 모노가 방향을 맞춰 바라보게 함
        follower.direction = player.direction;
    }

    checkPortals();
}

// --- 개별 캐릭터 그리기 헬퍼 ---
function drawCharacter(img, entity) {
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const frameWidth = img.naturalWidth / 4;
    const frameHeight = img.naturalHeight;

    // drawHeight만 기준으로 잡고, 가로는 원본 이미지 비율에 딱 맞춰 자동 계산!
    const aspectRatio = frameWidth / frameHeight;
    const finalHeight = entity.drawHeight;
    const finalWidth = Math.round(finalHeight * aspectRatio);

    const drawX = entity.x + (TILE_SIZE - finalWidth) / 2;
    const drawY = entity.y + TILE_SIZE - finalHeight;

    ctx.drawImage(
        img,
        entity.direction * frameWidth,
        0,
        frameWidth,
        frameHeight,
        Math.floor(drawX),
        Math.floor(drawY),
        finalWidth,
        finalHeight
    );
}

// --- 화면 그리기 ---
function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (maskReady && currentMapImg && playerImg.complete && playerImg.naturalWidth > 0) {
        ctx.save();
        ctx.scale(ZOOM, ZOOM);

        const viewWidth = canvas.width / ZOOM;
        const viewHeight = canvas.height / ZOOM;

        let camX = player.x + TILE_SIZE / 2 - viewWidth / 2;
        let camY = player.y + TILE_SIZE / 2 - viewHeight / 2;

        if (currentMapImg.naturalWidth <= viewWidth) {
            camX = (currentMapImg.naturalWidth - viewWidth) / 2;
        } else {
            camX = Math.max(0, Math.min(camX, currentMapImg.naturalWidth - viewWidth));
        }

        if (currentMapImg.naturalHeight <= viewHeight) {
            camY = (currentMapImg.naturalHeight - viewHeight) / 2;
        } else {
            camY = Math.max(0, Math.min(camY, currentMapImg.naturalHeight - viewHeight));
        }

        ctx.translate(-Math.floor(camX), -Math.floor(camY));

        // 1. 현재 맵 그리기
        ctx.drawImage(currentMapImg, 0, 0);

        // 2. G키 디버그 모드
        if (debugMask && currentMaskImg) {
            ctx.globalAlpha = 0.45;
            ctx.drawImage(currentMaskImg, 0, 0);
            ctx.globalAlpha = 1.0;
        }

        // 3. 캐릭터 그리기 (Y좌표 기준 정렬로 앞뒤 겹침 자연스럽게 처리)
        const renderList = [{ img: playerImg, entity: player }];
        if (follower.active) {
            renderList.push({ img: followerImg, entity: follower });
        }
        renderList.sort((a, b) => a.entity.y - b.entity.y);

        for (const item of renderList) {
            drawCharacter(item.img, item.entity);
        } 

        ctx.restore();
    }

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
