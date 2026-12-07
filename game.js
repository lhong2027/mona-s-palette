const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// =====================================================
// 게임 기본 설정
// =====================================================
const TILE_SIZE = 32;

// 화면 배율은 정수(1, 2, 3...)로 써야 도트가 고르게 보여요.
// VIEW는 "게임 세계에서 한 화면에 보이는 크기(px)"예요.
const ZOOM = 2;
const VIEW_WIDTH = 416;
const VIEW_HEIGHT = 312;

// 캔버스 실제 크기를 VIEW × ZOOM으로 맞춤 (HTML의 width/height는 무시됨)
canvas.width = VIEW_WIDTH * ZOOM;
canvas.height = VIEW_HEIGHT * ZOOM;
// 캔버스 크기를 바꾸면 설정이 초기화되므로 크기 지정 "다음에" 꺼줘야 함
ctx.imageSmoothingEnabled = false;

let debugMask = false; // G키: 마스크 + 격자 + 좌표 표시

// =====================================================
// 스토리 진행 플래그
// =====================================================
// 이벤트에서 flags.이름 = true 로 기록하고, 맵/대사에서 꺼내 씀
// 논세이브라서 새로고침하면 전부 초기화돼요.
const flags = {};

// =====================================================
// 이미지 캐시 관리
// =====================================================
const imageCache = {};

function getImage(src, callback) {
    let img = imageCache[src];

    // 처음 요청하는 이미지면 바로 캐시에 등록 (중복 로딩 방지)
    if (!img) {
        img = new Image();
        img.onerror = () => {
            console.error('[이미지 없음] 경로를 확인하세요:', src);
        };
        imageCache[src] = img;
        img.src = src;
    }

    if (callback) {
        if (img.complete && img.naturalWidth > 0) {
            callback(img); // 이미 불러온 이미지
        } else {
            img.addEventListener('load', () => callback(img), { once: true }); // 불러오는 중
        }
    }
    return img;
}

// =====================================================
// 캐릭터 스프라이트 시트 설정
// =====================================================
// 세로 4줄 = 방향(앞, 뒤, 좌, 우), 가로 4칸 = 걷기 프레임
// 1칸 정지 → 2칸 걷기 → 3칸 정지 → 4칸 걷기
const WALK_SHEET = {
    framesPerDir: 4,
    dirIndex: [0, 1, 2, 3], // 게임 방향(0:앞 1:뒤 2:좌 3:우)이 시트의 몇 번째 줄인지
    walkCycle: [0, 1, 2, 3], // 걸을 때 재생할 칸 순서 (0부터 셈)
    idleFrame: 0, // 멈춰 있을 때 칸
    ticksPerFrame: 8, // 몇 틱(1/60초)마다 다음 칸으로 넘길지 (작을수록 빠름)
};

// =====================================================
// 캐릭터 이미지 불러오기
// =====================================================
const playerImg = getImage('assets/character/mona_sheet.png');
const followerImg = getImage('assets/character/mono_sheet_.png');

// =====================================================
// 맵 데이터 정의
// =====================================================
// 마스크 색상 규칙
//   연한 빨강 = 걷기 가능      하늘색 = 맵 전환
//   진한 빨강 = room1 문       파랑 = room2 문      노랑 = room3 문
//   초록 = 못 지나감 + Z키로 조사
//
// [포탈] portalColor + side(any / left / right / top / bottom)로 어떤 포탈인지 구분
//
// [스폰 위치] 아래 셋 중 하나 (위에 있는 것이 우선)
//   1) 픽셀:  spawnX: 12, spawnY: 285     ← 지금 쓰는 방식 (G키 화면의 "spawnX/spawnY" 값)
//   2) 칸:    spawnTileX: 3, spawnTileY: 12
//   3) 비율:  spawnXRatio: 0.05, spawnYRatio: 0.72
// spawnDir: 0 앞, 1 뒤, 2 좌, 3 우
//
// [조사 이벤트] events: [{ at: [x, y], lines: [...], onEnd() {...} }]
//   at    = 초록 영역 안의 아무 픽셀 좌표 (G키를 누르면 초록 영역마다 at 값이 표시돼요)
//   lines = 대사 배열, 또는 상황에 따라 다른 대사를 돌려주는 함수
//   onEnd = 대사가 끝난 뒤 실행할 일 (선택)
//
// [맵 변화] mapSrc / maskSrc 자리에 함수를 쓰면 플래그에 따라 다른 그림을 보여줌
const MAPS = {
    village: {
        mapSrc: 'assets/map/village.jpg',
        maskSrc: 'assets/map/village_marked.png',
        portals: [
            {
                portalColor: 'cyan',
                side: 'any',
                targetMap: 'path1',
                spawnX: 12,
                spawnY: 285,
                spawnDir: 3,
            },
        ],
        events: [
            { at: [292, 216], lines: ['(조사 테스트: 마을 위쪽 표지판)'] },
            { at: [168, 380], lines: ['(조사 테스트: 마을 왼쪽 표지판)'] },
            { at: [504, 476], lines: ['(조사 테스트: 마을 오른쪽 표지판)'] },
        ],
    },
    path1: {
        mapSrc: 'assets/map/path1.jpg',
        maskSrc: 'assets/map/path1_marked.png',
        portals: [
            {
                portalColor: 'cyan',
                side: 'left',
                targetMap: 'village',
                spawnX: 571,
                spawnY: 69,
                spawnDir: 2,
            },
            {
                portalColor: 'cyan',
                side: 'right',
                targetMap: 'path2',
                spawnX: 12,
                spawnY: 153,
                spawnDir: 3,
            },
        ],
    },
    path2: {
        mapSrc: 'assets/map/path2.jpg',
        maskSrc: 'assets/map/path2_marked.png',
        portals: [
            {
                portalColor: 'cyan',
                side: 'left',
                targetMap: 'path1',
                spawnX: 627,
                spawnY: 153,
                spawnDir: 2,
            },
            {
                portalColor: 'cyan',
                side: 'right',
                targetMap: 'entrance1',
                spawnX: 12,
                spawnY: 521,
                spawnDir: 3,
            },
        ],
    },
    entrance1: {
        mapSrc: 'assets/map/entrance1.jpg',
        maskSrc: 'assets/map/entrance1_marked.png',
        portals: [
            // 왼쪽 아래 포탈. 'left'로 쓰면 위쪽 포탈의 왼쪽 절반도 걸려서 'bottom'으로 구분
            {
                portalColor: 'cyan',
                side: 'bottom',
                targetMap: 'path2',
                spawnX: 627,
                spawnY: 153,
                spawnDir: 2,
            },
            {
                portalColor: 'cyan',
                side: 'top',
                targetMap: 'entrance2',
                spawnX: 144,
                spawnY: 589,
                spawnDir: 1,
            },
        ],
    },
    entrance2: {
        mapSrc: 'assets/map/entrance2.jpg',
        maskSrc: 'assets/map/entrance2_marked.png',
        portals: [
            {
                portalColor: 'cyan',
                side: 'bottom',
                targetMap: 'entrance1',
                spawnX: 144,
                spawnY: 32,
                spawnDir: 0,
            },
            {
                portalColor: 'cyan',
                side: 'top',
                targetMap: 'castle',
                spawnX: 320,
                spawnY: 333,
                spawnDir: 1,
            },
        ],
        events: [{ at: [208, 112], lines: ['(조사 테스트: 성 앞 표지판)'] }],
    },
    castle: {
        mapSrc: 'assets/map/map_castle.jpg',
        maskSrc: 'assets/map/map_castle_marked.png',
        portals: [
            {
                portalColor: 'cyan',
                side: 'any',
                targetMap: 'entrance2',
                spawnX: 144,
                spawnY: 76,
                spawnDir: 0,
            },
            {
                portalColor: 'red',
                side: 'any',
                targetMap: 'room1',
                spawnX: 248,
                spawnY: 301,
                spawnDir: 1,
            },
            {
                portalColor: 'blue',
                side: 'any',
                targetMap: 'room2',
                spawnX: 339,
                spawnY: 153,
                spawnDir: 2,
            },
            {
                portalColor: 'yellow',
                side: 'any',
                targetMap: 'room3',
                spawnX: 328,
                spawnY: 1069,
                spawnDir: 1,
            },
        ],
    },
    room1: {
        mapSrc: 'assets/map/room1.jpg',
        maskSrc: 'assets/map/room1_marked.png',
        portals: [
            {
                portalColor: 'red',
                side: 'any',
                targetMap: 'castle',
                spawnX: 468,
                spawnY: 164,
                spawnDir: 0,
            },
        ],
        events: [{ at: [124, 108], lines: ['(조사 테스트: 나무)'] }],
    },
    room2: {
        mapSrc: 'assets/map/room2.jpg',
        maskSrc: 'assets/map/room2_marked.png',
        portals: [
            {
                portalColor: 'blue',
                side: 'any',
                targetMap: 'castle',
                spawnX: 168,
                spawnY: 164,
                spawnDir: 0,
            },
        ],
        events: [{ at: [112, 200], lines: ['(조사 테스트: 우물)'] }],
    },
    room3: {
        // 예시: 수정을 조사하면 회색 맵이 컬러 맵으로 바뀜
        mapSrc: () => (flags.room3Color ? 'assets/map/room3_color.jpg' : 'assets/map/room3.jpg'),
        maskSrc: 'assets/map/room3_marked.png',
        portals: [
            {
                portalColor: 'yellow',
                side: 'any',
                targetMap: 'castle',
                spawnX: 316,
                spawnY: 68,
                spawnDir: 0,
            },
        ],
        events: [
            {
                at: [344, 684],
                lines: () =>
                    flags.room3Color
                        ? ['(수정이 따뜻하게 빛나고 있다.)']
                        : ['(빛을 잃은 수정이 있다.)', '(손을 대 보았다...)'],
                onEnd: () => {
                    if (flags.room3Color) return;
                    flags.room3Color = true;
                    refreshMap(); // 페이드와 함께 맵 그림 교체
                },
            },
        ],
    },
};

// 함수로 적었든 문자열로 적었든 현재 경로를 꺼내줌
function resolveSrc(src) {
    return typeof src === 'function' ? src() : src;
}

// =====================================================
// 현재 활성화된 맵 관리
// =====================================================
let currentMapKey = 'village';
let currentMapImg = null;
let currentMaskImg = null;

const maskCanvas = document.createElement('canvas');
const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
let maskData = null; // 마스크 픽셀 전체를 미리 읽어둔 배열 [r,g,b,a, r,g,b,a, ...]
let maskReady = false;

// 초록 영역(조사 오브젝트) 정보
let objectLabels = null; // 픽셀마다 몇 번 오브젝트인지 (-1 = 오브젝트 아님)
let mapObjects = []; // [{ bbox, at, event }]

// 화면 전환 페이드 효과 상태
let fadeAlpha = 0;
let isTransitioning = false;
let waitExitPortal = false; // 스폰 직후 출구에서 한 번 벗어날 때까지 포탈 재발동 방지

// =====================================================
// 플레이어(모나) & 팔로워(모노) 상태
// =====================================================
// x, y는 캐릭터가 서 있는 32x32 칸의 왼쪽 위 좌표
const player = {
    x: 0,
    y: 0,
    speed: 1.5,
    direction: 0, // 0: 앞, 1: 뒤, 2: 좌, 3: 우
    moving: false,
    animTick: 0,
    drawHeight: null, // null = 원본 크기 (가장 선명)
    sheet: { ...WALK_SHEET },
};

const follower = {
    active: true, // false로 하면 따라다니지 않음
    x: 0,
    y: 0,
    direction: 0,
    moving: false,
    animTick: 0,
    drawHeight: null,
    followDistance: 22, // 모나와의 간격 (발자국 개수)
    sheet: { ...WALK_SHEET },
};

let playerHistory = [];

function resetFollowerPosition() {
    const gap = follower.followDistance * player.speed; // 모나와의 간격(픽셀)

    // 모나가 바라보는 방향의 반대쪽(뒤쪽) 오프셋 계산
    let offsetX = 0;
    let offsetY = 0;
    if (player.direction === 0) offsetY = -gap;
    else if (player.direction === 1) offsetY = gap;
    else if (player.direction === 2) offsetX = gap;
    else if (player.direction === 3) offsetX = -gap;

    // 후보 위치 (1순위: 정반대 뒤쪽, 2~3순위: 옆, 마지막: 모나 위치)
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
    follower.moving = false;
    follower.animTick = 0;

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

// =====================================================
// 마스크 색상 판독
// =====================================================
function classifyColor(r, g, b) {
    if (b > 170 && g > 150 && b - r > 50) return 'cyan'; // 하늘색 포탈
    if (b > 140 && g < 110 && r < 80) return 'blue'; // 파란 문 (room2)
    if (r > 180 && g > 180 && b < 100) return 'yellow'; // 노란 문 (room3)
    if (r > 130 && g < 65 && b < 65) return 'red'; // 빨간 문 (room1)
    if (g > 150 && g - r > 60 && g - b > 60) return 'object'; // 초록 = 조사 오브젝트
    if (r > 160 && r - g > 20 && r - b > 20) return 'walk'; // 연분홍 길
    return 'wall';
}

function getPixelType(px, py) {
    // 마스크가 없거나 읽기 실패하면 "못 감"으로 처리 (안전한 쪽)
    if (!maskReady || !maskData) return 'wall';

    px = Math.floor(px);
    py = Math.floor(py);
    if (px < 0 || py < 0 || px >= maskCanvas.width || py >= maskCanvas.height) {
        return 'wall';
    }

    const i = (py * maskCanvas.width + px) * 4;
    return classifyColor(maskData[i], maskData[i + 1], maskData[i + 2]);
}

// =====================================================
// 초록 영역 찾기 (맵 불러올 때 한 번)
// =====================================================
// 서로 붙어 있는 초록 픽셀을 한 덩어리 = 오브젝트 1개로 묶고,
// events의 at 좌표가 들어 있는 덩어리와 연결해요.
function buildObjects(mapKey) {
    const w = maskCanvas.width;
    const h = maskCanvas.height;
    objectLabels = new Int16Array(w * h).fill(-1);
    mapObjects = [];
    if (!maskData) return;

    const isObject = (idx) =>
        classifyColor(maskData[idx * 4], maskData[idx * 4 + 1], maskData[idx * 4 + 2]) === 'object';

    for (let start = 0; start < w * h; start++) {
        if (objectLabels[start] !== -1 || !isObject(start)) continue;

        const id = mapObjects.length;
        let minX = w,
            minY = h,
            maxX = 0,
            maxY = 0;
        const stack = [start];
        objectLabels[start] = id;

        while (stack.length) {
            const idx = stack.pop();
            const x = idx % w;
            const y = (idx - x) / w;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;

            const neighbors = [];
            if (x > 0) neighbors.push(idx - 1);
            if (x < w - 1) neighbors.push(idx + 1);
            if (y > 0) neighbors.push(idx - w);
            if (y < h - 1) neighbors.push(idx + w);
            for (const n of neighbors) {
                if (objectLabels[n] === -1 && isObject(n)) {
                    objectLabels[n] = id;
                    stack.push(n);
                }
            }
        }

        // 디버그 표시용 at 좌표: 영역 가운데 (가운데가 초록이 아니면 시작 픽셀)
        let cx = Math.floor((minX + maxX) / 2);
        let cy = Math.floor((minY + maxY) / 2);
        if (objectLabels[cy * w + cx] !== id) {
            cx = start % w;
            cy = Math.floor(start / w);
        }

        mapObjects.push({
            bbox: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
            at: [cx, cy],
            event: null,
        });
    }

    // events의 at 좌표로 오브젝트와 연결
    for (const ev of MAPS[mapKey].events || []) {
        const [ax, ay] = ev.at;
        const id = ax >= 0 && ay >= 0 && ax < w && ay < h ? objectLabels[ay * w + ax] : -1;
        if (id === -1) {
            console.warn(
                `[이벤트 위치 오류] ${mapKey}의 at: [${ax}, ${ay}]는 초록 영역이 아니에요.`
            );
            continue;
        }
        mapObjects[id].event = ev;
    }
}

function getObjectAt(px, py) {
    if (!objectLabels) return null;
    px = Math.floor(px);
    py = Math.floor(py);
    if (px < 0 || py < 0 || px >= maskCanvas.width || py >= maskCanvas.height) return null;
    const id = objectLabels[py * maskCanvas.width + px];
    return id === -1 ? null : mapObjects[id];
}

// =====================================================
// 맵 불러오기
// =====================================================
// spawn: { spawnX, spawnY } / { spawnTileX, spawnTileY } / { spawnXRatio, spawnYRatio } + spawnDir
function applySpawn(spawn, mapImg) {
    if (!spawn) return;

    if (spawn.spawnX !== undefined && spawn.spawnY !== undefined) {
        player.x = spawn.spawnX;
        player.y = spawn.spawnY;
    } else if (spawn.spawnTileX !== undefined && spawn.spawnTileY !== undefined) {
        player.x = spawn.spawnTileX * TILE_SIZE;
        player.y = spawn.spawnTileY * TILE_SIZE;
    } else if (spawn.spawnXRatio !== undefined && spawn.spawnYRatio !== undefined) {
        player.x = Math.floor(mapImg.naturalWidth * spawn.spawnXRatio);
        player.y = Math.floor(mapImg.naturalHeight * spawn.spawnYRatio);
    }

    if (spawn.spawnDir !== undefined) player.direction = spawn.spawnDir;
}

function loadMap(mapKey, spawn, onComplete) {
    const mapData = MAPS[mapKey];
    if (!mapData) {
        console.error('[맵 없음] MAPS에 이 이름이 없어요:', mapKey);
        return;
    }

    currentMapKey = mapKey;
    maskReady = false;

    let loadedMap = null;
    let loadedMask = null;

    function finishLoading() {
        if (!loadedMap || !loadedMask) return;

        currentMapImg = loadedMap;
        currentMaskImg = loadedMask;

        // 마스크를 숨은 캔버스에 그린 뒤, 픽셀 전체를 한 번에 읽어둠
        maskCanvas.width = loadedMask.naturalWidth;
        maskCanvas.height = loadedMask.naturalHeight;
        maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
        maskCtx.drawImage(loadedMask, 0, 0);

        try {
            maskData = maskCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height).data;
        } catch (err) {
            maskData = null;
            console.error(
                '[마스크 읽기 실패] HTML 파일을 더블클릭해서 열면 이렇게 돼요. ' +
                    'VS Code의 Live Server 같은 로컬 서버로 실행하세요.',
                err
            );
        }

        if (
            loadedMap.naturalWidth !== loadedMask.naturalWidth ||
            loadedMap.naturalHeight !== loadedMask.naturalHeight
        ) {
            console.warn('[크기 불일치] 맵과 마스크 이미지 크기가 달라요:', mapKey);
        }

        buildObjects(mapKey);

        // spawn이 없으면 (맵 그림만 새로 바꿀 때) 플레이어 위치 유지
        if (spawn) {
            applySpawn(spawn, loadedMap);
            player.moving = false;
            player.animTick = 0;
        }

        maskReady = true;
        if (spawn) {
            waitExitPortal = true; // 스폰 직후 출구에서 벗어날 때까지 포탈 잠금
            resetFollowerPosition();
        }
        if (onComplete) onComplete();
    }

    getImage(resolveSrc(mapData.mapSrc), (img) => {
        loadedMap = img;
        finishLoading();
    });

    getImage(resolveSrc(mapData.maskSrc), (img) => {
        loadedMask = img;
        finishLoading();
    });
}

// =====================================================
// 페이드 연출
// =====================================================
// 화면을 어둡게 → middle(done) 실행 → done()이 불리면 다시 밝게
function runFade(middle) {
    if (isTransitioning) return;
    isTransitioning = true;

    const fadeOut = setInterval(() => {
        fadeAlpha += 0.06;
        if (fadeAlpha < 1) return;

        fadeAlpha = 1;
        clearInterval(fadeOut);

        middle(() => {
            setTimeout(() => {
                const fadeIn = setInterval(() => {
                    fadeAlpha -= 0.06;
                    if (fadeAlpha > 0) return;

                    fadeAlpha = 0;
                    clearInterval(fadeIn);
                    isTransitioning = false;
                }, 25);
            }, 350);
        });
    }, 25);
}

function triggerMapTransition(portal) {
    runFade((done) => loadMap(portal.targetMap, portal, done));
}

// 플래그가 바뀐 뒤 현재 맵 그림을 다시 불러옴 (플레이어 위치는 그대로)
function refreshMap() {
    runFade((done) => loadMap(currentMapKey, null, done));
}

// 첫 시작 맵(마을 아래쪽 광장) 로드
loadMap('village', { spawnX: 320, spawnY: 576, spawnDir: 0 });

// =====================================================
// 키보드 입력 처리
// =====================================================
// e.code는 "키보드의 물리적 위치"라서 한글 입력 상태에서도 동작해요.
const keys = {}; // 누르고 있는 키
const pressed = new Set(); // 이번 틱에 "막 누른" 키 (꾹 누르고 있어도 한 번만)

const DIR_KEYS = {
    ArrowDown: 0,
    KeyS: 0,
    ArrowUp: 1,
    KeyW: 1,
    ArrowLeft: 2,
    KeyA: 2,
    ArrowRight: 3,
    KeyD: 3,
};
const DIR_VECTORS = [
    { x: 0, y: 1 }, // 0: 앞(아래)
    { x: 0, y: -1 }, // 1: 뒤(위)
    { x: -1, y: 0 }, // 2: 좌
    { x: 1, y: 0 }, // 3: 우
];
const CONFIRM_KEYS = ['KeyZ', 'Space', 'Enter'];

// 누르고 있는 방향키를 "누른 순서대로" 저장 → 마지막에 누른 키가 우선
const heldDirKeys = [];

window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (!e.repeat) pressed.add(e.code);

    if (e.code in DIR_KEYS) {
        e.preventDefault(); // 방향키로 페이지가 스크롤되는 것 방지
        if (!heldDirKeys.includes(e.code)) heldDirKeys.push(e.code);
    }
    if (e.code === 'Space') e.preventDefault();

    if (e.code === 'KeyG' && !e.repeat) {
        debugMask = !debugMask;
    }
});

window.addEventListener('keyup', (e) => {
    keys[e.code] = false;

    const idx = heldDirKeys.indexOf(e.code);
    if (idx !== -1) heldDirKeys.splice(idx, 1);
});

// 창 밖을 클릭하는 등 포커스를 잃으면 키를 전부 뗀 것으로 처리
window.addEventListener('blur', () => {
    for (const key in keys) keys[key] = false;
    heldDirKeys.length = 0;
    pressed.clear();
});

function getInputDirection() {
    if (heldDirKeys.length === 0) return -1;
    return DIR_KEYS[heldDirKeys[heldDirKeys.length - 1]];
}

function confirmPressed() {
    return CONFIRM_KEYS.some((k) => pressed.has(k));
}

// =====================================================
// 캐릭터 발밑 판정
// =====================================================
// 캐릭터 칸(32x32)의 아래쪽 발 부분만 사각형으로 검사
function getFootPoints(x, y) {
    const footLeft = x + 8;
    const footRight = x + TILE_SIZE - 8;
    const footTop = y + TILE_SIZE - 8;
    const footBottom = y + TILE_SIZE - 2;

    return [
        { x: footLeft, y: footTop },
        { x: footRight, y: footTop },
        { x: footLeft, y: footBottom },
        { x: footRight, y: footBottom },
    ];
}

function canMoveTo(nextX, nextY) {
    for (const pt of getFootPoints(nextX, nextY)) {
        const type = getPixelType(pt.x, pt.y);
        if (type === 'wall' || type === 'object') return false;
    }
    return true;
}

// =====================================================
// 포탈 접촉 체크
// =====================================================
const PORTAL_COLORS = ['cyan', 'blue', 'red', 'yellow'];

function checkPortals() {
    if (isTransitioning || !maskReady) return;

    let detectedType = null;
    let hitPoint = null;

    for (const pt of getFootPoints(player.x, player.y)) {
        const type = getPixelType(pt.x, pt.y);
        if (PORTAL_COLORS.includes(type)) {
            detectedType = type;
            hitPoint = pt;
            break;
        }
    }

    // 스폰 직후 포탈 위에 서 있다면, 완전히 포탈을 벗어날 때까지 대기
    if (waitExitPortal) {
        if (!detectedType) waitExitPortal = false;
        return;
    }

    if (!detectedType) return;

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

// =====================================================
// 조사 (Z / Space / Enter)
// =====================================================
// 발 판정 사각형 바로 앞쪽 3군데를 찔러보고, 초록 영역이 있으면 그 이벤트 실행
const PROBE_DISTANCE = 6;

function getProbePoints() {
    const left = player.x + 8;
    const right = player.x + TILE_SIZE - 8;
    const top = player.y + TILE_SIZE - 8;
    const bottom = player.y + TILE_SIZE - 2;
    const midX = (left + right) / 2;
    const midY = (top + bottom) / 2;

    switch (player.direction) {
        case 0: // 아래
            return [left + 2, midX, right - 2].map((x) => ({ x, y: bottom + PROBE_DISTANCE }));
        case 1: // 위
            return [left + 2, midX, right - 2].map((x) => ({ x, y: top - PROBE_DISTANCE }));
        case 2: // 왼쪽
            return [top, midY, bottom].map((y) => ({ x: left - PROBE_DISTANCE, y }));
        default: // 오른쪽
            return [top, midY, bottom].map((y) => ({ x: right + PROBE_DISTANCE, y }));
    }
}

function tryInteract() {
    for (const pt of getProbePoints()) {
        const obj = getObjectAt(pt.x, pt.y);
        if (!obj) continue;

        if (!obj.event) {
            console.log(
                `[이벤트 없음] ${currentMapKey}의 초록 영역 at: [${obj.at[0]}, ${obj.at[1]}]`
            );
            return;
        }

        const ev = obj.event;
        const lines = typeof ev.lines === 'function' ? ev.lines() : ev.lines;
        showMessage(lines || [], ev.onEnd);
        return;
    }
}

// =====================================================
// 메시지 창 (임시 버전 — 다음 단계에서 이름/표정/선택지를 붙일 예정)
// =====================================================
const message = {
    active: false,
    lines: [],
    index: 0,
    shownChars: 0, // 지금까지 보여준 글자 수 (한 글자씩 나오는 효과)
    onEnd: null,
};
const TEXT_SPEED = 0.5; // 틱마다 늘어나는 글자 수 (1이면 1초에 60자)

function showMessage(lines, onEnd) {
    if (lines.length === 0) {
        if (onEnd) onEnd();
        return;
    }
    message.active = true;
    message.lines = lines;
    message.index = 0;
    message.shownChars = 0;
    message.onEnd = onEnd || null;
}

function updateMessage() {
    const line = message.lines[message.index];
    if (message.shownChars < line.length) {
        message.shownChars = Math.min(line.length, message.shownChars + TEXT_SPEED);
    }

    if (!confirmPressed()) return;

    // 아직 글자가 나오는 중이면 → 한 번에 전부 보여주기
    if (message.shownChars < line.length) {
        message.shownChars = line.length;
        return;
    }

    // 다음 줄로, 마지막 줄이면 닫기
    message.index++;
    message.shownChars = 0;
    if (message.index >= message.lines.length) {
        message.active = false;
        const onEnd = message.onEnd;
        message.onEnd = null;
        if (onEnd) onEnd();
    }
}

// 한국어도 자연스럽게 줄바꿈되도록 글자 단위로 자름
function wrapText(text, maxWidth) {
    const result = [];
    for (const paragraph of text.split('\n')) {
        let current = '';
        for (const ch of paragraph) {
            if (ctx.measureText(current + ch).width > maxWidth && current) {
                result.push(current);
                current = ch;
            } else {
                current += ch;
            }
        }
        result.push(current);
    }
    return result;
}

function drawMessage() {
    if (!message.active) return;

    const margin = 16;
    const boxHeight = 140;
    const x = margin;
    const y = canvas.height - boxHeight - margin;
    const w = canvas.width - margin * 2;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(x, y, w, boxHeight);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, boxHeight - 2);

    const line = message.lines[message.index];
    const visible = line.slice(0, Math.floor(message.shownChars));

    ctx.font = '22px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'top';
    wrapText(visible, w - 48).forEach((row, i) => {
        ctx.fillText(row, x + 24, y + 22 + i * 32);
    });

    // 글자가 다 나오면 오른쪽 아래에 ▼ 깜빡임
    if (message.shownChars >= line.length && Math.floor(performance.now() / 400) % 2 === 0) {
        ctx.fillText('▼', x + w - 40, y + boxHeight - 36);
    }
    ctx.textBaseline = 'alphabetic';
}

// =====================================================
// 걷기 애니메이션
// =====================================================
function updateAnimation(entity) {
    if (entity.moving) {
        entity.animTick++;
    } else {
        entity.animTick = 0;
    }
}

// 지금 그려야 할 시트 영역 계산
function getFrameRect(img, entity) {
    const s = entity.sheet;
    const sheetIndex = s.dirIndex[entity.direction];

    // 방향당 1장짜리 시트: 가로 4칸 1줄
    if (s.framesPerDir === 1) {
        const fw = img.naturalWidth / 4;
        const fh = img.naturalHeight;
        return { sx: sheetIndex * fw, sy: 0, fw, fh };
    }

    // 걷기 시트: 세로 4줄(방향) × 가로 framesPerDir칸
    const fw = img.naturalWidth / s.framesPerDir;
    const fh = img.naturalHeight / 4;
    let frame = s.idleFrame;
    if (entity.moving) {
        const step = Math.floor(entity.animTick / s.ticksPerFrame);
        frame = s.walkCycle[step % s.walkCycle.length];
    }
    return { sx: frame * fw, sy: sheetIndex * fh, fw, fh };
}

// =====================================================
// 업데이트 (항상 1초에 60번 실행됨)
// =====================================================
function update() {
    if (isTransitioning || !maskReady) {
        player.moving = false;
        follower.moving = false;
        return;
    }

    // 메시지 창이 열려 있으면 이동 대신 대사 넘기기만
    if (message.active) {
        player.moving = false;
        follower.moving = false;
        updateMessage();
        return;
    }

    // 조사키
    if (confirmPressed()) {
        tryInteract();
        if (message.active) return;
    }

    let dx = 0;
    let dy = 0;

    const dir = getInputDirection();
    if (dir !== -1) {
        player.direction = dir;
        dx = DIR_VECTORS[dir].x * player.speed;
        dy = DIR_VECTORS[dir].y * player.speed;
    }

    const prevX = player.x;
    const prevY = player.y;

    if (dx !== 0 && canMoveTo(player.x + dx, player.y)) player.x += dx;
    if (dy !== 0 && canMoveTo(player.x, player.y + dy)) player.y += dy;

    const moved = player.x !== prevX || player.y !== prevY;
    player.moving = moved;
    follower.moving = false;

    // 실제로 좌표가 이동했을 때만 발자국 기록
    if (moved) {
        playerHistory.push({
            x: player.x,
            y: player.y,
            direction: player.direction,
        });

        if (playerHistory.length > follower.followDistance + 1) {
            const target = playerHistory.shift();
            follower.moving = follower.x !== target.x || follower.y !== target.y;
            follower.x = target.x;
            follower.y = target.y;
            follower.direction = target.direction;
        }
    } else {
        // 제자리에서 방향만 바꿨을 때도 모노가 방향을 맞춰 바라보게 함
        follower.direction = player.direction;
    }

    updateAnimation(player);
    updateAnimation(follower);

    checkPortals();
}

// =====================================================
// 캐릭터 그리기
// =====================================================
function drawCharacter(img, entity) {
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const { sx, sy, fw, fh } = getFrameRect(img, entity);

    // drawHeight가 있으면 그 높이로 맞추고 가로는 비율대로, 없으면 원본 크기
    let finalWidth = fw;
    let finalHeight = fh;
    if (entity.drawHeight) {
        finalHeight = entity.drawHeight;
        finalWidth = Math.round(finalHeight * (fw / fh));
    }

    // 칸의 가로 가운데, 발이 칸 바닥에 오도록 배치
    const drawX = entity.x + (TILE_SIZE - finalWidth) / 2;
    const drawY = entity.y + TILE_SIZE - finalHeight;

    ctx.drawImage(
        img,
        sx,
        sy,
        fw,
        fh,
        Math.floor(drawX),
        Math.floor(drawY),
        finalWidth,
        finalHeight
    );
}

// =====================================================
// 디버그 표시 (G키)
// =====================================================
function drawDebugWorld() {
    const w = currentMapImg.naturalWidth;
    const h = currentMapImg.naturalHeight;

    // 32px 격자
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= w; x += TILE_SIZE) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, h);
    }
    for (let y = 0; y <= h; y += TILE_SIZE) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();

    // 초록 오브젝트: 테두리 + at 좌표 (이벤트가 연결 안 된 건 빨간색)
    ctx.font = '8px monospace';
    for (const obj of mapObjects) {
        const { x, y, w: bw, h: bh } = obj.bbox;
        ctx.strokeStyle = obj.event ? '#00ff00' : '#ff3333';
        ctx.strokeRect(x + 0.5, y + 0.5, bw - 1, bh - 1);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(x, y - 10, 70, 10);
        ctx.fillStyle = obj.event ? '#00ff00' : '#ff3333';
        ctx.fillText(`at: [${obj.at[0]}, ${obj.at[1]}]`, x + 2, y - 2);
    }

    // 발 판정 사각형(노랑) + 조사 지점(하늘색)
    const pts = getFootPoints(player.x, player.y);
    ctx.strokeStyle = 'yellow';
    ctx.strokeRect(pts[0].x, pts[0].y, pts[1].x - pts[0].x, pts[2].y - pts[0].y);
    ctx.fillStyle = 'cyan';
    for (const p of getProbePoints()) ctx.fillRect(Math.floor(p.x), Math.floor(p.y), 1, 1);
}

function drawDebugInfo() {
    const lines = [
        `map: ${currentMapKey}`,
        `spawnX: ${Math.floor(player.x)}, spawnY: ${Math.floor(player.y)}`,
        `tile: ${Math.floor((player.x + TILE_SIZE / 2) / TILE_SIZE)}, ${Math.floor((player.y + TILE_SIZE / 2) / TILE_SIZE)}`,
        `flags: ${JSON.stringify(flags)}`,
    ];

    ctx.font = '16px monospace';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(8, 8, 420, lines.length * 20 + 10);
    ctx.fillStyle = '#ffffff';
    lines.forEach((text, i) => ctx.fillText(text, 16, 28 + i * 20));
}

// =====================================================
// 화면 그리기
// =====================================================
function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (maskReady && currentMapImg) {
        ctx.save();
        ctx.scale(ZOOM, ZOOM);

        // 카메라: 플레이어를 화면 가운데에 두되, 맵 밖은 안 보이게 고정
        let camX = player.x + TILE_SIZE / 2 - VIEW_WIDTH / 2;
        let camY = player.y + TILE_SIZE / 2 - VIEW_HEIGHT / 2;

        if (currentMapImg.naturalWidth <= VIEW_WIDTH) {
            camX = (currentMapImg.naturalWidth - VIEW_WIDTH) / 2;
        } else {
            camX = Math.max(0, Math.min(camX, currentMapImg.naturalWidth - VIEW_WIDTH));
        }

        if (currentMapImg.naturalHeight <= VIEW_HEIGHT) {
            camY = (currentMapImg.naturalHeight - VIEW_HEIGHT) / 2;
        } else {
            camY = Math.max(0, Math.min(camY, currentMapImg.naturalHeight - VIEW_HEIGHT));
        }

        ctx.translate(-Math.floor(camX), -Math.floor(camY));

        // 1. 맵
        ctx.drawImage(currentMapImg, 0, 0);

        // 2. 디버그: 마스크 + 격자 + 오브젝트
        if (debugMask && currentMaskImg) {
            ctx.globalAlpha = 0.45;
            ctx.drawImage(currentMaskImg, 0, 0);
            ctx.globalAlpha = 1.0;
            drawDebugWorld();
        }

        // 3. 캐릭터 (Y좌표가 작은 쪽부터 그려서 앞뒤 겹침 처리)
        const renderList = [{ img: playerImg, entity: player }];
        if (follower.active) {
            renderList.push({ img: followerImg, entity: follower });
        }
        renderList.sort((a, b) => a.entity.y - b.entity.y);

        for (const item of renderList) {
            drawCharacter(item.img, item.entity);
        }

        ctx.restore();

        // 4. 디버그 정보 (화면 고정 위치)
        if (debugMask) drawDebugInfo();
    }

    // 5. 메시지 창
    drawMessage();

    // 6. 암전(페이드)
    if (fadeAlpha > 0) {
        ctx.fillStyle = `rgba(0, 0, 0, ${fadeAlpha})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
}

// =====================================================
// 게임 루프
// =====================================================
// 화면은 모니터 주사율대로 그리되, update()는 항상 1초에 60번만 실행
const STEP = 1000 / 60;
let lastTime = performance.now();
let accumulator = 0;

function gameLoop(now) {
    accumulator += Math.min(now - lastTime, 250); // 탭 전환 후 돌아왔을 때 폭주 방지
    lastTime = now;

    while (accumulator >= STEP) {
        update();
        pressed.clear(); // "막 누른 키"는 한 틱에서만 유효
        accumulator -= STEP;
    }

    draw();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
