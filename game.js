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

// =====================================================
// 폰트
// =====================================================
// general: 이름표를 뺀 모든 글자 / 캐릭터 폰트: 그 캐릭터 이름표에만 사용
// 폰트에 없는 글자(… ’ “ ” 한글 등)는 브라우저 기본 글꼴로 자동 대체돼요
const FONT_FILES = {
    'MP General': 'assets/fonts/general/monochrome-Regular.ttf',
    'MP Palette': 'assets/fonts/general/palette-Regular.ttf', // 메인 타이틀 제목
    'MP Mona': 'assets/fonts/character/mona-Regular.ttf',
    'MP Mono': 'assets/fonts/character/Mono-Regular.ttf',
    'MP AppleTree': 'assets/fonts/character/appletree-Regular.ttf',
    'MP Well': 'assets/fonts/character/well-Regular.ttf',
    'MP Spirit': 'assets/fonts/character/spirit-Regular.ttf',
};
for (const family in FONT_FILES) {
    const face = new FontFace(family, `url("${FONT_FILES[family]}")`);
    face.load()
        .then((f) => document.fonts.add(f))
        .catch((err) => console.error('[폰트 없음] 경로를 확인하세요:', FONT_FILES[family], err));
}

const GENERAL_FONT = '"MP General", sans-serif';
// "크기px" → 일반 폰트 문자열
function gfont(size, bold = false) {
    return `${bold ? 'bold ' : ''}${size}px ${GENERAL_FONT}`;
}

const FONT_NAME = gfont(30); // 이름표 (캐릭터 폰트가 없는 이름: Villager 등)
const FONT_TEXT = gfont(24); // 대사
const FONT_UI = gfont(22); // 선택지, 안내 패널 등

// 캐릭터별 이름표 폰트 (story.js의 대사 이름과 같아야 함)
// 이 폰트들은 도트 폰트라서, 20px(폰트 1픽셀 = 화면 1픽셀)로 그린 뒤
// 반투명 테두리를 없애고 scale배로 키워서 그림 → 뿌옇지 않고 선명함
//   scale: 이름표 크기 (2 = 40px, 정수일수록 가장 깔끔)
const NAME_FONTS = {
    Mona: { family: 'MP Mona', scale: 2 }, // 모나 폰트 글자가 원래 조금 작아서 살짝 크게
    MonO: { family: 'MP Mono', scale: 2 },
    'Apple Tree': { family: 'MP AppleTree', scale: 2 },
    'The Well': { family: 'MP Well', scale: 2 },
    Spirit: { family: 'MP Spirit', scale: 2 },
};
const NAME_BASE_SIZE = 20; // 캐릭터 폰트의 도트 1칸 = 20px 크기일 때 1픽셀
const nameTagCache = new Map();

// 이름표를 선명한 도트 이미지로 만들어 둠 (폰트가 다 불러와진 뒤 한 번만)
function getNameTag(name) {
    const cfg = NAME_FONTS[name];
    if (!cfg) return null;
    const loaded = document.fonts.check(`${NAME_BASE_SIZE}px "${cfg.family}"`);
    const key = name + (loaded ? ':ok' : ':wait');
    if (nameTagCache.has(key)) return nameTagCache.get(key);
    if (!loaded) return null;

    const c = document.createElement('canvas');
    const cctx = c.getContext('2d');
    const font = `${NAME_BASE_SIZE}px "${cfg.family}", ${GENERAL_FONT}`;
    cctx.font = font;
    const pad = 4;
    c.width = Math.ceil(cctx.measureText(name).width) + pad * 2;
    c.height = NAME_BASE_SIZE * 2 + pad * 2;
    cctx.font = font;
    cctx.textBaseline = 'top';
    cctx.fillStyle = '#ffffff';
    cctx.fillText(name, pad, pad);

    // 반투명 픽셀 → 완전 흰색 / 완전 투명 (흐릿한 가장자리 제거)
    const img = cctx.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
        const on = d[i + 3] >= 110;
        d[i] = d[i + 1] = d[i + 2] = 255;
        d[i + 3] = on ? 255 : 0;
    }
    cctx.putImageData(img, 0, 0);
    const tag = { canvas: c, scale: cfg.scale, pad };
    nameTagCache.set(key, tag);
    return tag;
}

function drawNameTag(name, x, y) {
    const tag = getNameTag(name);
    if (!tag) {
        ctx.font = FONT_NAME;
        ctx.fillText(name, x, y);
        return;
    }
    const w = Math.round(tag.canvas.width * tag.scale);
    const h = Math.round(tag.canvas.height * tag.scale);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
        tag.canvas,
        Math.round(x - tag.pad * tag.scale),
        Math.round(y - tag.pad * tag.scale),
        w,
        h
    );
}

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
// 모나 걷기 시트: 물감 단계마다 색이 생김 (그 단계 시트가 없으면 바로 전 단계 시트를 씀)
const PLAYER_SHEETS = {
    bw: 'assets/character/mona_sheet_bw.png',
    red: 'assets/character/mona_sheet_red.png',
    blue: 'assets/character/mona_sheet_blue.png',
    color: 'assets/character/mona_sheet_color.png',
};
for (const key in PLAYER_SHEETS) getImage(PLAYER_SHEETS[key], (img) => measureFeet(img));

function getPlayerImg() {
    return getImage(byPaint(PLAYER_SHEETS)());
}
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
// [브금] bgm: 'village' → BGM_TRACKS 이름. 같은 곡이 이어지는 맵끼리는 끊기지 않음
//
// [보이지 않는 벽] barrier: { y: 636, when: () => 조건, script: 'scriptName' }
//   조건이 true인 동안 발이 y보다 위로 못 가고 대사가 나옴 (room3 보석 앞)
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
        bgm: 'village',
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
        bgm: 'village',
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
        bgm: 'village',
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
        bgm: 'village',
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
        bgm: 'village',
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
        bgm: 'castle',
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
                requires: () => flags.room2Cleared, // 빨강 → 파랑 → 노랑 순서
                lockedScript: 'doorLocked',
                spawnX: 328,
                spawnY: 1069,
                spawnDir: 1,
            },
        ],
    },
    room1: {
        bgm: 'room1',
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
        bgm: 'room2',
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
        bgm: 'room3',
        mapSrc: byPaint({
            bw: 'assets/map/room3/room3.jpg',
            color: 'assets/map/room3/room3_color.jpg',
        }),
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
        events: [{ at: [344, 684], script: 'spirit' }], // 보석 (민들레 정령)
        // 정령과 이야기하기 전에는 보석보다 위로 못 감
        barrier: { y: 636, when: () => !flags.room3Cleared, script: 'spiritFirst' },
    },
    mona_room: {
        bgm: 'mona_room',
        mapSrc: 'assets/map/mona_room/mona_room.jpg',
        maskSrc: 'assets/map/mona_room/mona_room_marked.png',
        firstEnter: 'monaRoomWelcome', // 들어오자마자 안내
        portals: [
            // 문: 바로 나가지 않고 확인 대사 (YES → 타이틀)
            { portalColor: 'cyan', side: 'any', script: 'leaveMonaRoom' },
        ],
        events: [
            { at: [100, 130], script: 'monaBed' }, // 침대
            { at: [212, 128], script: 'ketchupShelf' }, // 케첩 선반
            { at: [260, 128], script: 'mayoShelf' }, // 마요네즈 선반
            { at: [308, 136], script: 'fridge' }, // 핑크 냉장고
            { at: [80, 220], script: 'diary' }, // 책상
            { at: [196, 190], script: 'monoToys' }, // 러그 위 장난감 (낚싯대)
            { at: [144, 204], script: 'monoToys' }, // 러그 위 장난감 (쥐 인형)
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
// 'boot' = 첫 화면(Press any key), 'title' = 타이틀, 'game' = 게임 중, 'exit' = 종료 안내
// 'credits' = 엔딩 크레딧
let gameState = 'boot';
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
    detached: false, // true면 모나를 따라오지 않음 (엔딩 컷신)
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
        if (mapData.bgm) playBgm(mapData.bgm); // 맵 브금 (같은 곡이면 이어서)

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
// 사운드 (음성 / 효과음)
// =====================================================
// 브라우저는 키를 한 번 누르기 전에는 소리를 막아 둬요 → 첫 키 입력 때 켜짐
// M키: 소리 켜기/끄기
const SOUND_FILES = {
    // 효과음
    text: 'assets/sound/sfx/text.mp3', // 기본 대사 소리 (나레이션, 주민 등)
    palette: 'assets/sound/sfx/palette.mp3', // 팔레트에 새 색이 채워질 때
    pickup: 'assets/sound/sfx/pickup.mp3', // 물감이 떨어지거나 튀어나올 때
    choose: 'assets/sound/sfx/choose.mp3', // 선택지 사이를 왔다갔다 할 때
    click: 'assets/sound/sfx/click.mp3', // 선택지를 고르거나 답을 입력했을 때
    // 캐릭터 음성
    mona: 'assets/sound/character_voice/mona.mp3',
    mono: 'assets/sound/character_voice/mono.mp3',
    appletree: 'assets/sound/character_voice/appletree.mp3',
    well: 'assets/sound/character_voice/well.mp3',
    spirit: 'assets/sound/character_voice/spirit.mp3',
};

const SOUND_SETTINGS = {
    master: 0.8, // 전체 볼륨 (0 ~ 1)
    voice: 0.55, // 대사 음성 볼륨
    sfx: 0.8, // 효과음 볼륨
    // 브금 볼륨: 모든 곡을 음성과 같은 크기로 맞춘 뒤 이 값을 곱함
    // 0.32 ≈ -10dB = 귀로 듣기에 음성의 절반 정도 크기
    bgm: 0.32,
    bgmFade: 1000, // 곡이 바뀔 때 페이드 시간 (ms)
    voiceGap: 75, // 음성 "다"가 최소 몇 ms 간격으로 날지 (작을수록 촘촘)
    voicePitch: 0.06, // 음성 높낮이를 매번 살짝 다르게 (0이면 항상 같은 높이)
    normalize: 0.5, // 파일마다 볼륨이 달라도 이 크기로 맞춰 줌 (0이면 끔)
};

// 옵션 화면에서 조절하는 볼륨 (0 ~ 1, 기본 1 = 100%). 브라우저에 기억해 둠
const userVolume = { bgm: 1, voice: 1, sfx: 1 };
try {
    const saved = JSON.parse(localStorage.getItem('monasPaletteVolume') || 'null');
    if (saved) Object.assign(userVolume, saved);
} catch (err) {
    /* 저장소를 못 쓰는 환경이면 기본값 */
}
function saveUserVolume() {
    try {
        localStorage.setItem('monasPaletteVolume', JSON.stringify(userVolume));
    } catch (err) {
        /* 무시 */
    }
}

let audioCtx = null;
let masterGain = null;
let soundMuted = false;
const soundData = {}; // 이름 → { buffer, start(앞쪽 무음 건너뛸 위치), gain(볼륨 보정) }
let voiceSource = null; // 지금 나고 있는 음성 (다음 "다"가 나오면 끊고 새로 냄)
let voiceSourceGain = null;
let lastVoiceTime = 0;

function initAudio() {
    if (audioCtx) {
        if (audioCtx.state === 'suspended') audioCtx.resume();
        return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = new Ctx();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = soundMuted ? 0 : SOUND_SETTINGS.master;
    masterGain.connect(audioCtx.destination);
    if (bgmWanted) {
        const name = bgmWanted;
        setTimeout(() => {
            if (bgmWanted === name) playBgm(name);
        }, 0);
    }

    for (const name in SOUND_FILES) {
        fetch(SOUND_FILES[name])
            .then((res) => res.arrayBuffer())
            .then((data) => audioCtx.decodeAudioData(data))
            .then((buffer) => {
                // mp3 앞부분의 짧은 무음을 찾아서 건너뜀 → 글자와 소리가 딱 맞게
                const ch = buffer.getChannelData(0);
                let peak = 0;
                for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
                let first = 0;
                while (first < ch.length && Math.abs(ch[first]) < peak * 0.05) first++;
                const gain =
                    SOUND_SETTINGS.normalize && peak > 0
                        ? Math.min(4, SOUND_SETTINGS.normalize / peak)
                        : 1;
                soundData[name] = {
                    buffer,
                    start: Math.max(0, first / buffer.sampleRate - 0.005),
                    gain,
                };
            })
            .catch((err) =>
                console.error('[소리 없음] 경로를 확인하세요:', SOUND_FILES[name], err)
            );
    }
}

function toggleMute() {
    soundMuted = !soundMuted;
    if (masterGain) masterGain.gain.value = soundMuted ? 0 : SOUND_SETTINGS.master;
}

// 효과음 한 번 재생
function playSfx(name) {
    const snd = soundData[name];
    if (!audioCtx || !snd) return;
    const src = audioCtx.createBufferSource();
    src.buffer = snd.buffer;
    const g = audioCtx.createGain();
    g.gain.value = SOUND_SETTINGS.sfx * snd.gain * userVolume.sfx;
    src.connect(g).connect(masterGain);
    src.start(0, snd.start);
}

// 대사 음성 "다" 한 번 (앞의 "다"는 살짝 줄이며 끊음)
// pitch: 1보다 크면 높게, volume: 1보다 작으면 작게
function playVoice(name, pitch = 1, volume = 1) {
    const snd = soundData[name] || soundData.text;
    if (!audioCtx || !snd) return;
    const now = audioCtx.currentTime;

    if (voiceSource) {
        voiceSourceGain.gain.setTargetAtTime(0, now, 0.01);
        voiceSource.stop(now + 0.05);
    }

    const src = audioCtx.createBufferSource();
    src.buffer = snd.buffer;
    src.playbackRate.value = pitch * (1 + (Math.random() * 2 - 1) * SOUND_SETTINGS.voicePitch);
    const g = audioCtx.createGain();
    g.gain.value = SOUND_SETTINGS.voice * snd.gain * volume * userVolume.voice;
    src.connect(g).connect(masterGain);
    src.start(now, snd.start);
    voiceSource = src;
    voiceSourceGain = g;
}

// 점으로 치는 글자 → 한 글자씩 천천히 나오고, 점마다 소리가 남
const DOT_CHARS = '.…。';

// 대사창에 새 글자가 보일 때마다 호출
//   점: 점 하나마다 "다" (간격 상관없이)
//   그 외 글자: 간격(voiceGap)을 지키며 "다다다"
function voiceTick(line, newChars) {
    // 공백만 새로 나온 경우는 소리 없음
    if (!newChars.trim()) return;
    const isDot = [...newChars].some((ch) => DOT_CHARS.includes(ch));
    const now = performance.now();
    if (!isDot && now - lastVoiceTime < SOUND_SETTINGS.voiceGap) return;
    lastVoiceTime = now;
    const v = getVoice(line);
    playVoice(v.sound, v.pitch, v.volume);
}

// 누가 말하는지에 따라 어떤 음성을 쓸지 (story.js의 VOICES, 없으면 text)
function getVoice(line) {
    const v = line.name && VOICES[line.name];
    if (!v) return { sound: 'text', pitch: 1, volume: 1 };
    if (typeof v === 'string') return { sound: v, pitch: 1, volume: 1 };
    return { sound: v.sound, pitch: v.pitch ?? 1, volume: v.volume ?? 1 };
}

// =====================================================
// 브금 (BGM)
// =====================================================
// gainDb: 곡마다 원래 녹음 크기가 달라서, 모두 같은 크기로 들리게 맞추는 보정값 (미리 측정한 값)
// loopStart / loopEnd: 곡 앞뒤의 무음을 빼고 이 구간을 끊김 없이 반복 (초)
// ※ 곡 파일을 바꾸면 이 숫자도 다시 재야 해요. 모르겠으면 loopStart: 0, loopEnd: null (파일 전체 반복)
const BGM_TRACKS = {
    village: {
        src: 'assets/sound/bgm/village.mp3',
        gainDb: -0.8,
        loopStart: 0.028,
        loopEnd: 86.564,
    },
    castle: { src: 'assets/sound/bgm/castle.mp3', gainDb: -5.0, loopStart: 1.075, loopEnd: 82.372 },
    room1: { src: 'assets/sound/bgm/room1.mp3', gainDb: -6.8, loopStart: 1.066, loopEnd: 41.541 },
    room2: { src: 'assets/sound/bgm/room2.mp3', gainDb: 3.2, loopStart: 0.607, loopEnd: 76.115 },
    room3: { src: 'assets/sound/bgm/room3.mp3', gainDb: 9.4, loopStart: 0.906, loopEnd: 141.168 },
    maintitle: {
        src: 'assets/sound/bgm/maintitle.mp3',
        gainDb: 9.2,
        loopStart: 0.102,
        loopEnd: 127.296,
    },
    end: { src: 'assets/sound/bgm/end.mp3', gainDb: 4.9, loopStart: 0.026, loopEnd: 176.229 },
    credit: { src: 'assets/sound/bgm/credit.mp3', gainDb: 1.9, loopStart: 0.151, loopEnd: 150.003 },
    mona_room: {
        src: 'assets/sound/bgm/mona_room.mp3',
        gainDb: 5.2,
        loopStart: 0.026,
        loopEnd: 182.504,
    },
};

let bgmCurrent = null; // { name, audio, gain }
let bgmWanted = null; // 소리가 켜지기 전(첫 키 입력 전)에 틀려고 했던 곡

// 곡 틀기. 같은 곡이 이미 나오고 있으면 그대로 이어서 재생 (마을 → 길 → 성 앞)
function playBgm(name, fadeMs = SOUND_SETTINGS.bgmFade) {
    bgmWanted = name;
    if (!audioCtx) return; // 첫 키 입력 때 initAudio가 다시 불러줌
    if (bgmCurrent && bgmCurrent.name === name) return;

    stopBgm(fadeMs);
    bgmWanted = name;
    const track = BGM_TRACKS[name];
    if (!track) {
        console.error('[브금 없음] BGM_TRACKS에 이 이름이 없어요:', name);
        return;
    }

    const audio = new Audio(track.src);
    audio.loop = true; // loopEnd가 없을 때를 대비한 기본 반복
    audio.preload = 'auto';
    const source = audioCtx.createMediaElementSource(audio);
    const gain = audioCtx.createGain();
    const target = bgmTargetGain(track);
    const now = audioCtx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(target, now + fadeMs / 1000);
    source.connect(gain).connect(masterGain);
    audio.currentTime = 0;
    audio.play().catch(() => {});
    bgmCurrent = { name, audio, gain, track };
}

function bgmTargetGain(track) {
    return SOUND_SETTINGS.bgm * Math.pow(10, (track.gainDb || 0) / 20) * userVolume.bgm;
}

// 옵션에서 브금 볼륨을 바꾸면 지금 나오는 곡에 바로 적용
function applyBgmVolume() {
    if (!bgmCurrent || !audioCtx) return;
    const g = bgmCurrent.gain.gain;
    g.cancelScheduledValues(audioCtx.currentTime);
    g.setValueAtTime(bgmTargetGain(bgmCurrent.track), audioCtx.currentTime);
}

// 지금 곡을 fadeMs 동안 줄이고 멈춤
function stopBgm(fadeMs = SOUND_SETTINGS.bgmFade) {
    bgmWanted = null;
    if (!bgmCurrent || !audioCtx) {
        bgmCurrent = null;
        return;
    }
    const { audio, gain } = bgmCurrent;
    const now = audioCtx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + fadeMs / 1000);
    setTimeout(() => {
        audio.pause();
        audio.src = '';
    }, fadeMs + 50);
    bgmCurrent = null;
}

// 매 프레임: loopEnd에 닿으면 loopStart로 되돌려서 앞뒤 무음 없이 반복
function updateBgmLoop() {
    if (!bgmCurrent) return;
    const { audio, track } = bgmCurrent;
    if (track.loopEnd && audio.currentTime >= track.loopEnd) {
        audio.currentTime = track.loopStart || 0;
    }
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

// 글자 입력용 숨은 input 칸 (한글 입력기 등도 브라우저가 알아서 처리)
const answerInput = document.createElement('input');
answerInput.type = 'text';
answerInput.autocomplete = 'off';
answerInput.spellcheck = false;
answerInput.maxLength = 30;
Object.assign(answerInput.style, { position: 'fixed', left: '-1000px', top: '0', opacity: '0' });
document.body.appendChild(answerInput);

const textInput = { active: false, prompt: '', resolve: null };

// 플레이어가 글자를 입력하고 Enter를 누를 때까지 기다림 → 입력한 글자를 돌려줌
function askText(prompt) {
    return new Promise((resolve) => {
        textInput.prompt = prompt;
        textInput.active = true;
        textInput.resolve = resolve;
        answerInput.value = '';
        answerInput.focus();
    });
}

window.addEventListener('keydown', (e) => {
    initAudio(); // 첫 키 입력 때 소리 켜짐

    if (textInput.active) {
        if (document.activeElement !== answerInput) answerInput.focus();
        // Enter로 제출 (한글 조합 중인 Enter는 무시), 빈 칸이면 무시
        if (e.key === 'Enter' && !e.isComposing && answerInput.value.trim()) {
            e.preventDefault();
            textInput.active = false;
            answerInput.blur();
            const resolve = textInput.resolve;
            textInput.resolve = null;
            playSfx('click');
            resolve(answerInput.value);
        }
        return; // 입력 중에는 Z / Space / 방향키 등이 게임 조작으로 쓰이지 않음
    }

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
    if (e.code === 'KeyM' && !e.repeat) toggleMute();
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

// 마우스 (타이틀 메뉴 / 옵션 슬라이더용). 화면 좌표(768 x 768)로 바꿔서 저장
const mouse = { x: -1, y: -1, down: false, clicked: false, moved: false };

function toCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: ((e.clientX - rect.left) * canvas.width) / rect.width,
        y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
}
canvas.addEventListener('mousemove', (e) => {
    const p = toCanvasPos(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.moved = true;
});
canvas.addEventListener('mousedown', (e) => {
    initAudio();
    const p = toCanvasPos(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = true;
});
window.addEventListener('mouseup', () => {
    mouse.down = false;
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
// 보이지 않는 벽 (조건부)
// =====================================================
// 맵에 barrier: { y, when: () => 조건, script } 가 있으면,
// 조건이 true인 동안 발이 y보다 위로 못 가고 대사가 나옴 (살짝 뒤로 밀려남)
function hitBarrier(nextY) {
    const b = MAPS[currentMapKey]?.barrier;
    if (!b || !b.when()) return false;
    if (getFootBox(player.x, nextY).top >= b.y) return false;

    // 막힘 → 대사 + 아래로 6px 밀어서 대사가 계속 반복되지 않게
    player.y = b.y + 6 - (TILE_SIZE - 8);
    recordPlayerStep();
    stopWalking();
    runScript(SCRIPTS[b.script] || []);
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
            if (p.script)
                blockScript = p.script; // 맵 이동 대신 대사 (예: 모나의 방 나가기 확인)
            else if (p.requires && !p.requires()) blockScript = p.lockedScript;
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
const DOT_SPEED = 0.14; // 점(. …)이 나오는 속도 (약 0.12초에 점 하나)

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
        const before = Math.floor(dialog.shown);
        // 점은 천천히 (점 하나하나 소리가 들리도록)
        const speed = DOT_CHARS.includes(text[before]) ? DOT_SPEED : TEXT_SPEED;
        dialog.shown = Math.min(text.length, dialog.shown + speed);
        const after = Math.floor(dialog.shown);
        if (after > before) voiceTick(dialog.line, text.slice(before, after));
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
    if (upPressed()) {
        choice.index = (choice.index - 1 + choice.options.length) % choice.options.length;
        playSfx('choose');
    }
    if (downPressed()) {
        choice.index = (choice.index + 1) % choice.options.length;
        playSfx('choose');
    }
    if (!confirmPressed()) return;

    playSfx('click');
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
        } else if (step.sfx) {
            // { sfx: 'pickup' } → 효과음 한 번 (기다리지 않고 바로 다음으로)
            playSfx(step.sfx);
        } else if (step.input) {
            // { input: '안내 문구', check: (답) => 맞는지, then: [...], else: [...] }
            dialog.line = null;
            const answer = await askText(step.input);
            const branch = step.check(answer) ? step.then : step.else;
            if (branch) await runSteps(branch, token);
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
    playSfx('palette');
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
        // 타이틀에서 START → 화면과 브금이 같이 어두워짐
        stopBgm(800);
        await fadeTo(1);
        resetFlags();
        resetCutsceneState();
        preloadPortraits();
        stopBgm(); // 오프닝 나레이션은 조용히 → 마을에 들어가면 마을 브금
        gameState = 'game';
        blackScreen = true;
        currentMapImg = null;
        maskReady = false;
        fadeAlpha = 0; // 화면은 이미 검은색 (blackScreen) → 나레이션 대사창이 보이도록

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
    textInput.active = false;
    answerInput.blur();
    dialog.active = false;
    dialog.line = null;
    choice.active = false;
    popup.active = false;

    stopBgm();
    await fadeTo(1);
    gameState = 'title';
    titleMenu.mode = 'menu';
    titleMenu.index = 0;
    playBgm('maintitle');
    blackScreen = false;
    currentMapImg = null;
    currentMaskImg = null;
    maskReady = false;
    resetFlags();
    resetCutsceneState();
    await wait(300);
    await fadeTo(0);
}

// 엔딩 컷신 등에서 바뀐 상태를 원래대로
function resetCutsceneState() {
    cameraOverride = null;
    autoWalk.player = null;
    autoWalk.follower = null;
    follower.active = true;
    follower.detached = false;
    textInput.active = false;
}

// 엔딩 크레딧 (아직 없음 → 지금은 잠시 검은 화면 후 타이틀로)
// =====================================================
// 엔딩 크레딧
// =====================================================
// 왼쪽 검은 칸: 크레딧 글자가 천천히 올라감 (story.js의 CREDITS_TEXT)
// 오른쪽: 컬러 맵 그림이 페이드되며 한 장씩 바뀜
const CREDITS_UI = {
    panelW: 324, // 왼쪽 검은 칸 너비 (그림은 그 오른쪽 444 x 768)
    images: [1, 2, 3, 4, 5, 6, 7].map((n) => `assets/ending_credit/credit_${n}.png`),
    slideSeconds: 4.5, // 그림 한 장이 보이는 시간
    fadeSeconds: 1, // 그림이 바뀌는 페이드 시간
    holdSeconds: 2.5, // 마지막 줄이 가운데 멈춘 뒤 기다리는 시간
    headerSize: 21, // CAST 같은 제목 (목록보다 조금 크게)
    nameSize: 17, // 이름 목록
    sideMargin: 36, // 검은 칸 양옆 여백 (글자가 그림에 붙지 않게, 넘치면 자동으로 작아짐)
    headerGap: 48, // 제목 다음 줄 간격
    lineGap: 38, // 이름 줄 간격
    blankGap: 44, // 빈 줄 간격
};
const creditImgs = CREDITS_UI.images.map((src) => getImage(src));

const credits = {
    t: 0, // 크레딧 시작 후 흐른 시간 (초)
    running: false, // 화면이 다 밝아진 뒤부터 시간이 흐름
    lines: [], // { text, kind, y }
    lastY: 0, // 마지막 줄의 y (글자 덩어리 맨 위 기준)
    resolve: null,
    ending: false,
};

// CREDITS_TEXT를 줄마다 위치 계산
function layoutCredits() {
    let y = 0;
    credits.lines = [];
    for (const raw of CREDITS_TEXT) {
        if (raw === '') {
            y += CREDITS_UI.blankGap;
            continue;
        }
        const isHeader = raw.startsWith('#');
        credits.lines.push({
            text: isHeader ? raw.slice(1).trim() : raw,
            kind: isHeader ? 'header' : 'name',
            y,
        });
        y += isHeader ? CREDITS_UI.headerGap : CREDITS_UI.lineGap;
    }
    credits.lastY = credits.lines.length ? credits.lines[credits.lines.length - 1].y : 0;
}

function creditsTotalSeconds() {
    return CREDITS_UI.images.length * CREDITS_UI.slideSeconds;
}

// 엔딩 장면이 끝난 뒤 (화면은 이미 검은색) → 크레딧 → 타이틀
async function endingCredits() {
    const token = scriptToken;
    layoutCredits();
    credits.t = 0;
    credits.running = false;
    credits.ending = false;
    dialog.line = null;
    gameState = 'credits';
    playBgm('credit', 1500);
    await fadeTo(0, 0.03);
    credits.running = true; // 첫 그림이 다 보인 상태에서 시간 시작
    await new Promise((resolve) => (credits.resolve = resolve));

    // 끝: 화면과 음악이 같이 천천히 사라짐
    stopBgm(2500);
    await fadeTo(1, 0.015);
    await wait(800);
    if (token !== scriptToken) return;

    // 검은 화면 위 대사창으로 모나의 방 초대 (YES → 모나의 방 / NO → 타이틀)
    gameState = 'game';
    blackScreen = true;
    currentMapImg = null;
    maskReady = false;
    resetCutsceneState();
    fadeAlpha = 0;
    await runScript(SCRIPTS.monaRoomInvite);
}

// 모나의 방으로 (모노는 침대에서 자고 있어서 따라오지 않음)
async function enterMonaRoom() {
    dialog.line = null;
    follower.active = false;
    playBgm('mona_room', 2000);
    await loadMapAsync('mona_room', { spawnX: 256, spawnY: 276, spawnDir: 1 });
    fadeAlpha = 1;
    blackScreen = false;
    await wait(300);
    await fadeTo(0, 0.03);
    await runMapEnterEvents('mona_room');
}

function updateCredits() {
    if (credits.running) credits.t += 1 / 60;
    const end = creditsTotalSeconds() + CREDITS_UI.holdSeconds;
    if (!credits.ending && credits.t >= end) {
        credits.ending = true;
        const resolve = credits.resolve;
        credits.resolve = null;
        if (resolve) resolve();
    }
}

function drawCredits() {
    const W = canvas.width;
    const H = canvas.height;
    const panel = CREDITS_UI.panelW;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);

    // ---- 오른쪽 그림 (페이드로 교체)
    const slide = CREDITS_UI.slideSeconds;
    const fade = CREDITS_UI.fadeSeconds;
    const t = credits.t;
    const count = creditImgs.length;
    const idx = Math.min(count - 1, Math.floor(t / slide));
    const drawSlide = (i, alpha) => {
        const img = creditImgs[i];
        if (!img || !img.complete || !img.naturalWidth || alpha <= 0) return;
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(img, panel, 0, W - panel, H);
        ctx.globalAlpha = 1;
    };
    if (idx > 0) drawSlide(idx - 1, 1); // 이전 그림 위로
    drawSlide(idx, idx === 0 ? 1 : (t - idx * slide) / fade); // 지금 그림이 서서히 나타남

    // ---- 왼쪽 검은 칸 + 올라가는 글자
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, panel, H);

    // 화면 아래에서 시작 → 마지막 그림이 끝날 때 마지막 줄이 세로 가운데에 멈춤
    const progress = Math.min(1, t / creditsTotalSeconds());
    const startY = H + 20;
    const endY = H / 2 - credits.lastY;
    const offset = startY + (endY - startY) * progress;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const line of credits.lines) {
        const y = Math.round(offset + line.y);
        if (y < -30 || y > H + 30) continue;
        const isHeader = line.kind === 'header';
        let size = isHeader ? CREDITS_UI.headerSize : CREDITS_UI.nameSize;
        ctx.font = gfont(size, isHeader);
        // 검은 칸 안쪽(양옆 여백 제외)에 들어가도록 너무 길면 글자 크기를 줄임
        const maxW = panel - CREDITS_UI.sideMargin * 2;
        while (size > 10 && ctx.measureText(line.text).width > maxW) {
            size--;
            ctx.font = gfont(size, isHeader);
        }
        ctx.fillStyle = isHeader ? '#9a9a9a' : '#ffffff';
        ctx.fillText(line.text, panel / 2, y);
    }
    ctx.textAlign = 'left';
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
// 자동 이동 (컷신용)
// =====================================================
// walkPlayer([{ x: 264 }, { y: 210 }], 1.5)  → 모나가 순서대로 걸어감 (모노는 평소처럼 따라옴)
// walkFollowerAlone([{ y: 470 }], 3.5)        → 모노 혼자 걸어감 (모나를 더 이상 안 따라옴)
// 좌표를 하나만 적으면 그 방향으로만 움직여요. 벽 판정은 무시해요.
const autoWalk = { player: null, follower: null };

function walkPlayer(points, speed = 1.5) {
    return new Promise((resolve) => {
        autoWalk.player = { points: [...points], speed, remainder: 0, resolve };
    });
}

function walkFollowerAlone(points, speed = 3) {
    follower.detached = true;
    return new Promise((resolve) => {
        autoWalk.follower = { points: [...points], speed, remainder: 0, resolve };
    });
}

// 한 틱 동안 entity를 목표 지점 쪽으로 움직임. 1px 움직일 때마다 onStep 호출
function stepWalk(entity, walk, onStep) {
    walk.remainder += walk.speed;
    let steps = Math.floor(walk.remainder);
    walk.remainder -= steps;
    let moved = false;

    while (walk.points.length) {
        const pt = walk.points[0];
        const tx = pt.x ?? entity.x;
        const ty = pt.y ?? entity.y;
        if (entity.x === tx && entity.y === ty) {
            walk.points.shift(); // 이 지점 도착 → 다음 지점으로
            continue;
        }
        if (steps <= 0) break;
        if (entity.x !== tx) {
            entity.direction = tx > entity.x ? 3 : 2;
            entity.x += Math.sign(tx - entity.x);
        } else {
            entity.direction = ty > entity.y ? 0 : 1;
            entity.y += Math.sign(ty - entity.y);
        }
        moved = true;
        steps--;
        if (onStep) onStep();
    }
    return moved;
}

function updateAutoWalk() {
    player.moving = false;
    follower.moving = false;

    if (autoWalk.player) {
        const w = autoWalk.player;
        player.moving = stepWalk(player, w, recordPlayerStep);
        if (player.moving && !follower.detached) {
            const target = playerHistory[0];
            follower.moving = follower.x !== target.x || follower.y !== target.y;
            follower.x = target.x;
            follower.y = target.y;
            follower.direction = target.direction;
        }
        if (!w.points.length) {
            autoWalk.player = null;
            w.resolve();
        }
    }

    if (autoWalk.follower) {
        const w = autoWalk.follower;
        follower.moving = stepWalk(follower, w, null);
        if (!w.points.length) {
            autoWalk.follower = null;
            w.resolve();
        }
    }

    updateAnimation(player);
    updateAnimation(follower);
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
    // 첫 화면 / 타이틀 / 종료 안내
    if (gameState === 'boot') return updateBoot();
    if (gameState === 'title') return updateTitle();
    if (gameState === 'exit') return updateExitScreen();
    if (gameState === 'credits') return updateCredits();

    // 대화 UI가 떠 있으면 그것만 처리
    if (popup.active) return (stopWalking(), updatePopup());
    if (choice.active) return (stopWalking(), updateChoice());
    if (dialog.active) return (stopWalking(), updateDialog());

    // 글자 입력 중이면 아무것도 안 함 (입력은 숨은 input 칸이 받음)
    if (textInput.active) return stopWalking();

    // 컷신 자동 이동
    if (autoWalk.player || autoWalk.follower) return updateAutoWalk();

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
            if (hitBarrier(player.y + vy)) break;
            if (!canMoveTo(player.x + vx, player.y + vy)) break;
            player.x += vx;
            player.y += vy;
            recordPlayerStep(); // 1px마다 발자국 기록
        }
    }

    const moved = player.x !== prevX || player.y !== prevY;
    player.moving = moved;
    follower.moving = false;

    if (moved && !follower.detached) {
        // 기록의 맨 앞 = 정확히 followGap 픽셀 전 모나 위치
        const target = playerHistory[0];
        follower.moving = follower.x !== target.x || follower.y !== target.y;
        follower.x = target.x;
        follower.y = target.y;
        follower.direction = target.direction;
    } else if (!follower.detached) {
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
    textLeft: 98, // 일러스트가 없을 때 (나레이션, NPC) 글자 시작 x
    textRight: 680, // 글자가 넘지 않을 오른쪽 끝
    nameY: 584, // 이름표 높이
    textY: 642, // 대사 첫 줄 높이 (이름표 없으면 nameY부터 시작)
    lineHeight: 36,
    arrowY: 728, // ▼ 높이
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
        drawNameTag(line.name, left, TEXTBOX.nameY);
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
        ctx.font = gfont(14);
        ctx.fillText('▼', canvas.width / 2, y + h - 20);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
}

// 글자 입력 창 (대사창 모양 + 입력한 글자 + 깜빡이는 커서)
function drawTextInput() {
    if (!textInput.active || !textboxImg.complete) return;

    ctx.drawImage(textboxImg, TEXTBOX.x, TEXTBOX.y, TEXTBOX.w, TEXTBOX.h);
    const left = TEXTBOX.textLeft;
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#aaaaaa';
    ctx.font = FONT_TEXT;
    ctx.fillText(textInput.prompt, left, TEXTBOX.nameY);

    ctx.fillStyle = '#ffffff';
    const typed = '> ' + answerInput.value;
    ctx.fillText(typed, left, TEXTBOX.textY + 4);
    if (blinkOn()) {
        const w = ctx.measureText(typed).width;
        ctx.fillRect(left + w + 3, TEXTBOX.textY + 4, 12, 26);
    }
    ctx.fillStyle = '#888888';
    ctx.font = gfont(16);
    ctx.fillText('Enter ↵', TEXTBOX.textRight - 70, TEXTBOX.arrowY);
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

// =====================================================
// 첫 화면 → 타이틀 화면
// =====================================================
// 위치는 피그마 768 x 768 프레임에서 잰 값
const TITLE_UI = {
    background: 'assets/maintitle/maintitle.jpg', // 384x384 → 2배로 그림
    optionBox: { src: 'assets/maintitle/title_option.png', x: 177, y: 346, w: 414, h: 418 },
    // 게임 제목 자리 (피그마의 파란 상자)
    // 제목 그림이 생기면 logo에 경로를 넣으면 이 상자 안에 그림이 들어가요. 없으면 글자로 표시
    titleArea: { x: 86, y: 105, w: 596, h: 196 },
    logo: null, // 예: 'assets/maintitle/title_logo.png'
    // palette 폰트에는 ' 대신 ‘ 가 들어 있어서 ‘ 로 적음
    titleText: 'Mona‘s PalettE', // 마지막 E는 대문자 (장식이 들어간 글자)
    titleFont: 'MP Palette',
    titleColor: '#c4c4c4', // 글자 색 (회색)
    titleOutline: '#4a4a4a', // 테두리 색 (짙은 회색), 폰트 1픽셀 두께
    titleMaxScale: 6, // 최대 배율 (폰트 1픽셀 = 화면 6픽셀)
    titleMaxWidth: 736, // 제목이 넘지 않을 최대 너비 (화면 768에서 양옆 16px 여백)
    titleFloat: { amplitude: 6, seconds: 3.2 }, // 둥둥: 위아래 움직임(px), 한 번 오르내리는 시간(초)
    // 메뉴 글자 / 하이라이트 위치
    centerX: 384,
    itemY: [513, 554, 595], // START, OPTION, EXIT 글자 가운데 높이
    highlight: { x: 296, w: 176, h: 34 },
    font: gfont(24),
};

const TITLE_ITEMS = ['START', 'OPTION', 'EXIT'];
const OPTION_ITEMS = [
    { key: 'bgm', label: 'MUSIC' },
    { key: 'voice', label: 'VOICE' },
    { key: 'sfx', label: 'SOUND' },
    { key: 'back', label: 'BACK' },
];
const OPTION_UI = {
    rowY: [490, 528, 566, 612], // 각 줄 가운데 높이
    labelX: 276,
    barX: 360,
    barW: 130,
    font: gfont(18),
    // 옵션 화면의 하이라이트 / 클릭 범위 (슬라이더가 길어서 메뉴보다 넓게)
    highlight: { x: 266, w: 236, h: 32 },
};

const titleMenu = {
    mode: 'menu', // 'menu' | 'options'
    index: 0,
    dragging: null, // 마우스로 끌고 있는 슬라이더 key
    busy: false, // START 연출 중
};

const titleBgImg = getImage(TITLE_UI.background);
const titleBoxImg = getImage(TITLE_UI.optionBox.src);
const titleLogoImg = TITLE_UI.logo ? getImage(TITLE_UI.logo) : null;

// ---------- 첫 화면: Press any key ----------
function anyInputPressed() {
    return pressed.size > 0 || mouse.clicked;
}

async function bootToTitle() {
    titleMenu.busy = true;
    gameState = 'title';
    titleMenu.mode = 'menu';
    titleMenu.index = 0;
    fadeAlpha = 1;
    playBgm('maintitle', 1500);
    await fadeTo(0, 0.03);
    titleMenu.busy = false;
}

function updateBoot() {
    if (anyInputPressed() && fadeAlpha === 0) bootToTitle();
}

function drawBoot() {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // 천천히 숨쉬듯 깜빡
    const a = 0.55 + 0.45 * Math.sin(performance.now() / 600);
    ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
    ctx.font = FONT_UI;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Press any key to start', canvas.width / 2, canvas.height / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
}

// ---------- 타이틀 메뉴 ----------
function menuItemAt(x, y, rowYs, h = TITLE_UI.highlight) {
    for (let i = 0; i < rowYs.length; i++) {
        if (x >= h.x && x <= h.x + h.w && Math.abs(y - rowYs[i]) <= h.h / 2) return i;
    }
    return -1;
}

function moveMenu(delta, count) {
    titleMenu.index = (titleMenu.index + delta + count) % count;
    playSfx('choose');
}

function updateTitle() {
    if (titleMenu.busy || fadeAlpha > 0) return;
    if (titleMenu.mode === 'options') return updateOptions();

    // 마우스를 올리면 선택, 클릭하면 실행
    const hover = menuItemAt(mouse.x, mouse.y, TITLE_UI.itemY);
    if (mouse.moved && hover !== -1 && hover !== titleMenu.index) {
        titleMenu.index = hover;
        playSfx('choose');
    }
    if (upPressed()) moveMenu(-1, TITLE_ITEMS.length);
    if (downPressed()) moveMenu(1, TITLE_ITEMS.length);

    const clickedItem = mouse.clicked ? menuItemAt(mouse.x, mouse.y, TITLE_UI.itemY) : -1;
    if (!confirmPressed() && clickedItem === -1) return;
    if (clickedItem !== -1) titleMenu.index = clickedItem;

    playSfx('click');
    const item = TITLE_ITEMS[titleMenu.index];
    if (item === 'START') {
        titleMenu.busy = true;
        startNewGame().finally(() => (titleMenu.busy = false));
    } else if (item === 'OPTION') {
        titleMenu.mode = 'options';
        titleMenu.index = 0;
    } else if (item === 'EXIT') {
        exitGame();
    }
}

// ---------- 옵션 (볼륨 슬라이더) ----------
function sliderValueAt(x) {
    return Math.max(0, Math.min(1, (x - OPTION_UI.barX) / OPTION_UI.barW));
}

function setVolume(key, value) {
    userVolume[key] = Math.round(value * 100) / 100;
    if (key === 'bgm') applyBgmVolume();
    saveUserVolume();
}

// 볼륨을 바꿨을 때 들려주는 미리듣기 소리
let lastPreview = 0;
function previewVolume(key) {
    const now = performance.now();
    if (now - lastPreview < 120) return;
    lastPreview = now;
    if (key === 'voice') playVoice('mono', VOICES.MonO?.pitch ?? 1, VOICES.MonO?.volume ?? 1);
    if (key === 'sfx') playSfx('choose');
}

function updateOptions() {
    const rows = OPTION_UI.rowY;

    // 마우스: 슬라이더를 누르고 끌면 조절, BACK 클릭하면 돌아감
    if (mouse.clicked) {
        const row = menuItemAt(mouse.x, mouse.y, rows, OPTION_UI.highlight);
        if (row !== -1) {
            titleMenu.index = row;
            const item = OPTION_ITEMS[row];
            if (item.key === 'back') {
                playSfx('click');
                titleMenu.mode = 'menu';
                titleMenu.index = 1;
                return;
            }
            titleMenu.dragging = item.key;
        }
    }
    if (!mouse.down) titleMenu.dragging = null;
    if (titleMenu.dragging && (mouse.moved || mouse.clicked)) {
        setVolume(titleMenu.dragging, sliderValueAt(mouse.x));
        previewVolume(titleMenu.dragging);
    }
    if (mouse.moved && !mouse.down) {
        const hover = menuItemAt(mouse.x, mouse.y, rows, OPTION_UI.highlight);
        if (hover !== -1 && hover !== titleMenu.index) {
            titleMenu.index = hover;
            playSfx('choose');
        }
    }

    // 키보드: 위/아래로 줄 이동, 좌/우로 10%씩 조절
    if (upPressed()) moveMenu(-1, OPTION_ITEMS.length);
    if (downPressed()) moveMenu(1, OPTION_ITEMS.length);
    const item = OPTION_ITEMS[titleMenu.index];
    const left = pressed.has('ArrowLeft') || pressed.has('KeyA');
    const right = pressed.has('ArrowRight') || pressed.has('KeyD');
    if (item.key !== 'back' && (left || right)) {
        setVolume(item.key, Math.max(0, Math.min(1, userVolume[item.key] + (right ? 0.1 : -0.1))));
        previewVolume(item.key);
    }

    const back =
        pressed.has('Escape') || pressed.has('KeyX') || (item.key === 'back' && confirmPressed());
    if (back) {
        playSfx('click');
        titleMenu.mode = 'menu';
        titleMenu.index = 1;
    }
}

// ---------- 종료 ----------
// 브라우저는 사용자가 직접 연 탭을 스크립트로 닫지 못하게 막아 둬서,
// 닫기에 실패하면 "이제 창을 닫아도 돼요" 안내를 보여줌
async function exitGame() {
    titleMenu.busy = true;
    stopBgm(800);
    await fadeTo(1);
    window.close();
    await wait(300);
    gameState = 'exit';
    await fadeTo(0);
    titleMenu.busy = false;
}

function updateExitScreen() {
    // 아무 키나 누르면 다시 타이틀로
    if (anyInputPressed() && fadeAlpha === 0) bootToTitle();
}

function drawExitScreen() {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = FONT_UI;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Thank you for playing!', canvas.width / 2, canvas.height / 2 - 20);
    ctx.fillStyle = '#888888';
    ctx.font = gfont(16);
    ctx.fillText('You can close this tab now.', canvas.width / 2, canvas.height / 2 + 20);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
}

// ---------- 타이틀 그리기 ----------
// 선택된 줄: 반투명 흰색 막대가 깜빡깜빡
function drawHighlight(y, h = TITLE_UI.highlight) {
    const a = 0.28 + 0.14 * Math.sin(performance.now() / 180);
    ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
    ctx.fillRect(h.x, Math.round(y - h.h / 2), h.w, h.h);
}

// 제목 글자: palette 도트 폰트를 20px(폰트 1픽셀 = 1픽셀)로 그린 뒤
// 흐린 가장자리를 없애고 정수배로 키워서 선명하게 그림 (그 외 효과 없음)
let titleTextCache = null;

function getTitleTextImage() {
    const family = TITLE_UI.titleFont;
    if (!document.fonts.check(`20px "${family}"`)) return null;
    if (titleTextCache) return titleTextCache;

    const c = document.createElement('canvas');
    const cctx = c.getContext('2d');
    const font = `20px "${family}", ${GENERAL_FONT}`;
    const pad = 3; // 테두리가 들어갈 여백
    cctx.font = font;
    c.width = Math.ceil(cctx.measureText(TITLE_UI.titleText).width) + pad * 2;
    c.height = 34;
    cctx.font = font;
    cctx.textBaseline = 'middle';
    cctx.fillStyle = '#ffffff';
    cctx.fillText(TITLE_UI.titleText, pad, 17);

    // 1) 글자 픽셀만 남기기 (흐린 가장자리 제거)
    const W = c.width;
    const H = c.height;
    const src = cctx.getImageData(0, 0, W, H).data;
    const ink = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) ink[i] = src[i * 4 + 3] >= 110 ? 1 : 0;

    // 2) 글자 둘레 1픽셀 = 테두리, 글자 = 회색으로 칠하기
    const hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
    const fill = hex(TITLE_UI.titleColor);
    const line = hex(TITLE_UI.titleOutline);
    const out = cctx.createImageData(W, H);
    const d = out.data;
    let top = H;
    let bottom = 0;
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const i = y * W + x;
            let color = null;
            if (ink[i]) {
                color = fill;
            } else {
                for (let dy = -1; dy <= 1 && !color; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const nx = x + dx;
                        const ny = y + dy;
                        if (nx >= 0 && ny >= 0 && nx < W && ny < H && ink[ny * W + nx]) {
                            color = line;
                            break;
                        }
                    }
                }
            }
            if (!color) continue;
            d[i * 4] = color[0];
            d[i * 4 + 1] = color[1];
            d[i * 4 + 2] = color[2];
            d[i * 4 + 3] = 255;
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
        }
    }
    cctx.clearRect(0, 0, W, H);
    cctx.putImageData(out, 0, 0);
    titleTextCache = { canvas: c, top, bottom };
    return titleTextCache;
}

function drawTitleText() {
    const t = TITLE_UI.titleArea;
    if (titleLogoImg && titleLogoImg.complete && titleLogoImg.naturalWidth) {
        ctx.drawImage(titleLogoImg, t.x, t.y, t.w, t.h);
        return;
    }
    const text = getTitleTextImage();
    if (!text) return; // 폰트를 불러오는 중

    // 화면 너비(titleMaxWidth) 안에 들어가는 가장 큰 배율
    // (정수가 아니라서 일부 픽셀이 1px 두꺼워질 수 있지만, 흐려지지는 않음)
    const c = text.canvas;
    const scale = Math.max(1, Math.min(TITLE_UI.titleMaxScale, TITLE_UI.titleMaxWidth / c.width));
    const w = Math.round(c.width * scale);
    const x = Math.round((canvas.width - w) / 2);

    // 둥둥: 천천히 위아래로 (정수 픽셀로 움직여서 글자가 흐려지지 않게)
    const f = TITLE_UI.titleFloat;
    const wave = Math.sin((performance.now() / 1000 / f.seconds) * Math.PI * 2);
    const floatY = Math.round(wave * f.amplitude);

    // 글자 부분이 파란 상자 세로 가운데에 오게
    const y = Math.round(t.y + t.h / 2 - ((text.top + text.bottom + 1) / 2) * scale) + floatY;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, x, y, w, Math.round(c.height * scale));
}

function drawTitle() {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (titleBgImg.complete && titleBgImg.naturalWidth) {
        ctx.drawImage(titleBgImg, 0, 0, canvas.width, canvas.height);
    }
    drawTitleText();

    const box = TITLE_UI.optionBox;
    if (titleBoxImg.complete && titleBoxImg.naturalWidth) {
        ctx.drawImage(titleBoxImg, box.x, box.y, box.w, box.h);
    }

    ctx.textBaseline = 'middle';
    if (titleMenu.mode === 'menu') {
        drawHighlight(TITLE_UI.itemY[titleMenu.index]);
        ctx.font = TITLE_UI.font;
        ctx.textAlign = 'center';
        TITLE_ITEMS.forEach((label, i) => {
            ctx.fillStyle = '#ffffff';
            ctx.fillText(label, TITLE_UI.centerX, TITLE_UI.itemY[i] + 1);
        });
    } else {
        drawHighlight(OPTION_UI.rowY[titleMenu.index], OPTION_UI.highlight);
        ctx.font = OPTION_UI.font;
        OPTION_ITEMS.forEach((item, i) => {
            const y = OPTION_UI.rowY[i] + 1;
            ctx.fillStyle = '#ffffff';
            if (item.key === 'back') {
                ctx.textAlign = 'center';
                ctx.fillText(item.label, TITLE_UI.centerX, y);
                return;
            }
            ctx.textAlign = 'left';
            ctx.fillText(item.label, OPTION_UI.labelX, y);
            // 슬라이더: 회색 줄 + 채워진 흰 줄 + 손잡이
            const v = userVolume[item.key];
            ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.fillRect(OPTION_UI.barX, y - 2, OPTION_UI.barW, 4);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(OPTION_UI.barX, y - 2, OPTION_UI.barW * v, 4);
            ctx.fillRect(Math.round(OPTION_UI.barX + OPTION_UI.barW * v - 4), y - 8, 8, 16);
        });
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
// =====================================================
// 카메라
// =====================================================
// 평소에는 플레이어를 따라가고, cameraOverride가 있으면 그 위치를 봄 (컷신용)
let cameraOverride = null; // { x, y } = 화면 왼쪽 위가 볼 맵 좌표

function clampCamera(camX, camY) {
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
    return { x: camX, y: camY };
}

function getCamera() {
    if (cameraOverride) return clampCamera(cameraOverride.x, cameraOverride.y);
    // 플레이어를 화면 가운데에 두되, 맵 밖은 안 보이게 고정
    return clampCamera(
        player.x + TILE_SIZE / 2 - VIEW_WIDTH / 2,
        player.y + TILE_SIZE / 2 - VIEW_HEIGHT / 2
    );
}

// 카메라를 맵의 targetY 높이까지 천천히 이동 (duration ms 동안)
function panCamera(targetY, duration = 3000) {
    const start = getCamera();
    const end = clampCamera(start.x, targetY);
    cameraOverride = { x: start.x, y: start.y };
    return new Promise((resolve) => {
        const t0 = performance.now();
        const timer = setInterval(() => {
            const t = Math.min(1, (performance.now() - t0) / duration);
            const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // 부드럽게 출발·정지
            if (cameraOverride) cameraOverride.y = start.y + (end.y - start.y) * ease;
            if (t >= 1) {
                clearInterval(timer);
                resolve();
            }
        }, 16);
    });
}

// 카메라를 다시 플레이어 따라가기로
function releaseCamera() {
    cameraOverride = null;
}

function drawWorld() {
    ctx.save();
    ctx.scale(ZOOM, ZOOM);

    const cam = getCamera();
    ctx.translate(-Math.floor(cam.x), -Math.floor(cam.y));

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
    const renderList = [{ img: getPlayerImg(), entity: player }];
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

    if (gameState === 'boot') {
        drawBoot();
    } else if (gameState === 'title') {
        drawTitle();
    } else if (gameState === 'exit') {
        drawExitScreen();
    } else if (gameState === 'credits') {
        drawCredits();
    } else {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (!blackScreen && maskReady && currentMapImg) drawWorld();

        if (!blackScreen && maskReady && currentMapImg) drawPalette();
        drawPopup();
        drawDialog();
        drawChoice();
        drawTextInput();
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
        mouse.clicked = false;
        mouse.moved = false;
        accumulator -= STEP;
    }

    draw();
    updateBgmLoop();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
