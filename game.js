const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// =====================================================
// 게임 기본 설정
// =====================================================
const TILE_SIZE = 32;

// 화면 배율은 정수(1, 2, 3...)로 써야 도트가 고르게 보여요.
// VIEW는 "게임 세계에서 한 화면에 보이는 크기(px)"예요.
// 384 x 384 = 정사각형 (가로세로 12칸, room1/room2가 화면에 딱 맞는 크기)
// 4:3으로 바꾸고 싶으면 416 x 312 처럼 숫자만 바꾸면 돼요.
const ZOOM = 2;
const VIEW_WIDTH = 384;
const VIEW_HEIGHT = 384;

// 캔버스 실제 크기를 VIEW × ZOOM으로 맞춤 (= 768 x 768, HTML의 width/height는 무시됨)
canvas.width = VIEW_WIDTH * ZOOM;
canvas.height = VIEW_HEIGHT * ZOOM;
// 캔버스 크기를 바꾸면 설정이 초기화되므로 크기 지정 "다음에" 꺼줘야 함
ctx.imageSmoothingEnabled = false;

// 브라우저 창 크기가 바뀌어도 게임 비율은 그대로, 남는 곳은 검은색
function fitCanvas() {
    const scale = Math.min(window.innerWidth / canvas.width, window.innerHeight / canvas.height);
    canvas.style.width = `${Math.floor(canvas.width * scale)}px`;
    canvas.style.height = `${Math.floor(canvas.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

let debugMask = false; // G키: 마스크 + 격자 + 좌표 표시

// 대화창 글꼴 (만들어 둔 폰트를 넣으면 여기만 바꾸면 돼요)
const FONT_NAME = 'bold 30px sans-serif';
const FONT_TEXT = '24px sans-serif';
const FONT_UI = '22px sans-serif';

// =====================================================
// 스토리 진행 플래그
// =====================================================
// 이벤트에서 flags.이름 = 값 으로 기록하고, 맵/대사에서 꺼내 씀
//   flags.paint : 현재 물감 단계 ('bw' → 'red' → 'blue' → 'color'), 대화창 일러스트가 이걸 따라감
// 논세이브라서 새로고침하거나 타이틀로 돌아가면 전부 초기화돼요.
const flags = {};

function resetFlags() {
    for (const key in flags) delete flags[key];
    flags.paint = 'bw'; // 맵·일러스트 색 단계
    flags.palette = 'bw'; // 오른쪽 위 팔레트 그림 단계
}
resetFlags();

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
const WALK_SHEET = {
    framesPerDir: 4,
    dirIndex: [0, 1, 2, 3], // 게임 방향(0:앞 1:뒤 2:좌 3:우)이 시트의 몇 번째 줄인지
    walkCycle: [0, 1, 2, 3], // 걸을 때 재생할 칸 순서 (0부터 셈)
    idleFrame: 0, // 멈춰 있을 때 칸
    ticksPerFrame: 8, // 몇 틱(1/60초)마다 다음 칸으로 넘길지 (작을수록 빠름)
};

// =====================================================
// 이미지 미리 불러오기
// =====================================================
const playerImg = getImage('assets/character/mona_sheet_.png', (img) => measureFeet(img));
const followerImg = getImage('assets/character/mono_sheet_.png', (img) => measureFeet(img));

// 시트마다 "발바닥이 칸 위에서 몇 px 아래에 있는지" 자동으로 재둠
// → 모나와 모노처럼 칸 크기·여백이 달라도 발바닥 높이를 똑같이 맞춰서 그릴 수 있음
const sheetFeet = new Map(); // img → 발바닥 위치 (한 칸 안에서, 원본 px)

function measureFeet(img) {
    const rows = 4; // 방향 4줄
    const frameH = img.naturalHeight / rows;
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const cctx = c.getContext('2d');
    cctx.drawImage(img, 0, 0);

    let feet = 0;
    try {
        const data = cctx.getImageData(0, 0, c.width, c.height).data;
        // 모든 줄·모든 칸에서 가장 아래쪽에 있는 불투명 픽셀 = 발바닥
        for (let row = 0; row < rows; row++) {
            for (let y = Math.floor(frameH) - 1; y >= 0; y--) {
                const py = Math.floor(row * frameH) + y;
                let found = false;
                for (let x = 0; x < c.width; x++) {
                    if (data[(py * c.width + x) * 4 + 3] > 128) {
                        found = true;
                        break;
                    }
                }
                if (found) {
                    feet = Math.max(feet, y + 1);
                    break;
                }
            }
        }
    } catch (err) {
        feet = frameH; // 읽기 실패 시 칸 바닥을 발바닥으로
    }
    sheetFeet.set(img, feet);
}
const textboxImg = getImage('assets/textbox/textbox.png');

function preloadPortraits() {
    for (const name in SPEAKERS) getImage(SPEAKERS[name].portrait(flags.paint));
}
preloadPortraits();

// =====================================================
// 물감 단계
// =====================================================
// 게임이 진행될수록 flags.paint가 이 순서대로 바뀜
//   → 맵(byPaint), 대화창 일러스트(mona_red.png 등)가 같이 바뀜
const PAINT_ORDER = ['bw', 'red', 'blue', 'color'];

// 물감 단계별 그림 경로 중 "지금 단계" 것을 골라주는 함수를 만듦
// 지금 단계 그림이 없으면 가장 가까운 이전 단계 그림을 씀
function byPaint(srcByStage) {
    return () => {
        const idx = PAINT_ORDER.indexOf(flags.paint);
        for (let i = idx; i >= 0; i--) {
            const src = srcByStage[PAINT_ORDER[i]];
            if (src) return src;
        }
        return srcByStage.bw;
    };
}

// =====================================================
// 팔레트 (화면 오른쪽 위)
// =====================================================
// flags.palette 값에 맞는 그림을 띄움. 물감을 얻을 때마다 getPaint()로 바뀜
const PALETTE_IMAGES = {
    bw: 'assets/palette/palette.png',
    red: 'assets/palette/palette_red.png',
    blue: 'assets/palette/palette_blue.png',
    color: 'assets/palette/palette_color.png', // 노랑까지 얻으면 전부 컬러
};
const PALETTE_UI = {
    // palette.png(128x128) 안에서 실제 그림이 있는 부분만 잘라서 1.7배로 그림
    crop: { x: 36, y: 35, w: 61, h: 53 },
    scale: 1.7,
    right: 14, // 화면 오른쪽 끝에서 띄울 거리
    top: 14, // 화면 위쪽 끝에서 띄울 거리
};
let paletteBounceStart = -Infinity; // 새 물감을 얻었을 때 통통 튀는 효과 시작 시각

for (const key in PALETTE_IMAGES) getImage(PALETTE_IMAGES[key]);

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
// [조사 이벤트] events: [{ at: [x, y], script: 'npc1' }]
//   at     = 초록 영역 안의 아무 픽셀 좌표 (G키를 누르면 초록 영역마다 at 값이 표시돼요)
//   script = story.js의 SCRIPTS 이름
//   lines  = script 대신 대사를 바로 적어도 됨 (배열, 또는 상황별로 다른 배열을 돌려주는 함수)
//   onEnd  = 대사가 끝난 뒤 실행할 일 (선택)
//
// [자동 대사] firstEnter: 'scriptName' (처음 한 번) / onEnter: 'scriptName' (매번)
//
// [잠긴 문] 포탈에 requires: () => 조건, lockedScript: 'scriptName'
//   조건이 false면 들어가지 않고 lockedScript 대사가 나옴
// [닫힌 문] 포탈에 closedWhen: () => 조건, closedScript: 'scriptName'
//   조건이 true면 들어가지 않고 closedScript 대사가 나옴 (이미 깬 방 등)
//
// [물감 단계별 맵] mapSrc: byPaint({ bw: '흑백.jpg', red: '빨강.jpg', ... })
//   flags.paint 단계에 맞는 그림을 보여줌. 그 단계 그림이 없으면 바로 전 단계 그림을 씀
//
// [맵 변화] mapSrc / maskSrc 자리에 함수를 쓰면 플래그에 따라 다른 그림을 보여줌
const MAPS = {
    village: {
        mapSrc: 'assets/map/village/village.jpg',
        maskSrc: 'assets/map/village/village_marked.png',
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
            { at: [292, 216], script: 'npc1' }, // 위쪽 주민
            { at: [168, 380], script: 'npc2' }, // 왼쪽 주민
            { at: [456, 492], script: 'npc3' }, // 오른쪽 주민
        ],
    },
    path1: {
        mapSrc: 'assets/map/paths/path1.jpg',
        maskSrc: 'assets/map/paths/path1_marked.png',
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
        mapSrc: 'assets/map/paths/path2.jpg',
        maskSrc: 'assets/map/paths/path2_marked.png',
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
        mapSrc: 'assets/map/entrance/entrance1.jpg',
        maskSrc: 'assets/map/entrance/entrance1_marked.png',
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
        mapSrc: 'assets/map/entrance/entrance2.jpg',
        maskSrc: 'assets/map/entrance/entrance2_marked.png',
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
        events: [{ at: [208, 112], script: 'castleSign' }], // 성 앞 표지판
    },
    castle: {
        mapSrc: byPaint({
            bw: 'assets/map/castle/map_castle.jpg',
            red: 'assets/map/castle/castle_red.jpg',
            blue: 'assets/map/castle/castle_blue.jpg',
        }),
        maskSrc: 'assets/map/castle/map_castle_marked.png',
        firstEnter: 'castleArrive', // 처음 들어왔을 때 자동 대사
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
                closedWhen: () => flags.room1Cleared, // 깬 방은 다시 못 들어감
                closedScript: 'roomAlreadyDone',
                spawnX: 248,
                spawnY: 301,
                spawnDir: 1,
            },
            {
                portalColor: 'blue',
                side: 'any',
                targetMap: 'room2',
                requires: () => flags.room1Cleared, // room1을 깨야 들어갈 수 있음
                lockedScript: 'doorLocked', // 못 들어갈 때 나오는 대사
                closedWhen: () => flags.room2Cleared,
                closedScript: 'roomAlreadyDone',
                spawnX: 339,
                spawnY: 153,
                spawnDir: 2,
            },
            {
                portalColor: 'yellow',
                side: 'any',
                targetMap: 'room3',
                requires: () => flags.room1Cleared,
                lockedScript: 'doorLocked',
                spawnX: 328,
                spawnY: 1069,
                spawnDir: 1,
            },
        ],
    },
    room1: {
        mapSrc: byPaint({
            bw: 'assets/map/room1/room1.jpg',
            red: 'assets/map/room1/room1_red.jpg',
        }),
        maskSrc: 'assets/map/room1/room1_marked.png',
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
        events: [{ at: [124, 108], script: 'appleTree' }], // 사과나무
    },
    room2: {
        mapSrc: byPaint({
            bw: 'assets/map/room2/room2.jpg',
            blue: 'assets/map/room2/room2_blue.jpg',
        }),
        firstEnter: 'room2Arrive',
        maskSrc: 'assets/map/room2/room2_marked.png',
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
        events: [
            { at: [240, 112], script: 'bookshelf' }, // 책장
            { at: [112, 200], script: 'well' }, // 우물
        ],
    },
    room3: {
        // 예시: 수정을 조사하면 회색 맵이 컬러 맵으로 바뀜
        mapSrc: () =>
            flags.room3Color ? 'assets/map/room3/room3_color.jpg' : 'assets/map/room3/room3.jpg',
        maskSrc: 'assets/map/room3/room3_marked.png',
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
                        ? ['*(수정이 따뜻하게 빛나고 있다.)']
                        : ['*(빛을 잃은 수정이 있다.)', '*(손을 대 보았다...)'],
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
// 게임 상태
// =====================================================
let gameState = 'title'; // 'title' = 타이틀 화면, 'game' = 게임 중
let blackScreen = false; // true면 맵 대신 검은 화면 (오프닝 나레이션)

// =====================================================
// 현재 활성화된 맵 관리
// =====================================================
let currentMapKey = null;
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
    speed: 1.5, // 틱당 평균 이동 픽셀 (1초에 90px)
    moveRemainder: 0, // 정수 픽셀로 나누고 남은 소수점 이동량
    direction: 0, // 0: 앞, 1: 뒤, 2: 좌, 3: 우
    moving: false,
    animTick: 0,
    // 시트 한 칸(42x64)을 이 높이로 줄여서 그림 → 실제 보이는 키 약 35px
    // null로 바꾸면 원본 크기 (가장 선명)
    drawHeight: 43,
    sheet: { ...WALK_SHEET },
};

const follower = {
    active: true, // false로 하면 따라다니지 않음
    x: 0,
    y: 0,
    direction: 0,
    moving: false,
    animTick: 0,
    drawHeight: 47, // 시트 한 칸(42x56) → 실제 보이는 키 약 35px
    followGap: 26, // 모나와의 간격 (모나가 걸어온 길을 따라 잰 픽셀 수, 정수)
    sheet: { ...WALK_SHEET },
};

// 모나가 1px 움직일 때마다 위치를 한 칸씩 기록
// 모노는 항상 "정확히 followGap 픽셀 전" 위치에 서므로 간격이 절대 흔들리지 않음
let playerHistory = [];

function recordPlayerStep() {
    playerHistory.push({ x: player.x, y: player.y, direction: player.direction });
    if (playerHistory.length > follower.followGap + 1) playerHistory.shift();
}

function resetFollowerPosition() {
    const gap = follower.followGap;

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

    // 스폰 위치에서 모나 위치까지 1px 간격으로 발자국을 채워둠
    playerHistory = [];
    for (let i = 0; i <= gap; i++) {
        const t = i / gap;
        playerHistory.push({
            x: Math.round(spawnPos.x + (player.x - spawnPos.x) * t),
            y: Math.round(spawnPos.y + (player.y - spawnPos.y) * t),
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
            player.moveRemainder = 0;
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

function loadMapAsync(mapKey, spawn) {
    return new Promise((resolve) => loadMap(mapKey, spawn, resolve));
}

// =====================================================
// 페이드 연출
// =====================================================
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 화면 어둡기를 target(0 = 밝음, 1 = 완전 검정)까지 서서히 바꿈
function fadeTo(target, step = 0.06) {
    return new Promise((resolve) => {
        const timer = setInterval(() => {
            if (Math.abs(fadeAlpha - target) <= step) {
                fadeAlpha = target;
                clearInterval(timer);
                resolve();
                return;
            }
            fadeAlpha += fadeAlpha < target ? step : -step;
        }, 25);
    });
}

// 화면을 어둡게 → middle() 실행 → 다시 밝게
async function runFade(middle) {
    if (isTransitioning) return;
    isTransitioning = true;
    await fadeTo(1);
    await middle();
    await wait(350);
    await fadeTo(0);
    isTransitioning = false;
}

async function triggerMapTransition(portal) {
    await runFade(() => loadMapAsync(portal.targetMap, portal));
    await runMapEnterEvents(portal.targetMap);
}

// 맵에 들어온 직후 자동으로 실행되는 대사
//   firstEnter: 'scriptName' → 처음 들어왔을 때 한 번만
//   onEnter:    'scriptName' → 들어올 때마다
async function runMapEnterEvents(mapKey) {
    const map = MAPS[mapKey];
    const seenFlag = `entered_${mapKey}`;
    if (map.firstEnter && !flags[seenFlag]) {
        flags[seenFlag] = true;
        await runScript(SCRIPTS[map.firstEnter] || []);
    }
    flags[seenFlag] = true;
    if (map.onEnter) await runScript(SCRIPTS[map.onEnter] || []);
}

// 플래그가 바뀐 뒤 현재 맵 그림을 다시 불러옴 (플레이어 위치는 그대로)
function refreshMap() {
    return runFade(() => loadMapAsync(currentMapKey, null));
}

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
const CONFIRM_KEYS = ['KeyZ', 'Space', 'Enter', 'NumpadEnter'];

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

function upPressed() {
    return pressed.has('ArrowUp') || pressed.has('KeyW');
}

function downPressed() {
    return pressed.has('ArrowDown') || pressed.has('KeyS');
}

// =====================================================
// 캐릭터 발밑 판정
// =====================================================
// 캐릭터 칸(32x32)의 아래쪽 발 부분만 사각형으로 검사
function getFootBox(x, y) {
    return {
        left: x + 8,
        right: x + TILE_SIZE - 8,
        top: y + TILE_SIZE - 8,
        bottom: y + TILE_SIZE - 2,
    };
}

function getFootPoints(x, y) {
    const f = getFootBox(x, y);
    return [
        { x: f.left, y: f.top },
        { x: f.right, y: f.top },
        { x: f.left, y: f.bottom },
        { x: f.right, y: f.bottom },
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
            // 잠긴 문: 들어가지 않고 대사만 (문에서 한 번 벗어나야 다시 나옴)
            let blockScript = null;
            if (p.requires && !p.requires()) blockScript = p.lockedScript;
            else if (p.closedWhen && p.closedWhen()) blockScript = p.closedScript;
            if (blockScript) {
                waitExitPortal = true;
                stopWalking();
                runScript(SCRIPTS[blockScript] || []);
                break;
            }
            triggerMapTransition(p);
            break;
        }
    }
}

// =====================================================
// 조사 (Z / Space / Enter)
// =====================================================
// 바라보는 방향으로 발 앞쪽 "직사각형 범위"를 훑어서 가장 가까운 초록 영역을 찾음
// → 딱 붙어 서지 않아도, 살짝 옆으로 비껴 서 있어도 조사가 돼요.
const PROBE_DEPTH = 14; // 앞으로 몇 px까지 볼지
const PROBE_SIDE = 6; // 발 너비보다 양옆으로 몇 px 더 볼지

function findObjectInFront() {
    const f = getFootBox(player.x, player.y);
    const dir = player.direction;

    for (let d = 1; d <= PROBE_DEPTH; d++) {
        if (dir === 0 || dir === 1) {
            const y = dir === 0 ? f.bottom + d : f.top - d;
            for (let x = f.left - PROBE_SIDE; x <= f.right + PROBE_SIDE; x += 2) {
                const obj = getObjectAt(x, y);
                if (obj) return obj;
            }
        } else {
            const x = dir === 2 ? f.left - d : f.right + d;
            for (let y = f.top - PROBE_SIDE; y <= f.bottom + PROBE_SIDE; y += 2) {
                const obj = getObjectAt(x, y);
                if (obj) return obj;
            }
        }
    }
    return null;
}

async function tryInteract() {
    const obj = findObjectInFront();
    if (!obj) return;

    if (!obj.event) {
        console.log(`[이벤트 없음] ${currentMapKey}의 초록 영역 at: [${obj.at[0]}, ${obj.at[1]}]`);
        return;
    }

    const ev = obj.event;
    let steps = [];
    if (ev.script) {
        steps = SCRIPTS[ev.script];
        if (!steps) console.error('[대사 없음] SCRIPTS에 이 이름이 없어요:', ev.script);
    } else if (ev.lines) {
        steps = typeof ev.lines === 'function' ? ev.lines() : ev.lines;
    }

    await runScript(steps || []);
    if (ev.onEnd) await ev.onEnd();
}

// =====================================================
// 대화 시스템
// =====================================================
// 대사창 / 선택지 / 안내 패널은 전부 "Promise"로 동작해요.
// → await showLine(...) 하면 플레이어가 Z로 넘길 때까지 기다렸다가 다음으로 진행

const TEXT_SPEED = 0.6; // 틱마다 늘어나는 글자 수 (1이면 1초에 60자)

const dialog = {
    active: false, // Z 입력을 받는 중인지
    line: null, // 화면에 보이는 대사 { name, text, speaker }
    shown: 0, // 지금까지 보여준 글자 수
    resolve: null,
};

const choice = {
    active: false,
    options: [],
    index: 0,
    resolve: null,
};

const popup = {
    active: false,
    lines: [],
    resolve: null,
};

// '*나레이션' / '이름: 대사' / '그냥 대사' 를 구분
function parseLine(raw) {
    if (raw.startsWith('*')) return { name: null, text: raw.slice(1).trim(), speaker: null };

    const m = raw.match(/^([A-Za-z0-9가-힣_' -]{1,20}):\s*(.*)$/);
    if (m) {
        const name = m[1].trim();
        return { name, text: m[2], speaker: SPEAKERS[name] || null };
    }
    return { name: null, text: raw, speaker: null };
}

function showLine(raw) {
    return new Promise((resolve) => {
        dialog.line = parseLine(raw);
        dialog.shown = 0;
        dialog.active = true;
        dialog.resolve = resolve;
    });
}

function showChoice(options) {
    return new Promise((resolve) => {
        choice.options = options;
        choice.index = 0;
        choice.active = true;
        choice.resolve = resolve;
    });
}

function showPopup(lines) {
    return new Promise((resolve) => {
        popup.lines = lines;
        popup.active = true;
        popup.resolve = resolve;
    });
}

function updateDialog() {
    const text = dialog.line.text;
    if (dialog.shown < text.length) {
        dialog.shown = Math.min(text.length, dialog.shown + TEXT_SPEED);
    }
    if (!confirmPressed()) return;

    // 아직 글자가 나오는 중이면 → 한 번에 전부 보여주기
    if (dialog.shown < text.length) {
        dialog.shown = text.length;
        return;
    }

    dialog.active = false;
    const resolve = dialog.resolve;
    dialog.resolve = null;
    resolve();
}

function updateChoice() {
    if (upPressed())
        choice.index = (choice.index - 1 + choice.options.length) % choice.options.length;
    if (downPressed()) choice.index = (choice.index + 1) % choice.options.length;
    if (!confirmPressed()) return;

    choice.active = false;
    const resolve = choice.resolve;
    choice.resolve = null;
    resolve(choice.index);
}

function updatePopup() {
    if (!confirmPressed()) return;
    popup.active = false;
    const resolve = popup.resolve;
    popup.resolve = null;
    resolve();
}

// =====================================================
// 스크립트 실행기
// =====================================================
let scriptsRunning = 0; // 0보다 크면 컷신 중 → 플레이어 이동 막음
let scriptToken = 0; // 타이틀로 돌아가면 값이 바뀌어서, 진행 중이던 스크립트가 멈춤

async function runScript(steps) {
    const token = scriptToken;
    scriptsRunning++;
    try {
        await runSteps(steps, token);
    } finally {
        endScript();
    }
}

function endScript() {
    scriptsRunning--;
    if (scriptsRunning === 0) dialog.line = null; // 대사가 다 끝나면 대사창 닫기
}

async function runSteps(steps, token) {
    for (const step of steps) {
        if (token !== scriptToken) return; // 타이틀로 돌아갔으면 중단

        if (typeof step === 'string') {
            await showLine(step);
        } else if (step.popup) {
            dialog.line = null;
            await showPopup(step.popup);
        } else if (step.choice) {
            const picked = await showChoice(step.choice.map((o) => o.text));
            dialog.line = null;
            const option = step.choice[picked];
            if (option.then) await runSteps(option.then, token);
        } else if (step.run) {
            const next = SCRIPTS[step.run];
            if (!next) console.error('[대사 없음] SCRIPTS에 이 이름이 없어요:', step.run);
            else await runSteps(next, token);
        } else if (step.if) {
            // { if: () => 조건, then: [...], else: [...] }
            const branch = step.if() ? step.then : step.else;
            if (branch) await runSteps(branch, token);
        } else if (step.call) {
            await step.call();
        }
    }
}

// =====================================================
// 연출용 함수 (story.js에서 { call: () => 함수() } 로 사용)
// =====================================================
// 화면을 서서히 검게 만든 뒤, 검은 화면 위에 대사창만 보이게 함 (나레이션용)
async function blackout() {
    dialog.line = null;
    await fadeTo(1);
    blackScreen = true;
    await fadeTo(0);
}

// 대사창을 잠시 닫고, 팔레트에 새 물감이 채워지는 연출
async function getPaint(stage) {
    dialog.line = null;
    await wait(500);
    flags.palette = stage;
    paletteBounceStart = performance.now();
    await wait(1400);
}

// 화면이 어두워졌다가 밝아지면서 맵과 일러스트가 새 물감 단계로 바뀜
async function changePaintStage(stage) {
    dialog.line = null;
    await runFade(async () => {
        flags.paint = stage;
        preloadPortraits();
        await loadMapAsync(currentMapKey, null); // 지금 있는 맵을 새 단계 그림으로
    });
}

// =====================================================
// 게임 흐름 (타이틀 → 오프닝 → 마을)
// =====================================================
async function startNewGame() {
    const token = scriptToken;
    scriptsRunning++;
    try {
        resetFlags();
        preloadPortraits();
        gameState = 'game';
        blackScreen = true;
        currentMapImg = null;
        maskReady = false;

        // 1) 검은 화면 + 나레이션
        await runScript(SCRIPTS.intro);
        if (token !== scriptToken) return;

        // 2) 마을로 서서히 밝아짐
        await fadeTo(1);
        await loadMapAsync('village', { spawnX: 320, spawnY: 576, spawnDir: 1 });
        blackScreen = false;
        await wait(300);
        await fadeTo(0);
        if (token !== scriptToken) return;

        // 3) 조작법 안내 → 모노와의 첫 대화
        await runScript(SCRIPTS.tutorial);
        if (token !== scriptToken) return;
        await runScript(SCRIPTS.meetMono);
    } finally {
        endScript();
    }
}

async function goToTitle() {
    scriptToken++; // 진행 중이던 모든 스크립트 중단
    dialog.active = false;
    dialog.line = null;
    choice.active = false;
    popup.active = false;

    await fadeTo(1);
    gameState = 'title';
    blackScreen = false;
    currentMapImg = null;
    currentMaskImg = null;
    maskReady = false;
    resetFlags();
    await wait(300);
    await fadeTo(0);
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
function stopWalking() {
    player.moving = false;
    follower.moving = false;
    player.animTick = 0;
    follower.animTick = 0;
}

function update() {
    // 타이틀 화면
    if (gameState === 'title') {
        if (confirmPressed() && fadeAlpha === 0) startNewGame();
        return;
    }

    // 대화 UI가 떠 있으면 그것만 처리
    if (popup.active) return (stopWalking(), updatePopup());
    if (choice.active) return (stopWalking(), updateChoice());
    if (dialog.active) return (stopWalking(), updateDialog());

    // 화면 전환 중 / 맵 로딩 중 / 컷신 진행 중이면 못 움직임
    if (isTransitioning || !maskReady || scriptsRunning > 0) {
        stopWalking();
        return;
    }

    // 조사키
    if (confirmPressed()) {
        tryInteract();
        if (scriptsRunning > 0) return;
    }

    const prevX = player.x;
    const prevY = player.y;

    const dir = getInputDirection();
    if (dir !== -1) {
        player.direction = dir;

        // 좌표를 항상 "정수 픽셀"로 유지 (소수점 좌표는 모노가 1px씩 떨리는 원인)
        // speed 1.5 → 이번 틱 1px, 다음 틱 2px … 처럼 나눠서 평균 속도는 그대로
        player.moveRemainder += player.speed;
        const stepPx = Math.floor(player.moveRemainder);
        player.moveRemainder -= stepPx;

        // 1px씩 전진하며 벽 체크 → 벽에 딱 붙을 때까지 갈 수 있음
        const vx = DIR_VECTORS[dir].x;
        const vy = DIR_VECTORS[dir].y;
        for (let i = 0; i < stepPx; i++) {
            if (!canMoveTo(player.x + vx, player.y + vy)) break;
            player.x += vx;
            player.y += vy;
            recordPlayerStep(); // 1px마다 발자국 기록
        }
    }

    const moved = player.x !== prevX || player.y !== prevY;
    player.moving = moved;
    follower.moving = false;

    if (moved) {
        // 기록의 맨 앞 = 정확히 followGap 픽셀 전 모나 위치
        const target = playerHistory[0];
        follower.moving = follower.x !== target.x || follower.y !== target.y;
        follower.x = target.x;
        follower.y = target.y;
        follower.direction = target.direction;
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
const FOOT_LINE = TILE_SIZE - 2; // 캐릭터 칸 안에서 발바닥이 닿는 높이 (발 판정 사각형 바닥과 같음)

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

    // 칸의 가로 가운데 + 발바닥이 FOOT_LINE(발 판정 사각형 바닥)에 딱 오도록 배치
    // → 모나와 모노의 발바닥 높이가 항상 같음
    const scale = finalHeight / fh;
    const feet = sheetFeet.get(img) ?? fh;
    const drawX = entity.x + (TILE_SIZE - finalWidth) / 2;
    const drawY = entity.y + FOOT_LINE - Math.round(feet * scale);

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
// 대화 UI 그리기 (화면 768 x 768 기준, 피그마 프레임과 같은 좌표)
// =====================================================
// 피그마 시안에서 잰 위치 그대로
const TEXTBOX = {
    // textbox.png를 그릴 위치와 크기 (아래쪽은 화면 밖으로 살짝 잘림)
    x: 0,
    y: 495,
    w: 769,
    h: 323,
    // 글자 위치 (화면 좌표)
    textLeft: 80, // 일러스트가 없을 때 (나레이션, NPC) 글자 시작 x
    textRight: 694, // 글자가 넘지 않을 오른쪽 끝
    nameY: 576, // 이름표 높이
    textY: 616, // 대사 첫 줄 높이 (이름표 없으면 nameY부터 시작)
    lineHeight: 34,
    arrowY: 722, // ▼ 높이
};

// 영어는 단어 단위로, 한국어/긴 단어는 글자 단위로 줄바꿈
function wrapText(text, maxWidth) {
    const rows = [];
    for (const paragraph of text.split('\n')) {
        let current = '';
        for (const word of paragraph.split(/(\s+)/)) {
            if (ctx.measureText(current + word).width <= maxWidth) {
                current += word;
                continue;
            }
            if (current.trim()) rows.push(current.trimEnd());
            current = '';
            // 단어 하나가 한 줄보다 길면 글자 단위로 자름
            for (const ch of word.trimStart()) {
                if (ctx.measureText(current + ch).width > maxWidth && current) {
                    rows.push(current);
                    current = ch;
                } else {
                    current += ch;
                }
            }
        }
        rows.push(current.trimEnd());
    }
    return rows;
}

function blinkOn() {
    return Math.floor(performance.now() / 400) % 2 === 0;
}

// 일러스트: 원본 그림에서 crop 영역을 잘라 화면의 (x, y, w, h)에 그림
// → 피그마에서 잘라 배치한 모습과 똑같이 나옴. 물감 단계별 그림에도 같은 영역이 적용돼요.
function drawPortrait(speaker) {
    const img = getImage(speaker.portrait(flags.paint));
    if (!img.complete || img.naturalWidth === 0) return;

    const c = speaker.crop;
    // 일러스트는 매끄럽게 (도트가 아니라서 부드럽게 줄이는 게 예쁨)
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, c.x, c.y, c.w, c.h, speaker.x, speaker.y, speaker.w, speaker.h);
    ctx.imageSmoothingEnabled = false;
}

function drawDialog() {
    const line = dialog.line;
    if (!line || !textboxImg.complete) return;

    // 1. 대사창 → 2. 일러스트(대사창 위에 겹침) → 3. 글자
    ctx.drawImage(textboxImg, TEXTBOX.x, TEXTBOX.y, TEXTBOX.w, TEXTBOX.h);
    if (line.speaker) drawPortrait(line.speaker);

    const left = line.speaker ? line.speaker.textX : TEXTBOX.textLeft;
    const maxWidth = TEXTBOX.textRight - left;
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'top';

    // 이름표가 없으면 대사를 위로 올림
    let textY = TEXTBOX.textY;
    if (line.name) {
        ctx.font = FONT_NAME;
        ctx.fillText(line.name, left, TEXTBOX.nameY);
    } else {
        textY = TEXTBOX.nameY;
    }

    ctx.font = FONT_TEXT;
    const visible = line.text.slice(0, Math.floor(dialog.shown));
    wrapText(visible, maxWidth).forEach((row, i) => {
        ctx.fillText(row, left, textY + i * TEXTBOX.lineHeight);
    });

    // 글자가 다 나오면 아래 가운데에 ▼ 깜빡임
    if (dialog.active && dialog.shown >= line.text.length && blinkOn()) {
        ctx.font = FONT_UI;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#aaaaaa';
        ctx.fillText('▼', (left + TEXTBOX.textRight) / 2, TEXTBOX.arrowY);
        ctx.textAlign = 'left';
    }
    ctx.textBaseline = 'alphabetic';
}

function drawChoice() {
    if (!choice.active) return;

    const rowH = 36;
    // 가장 긴 선택지에 맞춰 너비 자동 조절 (최소 180, 화면을 넘지 않게)
    ctx.font = FONT_UI;
    const longest = Math.max(...choice.options.map((t) => ctx.measureText(t).width));
    const w = Math.min(canvas.width - 40, Math.max(180, Math.ceil(longest) + 80));
    const h = choice.options.length * rowH + 20;
    const x = canvas.width - w - 20;
    const y = TEXTBOX.y + 30 - h; // 대사창 검은 부분 바로 위

    ctx.fillStyle = '#000000';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);

    ctx.font = FONT_UI;
    ctx.textBaseline = 'middle';
    choice.options.forEach((text, i) => {
        const rowY = y + 10 + rowH * i + rowH / 2;
        ctx.fillStyle = i === choice.index ? '#ffffff' : '#888888';
        if (i === choice.index) ctx.fillText('▶', x + 20, rowY);
        ctx.fillText(text, x + 50, rowY);
    });
    ctx.textBaseline = 'alphabetic';
}

function drawPopup() {
    if (!popup.active) return;

    const lineH = 36;
    const h = popup.lines.length * lineH + 60;
    const y = Math.round((canvas.height - h) / 2);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.fillRect(0, y, canvas.width, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, y + 6, canvas.width, 2);
    ctx.fillRect(0, y + h - 8, canvas.width, 2);

    ctx.font = FONT_UI;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    popup.lines.forEach((text, i) => {
        ctx.fillText(text, canvas.width / 2, y + 30 + lineH * i + lineH / 2 - 6);
    });
    if (blinkOn()) {
        ctx.fillStyle = '#aaaaaa';
        ctx.font = '14px sans-serif';
        ctx.fillText('▼', canvas.width / 2, y + h - 20);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
}

// 오른쪽 위 팔레트
function drawPalette() {
    const src = PALETTE_IMAGES[flags.palette] || PALETTE_IMAGES.bw;
    const img = getImage(src);
    if (!img.complete || img.naturalWidth === 0) return;

    const c = PALETTE_UI.crop;
    // 새 물감을 얻은 직후 0.6초 동안 살짝 커졌다 돌아옴
    const t = (performance.now() - paletteBounceStart) / 600;
    const bounce = t >= 0 && t < 1 ? 1 + 0.25 * Math.sin(t * Math.PI) : 1;

    const w = c.w * PALETTE_UI.scale * bounce;
    const h = c.h * PALETTE_UI.scale * bounce;
    const baseW = c.w * PALETTE_UI.scale;
    const baseH = c.h * PALETTE_UI.scale;
    const cx = canvas.width - PALETTE_UI.right - baseW / 2;
    const cy = PALETTE_UI.top + baseH / 2;

    ctx.drawImage(
        img,
        c.x,
        c.y,
        c.w,
        c.h,
        Math.round(cx - w / 2),
        Math.round(cy - h / 2),
        Math.round(w),
        Math.round(h)
    );
}

// 임시 타이틀 화면 (타이틀 그림이 생기면 여기를 바꾸면 돼요)
function drawTitle() {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText("Mona's Palette", canvas.width / 2, canvas.height / 2 - 40);
    if (blinkOn()) {
        ctx.font = FONT_UI;
        ctx.fillText('Press Z to Start', canvas.width / 2, canvas.height / 2 + 50);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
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

    // 발 판정 사각형(노랑)
    const f = getFootBox(player.x, player.y);
    ctx.strokeStyle = 'yellow';
    ctx.strokeRect(f.left, f.top, f.right - f.left, f.bottom - f.top);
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
function drawWorld() {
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

    if (debugMask) drawDebugInfo();
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (gameState === 'title') {
        drawTitle();
    } else {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (!blackScreen && maskReady && currentMapImg) drawWorld();

        if (!blackScreen && maskReady && currentMapImg) drawPalette();
        drawPopup();
        drawDialog();
        drawChoice();
    }

    // 암전(페이드)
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
