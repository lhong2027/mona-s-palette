// =====================================================
// 대사 & 스토리 진행 (story.js)
// =====================================================
// 대사 한 줄 쓰는 법
//   '*Once upon a time …'   → 별표(*)로 시작하면 나레이션 (이름표·일러스트 없음)
//   'Mono: Hey There!'       → "이름: 대사" 형식이면 이름표가 붙음
//                               SPEAKERS에 등록된 이름(Mono, Mona)은 일러스트도 같이 나옴
//   'NPC1: Noooo…'           → 등록 안 된 이름은 이름표만 나옴
//
// 대사 말고 할 수 있는 것 (배열 안에 객체로 넣기)
//   { popup: ['줄1', '줄2'] }                      → 화면을 가로지르는 검은 안내 패널
//   { choice: [{ text: 'YES', then: [...] }, ...] } → 선택지. then 안에 이어질 대사/행동
//   { call: () => 함수() }                          → 원하는 코드 실행 (플래그 바꾸기 등)
//   { run: 'scriptName' }                           → 다른 SCRIPTS 이어서 실행
//   { if: () => 조건, then: [...], else: [...] }    → 조건에 따라 다른 대사
//   { sfx: 'pickup' }                               → 효과음 (game.js의 SOUND_FILES 이름)
//
// 연출 (call 안에서 사용)
//   blackout()               → 화면을 검게, 검은 화면 위에 대사창만 (나레이션용)
//   getPaint('red')          → 대사창 닫고 오른쪽 위 팔레트에 물감 채우기
//   changePaintStage('red')  → 페이드되면서 맵·일러스트가 그 색 단계로 바뀜
//   goToTitle()              → 타이틀 화면으로
//   panCamera(y, ms)         → 카메라를 맵의 y 높이까지 천천히 이동
//   walkPlayer([{x}, {y}], 속도)        → 모나 자동 이동 (모노는 따라옴)
//   walkFollowerAlone([{y}], 속도)      → 모노 혼자 자동 이동
//   wait(ms)                 → 잠깐 기다리기
//
// 글자 입력 문제
//   { input: '안내 문구', check: (답) => 맞는지, then: [...], else: [...] }
//
// 게임 흐름 함수(startNewGame, goToTitle 등)는 game.js에 있어요.

// 대화창에 일러스트가 나오는 캐릭터 (위치는 피그마 768 x 768 프레임에서 잰 값)
//   portrait: 물감 단계(flags.paint = 'bw' / 'red' / 'blue' / 'color')에 따라 그림 파일이 바뀜
//   crop:     원본 그림에서 잘라 쓸 영역 (원본 픽셀 기준) → 피그마에서 잘라낸 부분과 같음
//   x, y, w, h: 화면에 그릴 위치와 크기 (피그마 오른쪽 패널의 X, Y, W, H)
//   textX:    이 캐릭터가 말할 때 이름·대사가 시작되는 x (일러스트 바로 오른쪽)
// 캐릭터별 대사 음성 (game.js의 SOUND_FILES 이름)
// 여기에 없는 이름(Villager 등)과 나레이션은 전부 기본 소리 'text'
//   'mona' 처럼 이름만 적거나, { sound, pitch, volume }으로 높이·볼륨까지 조절
//   pitch: 1 = 원래 높이, 1보다 크면 높게 / volume: 1 = 원래 크기, 1보다 작으면 작게
const VOICES = {
    Mona: { sound: 'mona', pitch: 1.19, volume: 0.7 }, // 모노보다 아주 조금 낮은 높이
    MonO: { sound: 'mono', pitch: 1.3, volume: 0.7 }, // 더 높게 (아기 같은 목소리)
    'Apple Tree': 'appletree',
    'The Well': 'well',
    Spirit: 'spirit',
};

const SPEAKERS = {
    Mona: {
        portrait: (paint) => `assets/character_standing/mona/mona_${paint}.png`,
        crop: { x: 383, y: 69.9, w: 311.3, h: 569.9 },
        x: 0,
        y: 303,
        w: 254,
        h: 465,
        textX: 248,
    },
    MonO: {
        portrait: (paint) => `assets/character_standing/mono/mono_${paint}.png`,
        crop: { x: 232.8, y: 0, w: 227.5, h: 389.4 },
        x: 0,
        y: 400,
        w: 215,
        h: 368,
        textX: 218,
    },
};

const SCRIPTS = {
    // ---------------------------------------------
    // 오프닝 (검은 화면에 대사창만)
    // ---------------------------------------------
    intro: [
        '*Once upon a time ...',
        '*There was a village.',
        '*And a big storm came across the village.. as the flood overcame the "Castle of Pigment" as well.',
        '*The "Castle of Pigment" held the 3 main colors that kept the village colorful....',
        '*And now its all lost!',
        '*The whole village became depressed... and so did two little friends....',
    ],

    // ---------------------------------------------
    // 1. Village (Starting Point)
    // ---------------------------------------------
    tutorial: [{ popup: ['Press arrow keys to move', 'Use Z / space / enter to interact'] }],

    meetMono: [
        'MonO: Hey There!',
        '*......',
        'MonO: Yeah, you!',
        "MonO: Nice to meet you! I'm Mono, and this is Mona.",
        'Mona: ......',
        "MonO: Nah don't worry, she's not very talkative.",
        "MonO: Anyway, I'm sure you've heard about what's going on.",
        "MonO: The village is going crazy... it's already been months now.",
        'Mona: ........',
        'MonO: Everyone is depressed...and sad.',
        "MonO: And people can't do anything!",
        'MonO: So as Mona.',
        'Mona: ....',
        "MonO: Mona said she can't distinguish the color hues anymore when she paints",
        "MonO: So it's difficult for her to paint. She was really sad the other day.",
        'Mona: .....',
        "MonO: That's why Mona and I decided to try to gain back the colors.",
        'MonO: It seems like we gotta try heading to the "Castle of Pigment."',
        'MonO: Wanna join us?',
        {
            choice: [
                {
                    text: 'YES',
                    then: [
                        'MonO: Ok! Come along then ~',
                        'MonO: We go straight up the village and the castle will show up.',
                        'Mona: .......',
                        { call: () => (flags.joined = true) },
                    ],
                },
                {
                    text: 'NO',
                    then: ['MonO: Whaaattt? K bye then.', { call: () => goToTitle() }],
                },
            ],
        },
    ],

    // ---------------------------------------------
    // 마을 주민
    // ---------------------------------------------
    npc1: [
        "Villager: I can't figure out which bottle is ketchup or mustard..!!",
        "Villager: I shouldn't have taken the label off.....",
        "MonO: Aw man.. that's terrible.",
        'MonO: As an absolute ketchup person, this is horrifying.',
        'MonO: My favorite food in the world is ketchup!!',
        'Mona: .....',
        "MonO: Mona's favorite is mayonnaise by the way.",
        'Mona: .........',
    ],

    npc2: [
        'Villager: Im so.....depressed... My only photo of my friend...',
        "Villager: It's gone pale.....",
    ],

    npc3: ['Villager: Noooo..... my favorite green shirt...'],

    // ---------------------------------------------
    // 2. Entrance 2 (성 앞)
    // ---------------------------------------------
    castleSign: [
        "MonO: Hm? What's this?",
        "*The castle owner is currently gone for a vacation and won't come back for a year.",
        'MonO: What an irresponsible being...',
        'Mona: ........',
    ],

    // ---------------------------------------------
    // 3. Castle (들어가자마자, 처음 한 번만)
    // ---------------------------------------------
    castleArrive: ['MonO: Whoa, what is this place?'],

    // room3에서 정령과 이야기하기 전에 보석을 지나 위로 가려고 할 때
    spiritFirst: ['MonO: Hm.. should we talk to that thing first?'],

    // room1을 깨기 전에 room2 / room3 문으로 들어가려고 할 때
    doorLocked: ['MonO: Hmm.. I feel like we should look somewhere else first.'],

    // 이미 깬 방 문으로 다시 들어가려고 할 때
    roomAlreadyDone: ["MonO: We've already looked in there!", "MonO: Let's get going, I'm hungry!"],

    // ---------------------------------------------
    // 4. Room 1 (사과나무)
    // ---------------------------------------------
    appleTree: [
        {
            if: () => flags.room1Cleared,
            // 이미 깬 뒤에 다시 말을 걸면 (임시 대사, 원하는 대사로 바꿔주세요)
            then: ['*(The apple tree is rustling quietly.)'],
            else: [{ run: 'appleTreeQuiz' }],
        },
    ],

    appleTreeQuiz: [
        'Apple Tree: Hello, children.....',
        'MonO: Hi',
        'Mona: .....',
        'Apple Tree: Welcome, to the garden of cherries..',
        "MonO: What? Obviously, you're an apple.",
        'MonO: Why is it the garden of cherries?',
        'Apple Tree: Shhh.....the castle owner mistook my apples for a very big cherry...',
        'MonO: ....',
        'Mona: ......',
        'Apple Tree: Anyways...do you want an apple?',
        'MonO: Oh sure thing! I was getting hungry.',
        "MonO: Thanks, I'll eat it later.",
        'Mona: .....',
        'Apple Tree: Now... I know why you are here...',
        'Apple Tree: But to get what you want... you must answer my question.',
        'Apple Tree: Listen carefully.',
        'Apple Tree: There were four-teen apples on my branch. six fell off by the wind, two were eaten by the crow. Then a friendly farmer came along and picked 3 more.',
        'Apple Tree: How many apples are in this room right now, in total?',
        'Apple Tree: Think wisely.',
        {
            choice: [
                { text: '4', then: [{ run: 'appleTreeCorrect' }] }, // 정답 (방금 받은 사과까지)
                { text: '2', then: [{ run: 'appleTreeWrong' }] },
                { text: '3', then: [{ run: 'appleTreeWrong' }] },
            ],
        },
    ],

    // 정답 → 빨간 물감 획득
    appleTreeCorrect: [
        'Apple Tree: Well, well....correct.',
        'Apple Tree: You can have this as a prize.',
        { sfx: 'pickup' }, // 물감 떨어지는 소리
        '*Something fell from the tree.',
        "MonO: It's a tube of red paint!",
        "MonO: Let's try adding it to the palette!",
        { call: () => (flags.room1Cleared = true) },
        { call: () => getPaint('red') }, // 대사창 닫힘 → 팔레트에 빨강 채워짐
        { call: () => changePaintStage('red') }, // 페이드 → room1_red + 일러스트 _red
        "MonO: Yayyy! Mona's scarf color is coming back!",
        'Mona: ......',
        'MonO: Hm? Me? Not much for me I guess..',
        "MonO: Well, I'm not that great with red colors anyway, right?",
        "MonO: Let's go find the next paint tube!",
    ],

    // 오답 → 독사과 엔딩 → 타이틀로
    appleTreeWrong: [
        "Apple Tree: Oh well well, I'm surprised...",
        'Apple Tree: Here take another apple.',
        'MonO: Whoa, two apples! Hey Mona, you can have one.',
        'Mona: ......',
        'Mona: *crunch....*',
        { call: () => blackout() }, // 화면 페이드 아웃 → 검은 화면에 대사창만
        '*Mona fainted right after that. It seems like the apple was poisonous.',
        '*Mono freaked out and brought her to the hospital right away.',
        "*Don't worry, she woke up two days later, and was completely fine.",
        '*Although, it seems like the journey was discontinued......',
        { call: () => goToTitle() },
    ],

    // ---------------------------------------------
    // 5. Room 2 (우물)
    // ---------------------------------------------
    room2Arrive: ['MonO: This place is gloomy...', 'Mona: .....'],

    // 책장: 언제든 다시 읽을 수 있음
    bookshelf: [
        '*A page from an old book is open.',
        '*"Trapped inside a windowless room, a lonely well had never seen the sky.',
        '*One day, a blue ivy grew along the stone above, casting its reflection upon his waters.',
        '*The ivy crept down his stone wall and whispered,',
        "*‘You may be trapped in the dark, yet your waters hold the bluest sky in the world.'",
        '*To the well, that shimmering blue of the ivy was the sky itself—and so he fell in love.',
        '*The ivy drank from the well to live, while the well lived just to hold the ivy\'s blue."',
    ],

    well: [
        {
            if: () => flags.room2Cleared,
            // 이미 깬 뒤에 다시 말을 걸면 (임시 대사, 원하는 대사로 바꿔주세요)
            then: ['*(The well is quietly shimmering.)'],
            else: [{ run: 'wellQuiz' }],
        },
    ],

    wellQuiz: [
        'The Well: .....',
        'The Well: ......it feels..so dry.....',
        '*Why did the well love the blue ivy?',
        {
            choice: [
                {
                    text: 'The ivy covered the old stones of the well.',
                    then: [{ run: 'wellWrong' }],
                },
                {
                    text: 'The ivy gave the well a piece of the sky.',
                    then: [{ run: 'wellCorrect' }],
                }, // 정답
                {
                    text: 'The ivy promised to take the well under the sky someday.',
                    then: [{ run: 'wellWrong' }],
                },
                { text: "I'm not ready to answer.", then: [] }, // 그냥 대화 종료
            ],
        },
    ],

    // 오답 (대본에 없어서 임시: 우물이 대답하지 않고 끝남 → 다시 도전 가능)
    wellWrong: ['The Well: ............'],

    wellCorrect: [
        'The Well: ........',
        "The Well: ............you're..right..",
        { sfx: 'pickup' }, // 물감 튀어나오는 소리
        '*Something spat out of the well.',
        'Mona: ......',
        'MonO: ...oh! a paint tube!',
        "MonO: This one is blue. Let's add it to the palette!",
        { call: () => (flags.room2Cleared = true) },
        { call: () => getPaint('blue') }, // 대사창 닫힘 → 팔레트에 파랑 채워짐
        { call: () => changePaintStage('blue') }, // 페이드 → room2_blue + 일러스트 _blue
        "MonO: Ah! It's so refreshing to see blue hues!!",
        "MonO: Hey, don't look at me like that. I know I still didn't get much any color.",
        'MonO: But who knows! For sure my turn will come once we get the last color.',
        'MonO: Wait till you see what color my fur is!!.',
        'Mona: .......',
        "MonO: Let's move on now!",
    ],

    // ---------------------------------------------
    // 6. Room 3 (보석 - 민들레 정령)
    // ---------------------------------------------
    spirit: [
        "Spirit: Hey! I'm the spirit of dandelions.",
        'Spirit: I know you came to find the last tube of paint.',
        'Spirit: In order to gain it.... you must prove how much you know each other.',
        'MonO: Whaaat?',
        'MonO: So out of blue..',
        'MonO: We just found blue paint by the way.',
        'MonO: Heh.',
        'Mona: ................',
        'Spirit: Uh....Well...',
        "Spirit: I'll ask you, over there.",
        'Spirit: You must answer on your own.....',
        "Spirit: Tell me... what is this chatty cat's favorite food in the whole world?",
        'MonO: What?!',
        'MonO: Oh come on,',
        'MonO: This should be a piece of cake after all the time we spent!',
        {
            // 글자 입력 → Enter. 앞뒤 공백 무시, 대소문자 상관없이 ketchup이면 정답
            input: 'Type in answer.....',
            check: (answer) => answer.trim().toLowerCase() === 'ketchup',
            then: [{ run: 'spiritCorrect' }],
            else: [{ run: 'spiritWrong' }],
        },
    ],

    // 오답 → 집으로 → 타이틀
    spiritWrong: [
        'Spirit: Oh, dear...',
        "Spirit: I don't think you deserve the last hue...",
        'Spirit: I think you should go back home.',
        { call: () => blackout() },
        '*And so everyone went back home without getting the last color...',
        { call: () => goToTitle() },
    ],

    // 정답 → 마지막 물감 → 엔딩
    spiritCorrect: [
        'Spirit: ...',
        'Spirit: Well done!!',
        "MonO: Yay!!!! I knew you'd get it!!",
        'Mona: .....',
        'Spirit: Here is the last tube of paint.....',
        'MonO: Phew! Finally the last one!!',
        "MonO: C'mon, let's add it right away!!",
        'Mona: .....',
        { call: () => (flags.room3Cleared = true) },
        { call: () => getPaint('color') }, // 팔레트에 노랑 → 전부 컬러
        { call: () => changePaintStage('color') }, // 페이드 → room3_color + 일러스트 _color
        { run: 'ending' },
    ],

    // ---------------------------------------------
    // 7. 엔딩 (절벽)
    // ---------------------------------------------
    ending: [
        { call: () => playBgm('end', 2500) }, // 엔딩 브금으로 천천히 바뀜
        { call: () => wait(600) },
        { call: () => panCamera(0, 3500) }, // 화면이 천천히 맨 위(절벽)로
        { call: () => wait(500) },
        {
            // 화면 밖(아래) 길 가운데로 옮겨 둔 뒤 → 가운데로 곧장 걸어 올라옴 (모노는 뒤따라옴)
            call: () => {
                player.x = 328;
                player.y = 420;
                player.direction = 1;
                resetFollowerPosition();
                return walkPlayer([{ y: 210 }], 1.5);
            },
        },
        {
            // 도착하면 모나는 살짝 왼쪽으로, 모노는 모나 옆으로 와서 나란히 섬
            call: () =>
                Promise.all([
                    walkPlayer([{ x: 312 }], 1),
                    walkFollowerAlone([{ x: 344 }, { y: 210 }], 1.5),
                ]),
        },
        { call: () => wait(200) },
        // 절벽 끝에 도착하면 둘 다 뒤돌아 바다를 바라봄 (뒷모습)
        { call: () => ((player.direction = 1), (follower.direction = 1)) },
        { call: () => wait(400) },
        'MonO: Look!!',
        'MonO: The world has now regained color!!',
        'Mona: ..............',
        'MonO: Oh wow! The sky is looking nice, the water....',
        'MonO: Hm? Where is my fur color?',
        'MonO: What do you mean? I was always this shade.',
        "MonO: Ah! I'm soooooooooo hungry.",
        'MonO: I could have 20 plates of omurice. And ofcourse, with tons of ketchup!!!!',
        "MonO: I'm going home RIGHT NOW~~~!!!!!!!!!!!",
        { call: () => walkFollowerAlone([{ y: 480 }], 4) }, // 모노 혼자 재빨리 아래로 → 화면 밖
        { call: () => (follower.active = false) },
        'Mona: .......',
        'Mona: ...........',
        'Mona: .......You can come over too, if you want.',
        "Mona: I'll leave some for you.",
        "MonO: Monaaaa I'm starving!!!!! Hurry!!!!!!!!!!!!",
        'Mona: .....',
        'Mona: ...See you then.',
        { call: () => void walkPlayer([{ y: 480 }], 1.2) }, // 모나도 아래로 걸어감 (기다리지 않고 바로 다음으로)
        { call: () => wait(2500) }, // 모나가 걸어 내려가는 동안
        { call: () => stopBgm(2500) }, // 브금과 화면이 같이 줄어듦
        { call: () => fadeTo(1, 0.01) }, // 약 2.5초 동안 페이드 아웃 (대사 후 총 약 5초)
        { call: () => endingCredits() }, // 엔딩 크레딧 → 모나의 방 초대
    ],

    // ---------------------------------------------
    // 8. 크레딧 후: 모나의 방 (쿠키 맵)
    // ---------------------------------------------
    monaRoomInvite: [
        "*You are invited to Mona's Room",
        '*Would you like to visit?',
        {
            choice: [
                { text: 'YES', then: [{ call: () => enterMonaRoom() }] },
                { text: 'NO', then: [{ call: () => goToTitle() }] },
            ],
        },
    ],

    monaRoomWelcome: [
        "*This is Mona's Room.",
        '*You are welcomed to stay here as long as you want.',
        '*Once you leave the room, you cannot return unless you complete the story again.',
        '*Thank you, and please make yourself comfortable.',
    ],

    // 문을 밟았을 때 (대본에 없어서 추가한 확인 대사)
    leaveMonaRoom: [
        "*Leave Mona's Room?",
        {
            choice: [
                { text: 'YES', then: [{ call: () => goToTitle() }] },
                { text: 'NO', then: [] },
            ],
        },
    ],

    fridge: [
        '*A fridge. There are some juice inside.',
        '*And a note.',
        "*I ate 27 plates of omurice. It's my new highest record. - Mono",
        'Mona: ...why is he putting stuff inside the fridge.',
    ],
    ketchupShelf: ['*This shelf is filled with ketchup.', { run: 'haveSome' }],
    mayoShelf: ['*This shelf is filled with mayonnaise.', { run: 'haveSome' }],

    // 케첩·마요네즈 선반 공통: 먹을지 물어봄
    haveSome: [
        '*Would you like to have some?',
        {
            choice: [
                {
                    text: 'YES',
                    then: [
                        {
                            // 대사창 잠시 닫고 → 팔레트 효과음 → 다시 대사창
                            call: async () => {
                                dialog.line = null;
                                await wait(400);
                                playSfx('palette');
                                await wait(1200);
                            },
                        },
                        '*You feel energized.',
                    ],
                },
                { text: 'NO', then: [] },
            ],
        },
    ],
    monoToys: ["*These are Mono's favorites."],
    monaBed: ['*Someone is snoring.....'],

    diary: [
        '*There is a diary.',
        '*Do you want to open it?',
        {
            choice: [
                { text: 'YES', then: ['Mona: .......', '*Mona is intensely staring at you.'] },
                { text: 'NO', then: [] },
            ],
        },
    ],
};

// =====================================================
// 엔딩 크레딧 글자
// =====================================================
// '# 제목' → 작은 회색 제목 / 그냥 글자 → 이름 / '' → 빈 줄
// 마지막 줄이 화면 가운데에 멈춰요.
const CREDITS_TEXT = [
    '# CAST',
    'Mona',
    'Mono',
    'Apple Tree',
    'The Well',
    'Spirit',
    'Villagers',
    '',
    '',
    '# STORY / PRODUCTION',
    'Me',
    '',
    '',
    '# CHARACTER DESIGN',
    'Me',
    '',
    '',
    '# DEVELOPMENT',
    'Me',
    'Claude',
    '',
    '',
    '# MUSIC',
    'Aerygarden',
    '',
    '',
    '',
    '',
    'And thank you to you.',
];
