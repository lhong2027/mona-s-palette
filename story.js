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
//
// 연출 (call 안에서 사용)
//   blackout()               → 화면을 검게, 검은 화면 위에 대사창만 (나레이션용)
//   getPaint('red')          → 대사창 닫고 오른쪽 위 팔레트에 물감 채우기
//   changePaintStage('red')  → 페이드되면서 맵·일러스트가 그 색 단계로 바뀜
//   goToTitle()              → 타이틀 화면으로
//
// 게임 흐름 함수(startNewGame, goToTitle 등)는 game.js에 있어요.

// 대화창에 일러스트가 나오는 캐릭터 (위치는 피그마 768 x 768 프레임에서 잰 값)
//   portrait: 물감 단계(flags.paint = 'bw' / 'red' / 'blue' / 'color')에 따라 그림 파일이 바뀜
//   crop:     원본 그림에서 잘라 쓸 영역 (원본 픽셀 기준) → 피그마에서 잘라낸 부분과 같음
//   x, y, w, h: 화면에 그릴 위치와 크기 (피그마 오른쪽 패널의 X, Y, W, H)
//   textX:    이 캐릭터가 말할 때 이름·대사가 시작되는 x (일러스트 바로 오른쪽)
const SPEAKERS = {
    Mona: {
        portrait: (paint) => `assets/character_standing/mona/mona_${paint}.png`,
        crop: { x: 383, y: 69.9, w: 311.3, h: 569.9 },
        x: 0,
        y: 303,
        w: 254,
        h: 465,
        textX: 236,
    },
    Mono: {
        portrait: (paint) => `assets/character_standing/mono/mono_${paint}.png`,
        crop: { x: 232.8, y: 0, w: 227.5, h: 389.4 },
        x: 0,
        y: 400,
        w: 215,
        h: 368,
        textX: 206,
    },
};

const SCRIPTS = {
    // ---------------------------------------------
    // 오프닝 (검은 화면에 대사창만)
    // ---------------------------------------------
    intro: [
        '*Once upon a time …',
        '*There was a village.',
        '*And a big storm came across the village.. and the flood overcame the “Castle of Pigment” as well.',
        '*The “Castle of Paint” held the 3 main colors that kept the village colorful….',
        '*And now its all lost!',
        '*The whole village became depressed… and so did two little friends….',
    ],

    // ---------------------------------------------
    // 1. Village (Starting Point)
    // ---------------------------------------------
    tutorial: [{ popup: ['Press arrow keys to move', 'Use Z / space / enter to interact'] }],

    meetMono: [
        'Mono: Hey There!',
        '*……',
        'Mono: Yeah, you!',
        'Mono: NIce to meet you! I’m Mono, and this is Mona.',
        'Mona: ……',
        'Mono: Nah don’t worry, she’s not very talkative.',
        'Mono: Anyway, I’m sure you’ve heard about what\'s going on.',
        'Mono: The village is going crazy… it’s already been months now.',
        'Mona: ……..',
        'Mono: Everyone is depressed…and sad.',
        'Mono: And people can’t do anything!',
        'Mono: So as Mona.',
        'Mona: ….',
        'Mono: Mona is a painter,',
        'Mono: and said she can’t distinguish the color hues anymore,',
        'Mono: So it’s difficult for her to paint. She was really sad the other day.',
        'Mona: .....',
        'Mono: That’s why Mona and I decided to try to gain back the colors.',
        'Mono: It seems like we gotta try heading to the “Castle of Pigment.”',
        'Mono: Wanna join us?',
        {
            choice: [
                {
                    text: 'YES',
                    then: [
                        'Mono: Ok! Come along then ~',
                        'Mono: We go straight up the village and the castle will show up.',
                        'Mona: …….',
                        { call: () => (flags.joined = true) },
                    ],
                },
                {
                    text: 'NO',
                    then: ['Mono: Whaaattt? K bye then.', { call: () => goToTitle() }],
                },
            ],
        },
    ],

    // ---------------------------------------------
    // 마을 주민
    // ---------------------------------------------
    npc1: ['NPC1: Noooo….. my favorite green shirt…'],

    npc2: [
        'NPC2: I can’t figure out which bottle is ketchup or mustard..!!',
        'NPC2: I shouldn’t have taken the label off…..',
        'Mono: Aw man.. that’s terrible.',
        'Mono: As an absolute ketchup person, this is horrifying.',
        'Mono: My favorite food in the world is ketchup!!',
        'Mona: …..',
        'Mono: Mona’s favorite is mayonnaise by the way.',
        'Mona: ………',
    ],

    npc3: [
        'NPC3: Im so…..depressed… I haven’t ate for 2 hours already.',
        'NPC3: Oh my gosh I gotta go eat.',
    ],

    // ---------------------------------------------
    // 2. Entrance 2 (성 앞)
    // ---------------------------------------------
    castleSign: [
        'Mono: Hm? What’s this?',
        '*The castle owner is currently gone for a vacation and won\'t come back for a year.',
        'Mono: What an irresponsible being…',
        'Mona: ……..',
    ],

    // ---------------------------------------------
    // 3. Castle (들어가자마자, 처음 한 번만)
    // ---------------------------------------------
    castleArrive: ['Mono: Whoa, what is this place?'],

    // room1을 깨기 전에 room2 / room3 문으로 들어가려고 할 때
    doorLocked: ['Mono: Hmm.. I feel like we should look somewhere else first.'],

    // 이미 깬 방 문으로 다시 들어가려고 할 때
    roomAlreadyDone: ['Mono: We\'ve already looked in there!', 'Mono: Let\'s get going, I\'m hungry!'],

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
        'Apple Tree: Hello, children.….',
        'Mono: Hi',
        'Mona: …..',
        'Apple Tree: Welcome, to the garden of cherries..',
        'Mono: What? Obviously, you’re an apple.',
        'Mono: Why is it the garden of cherries?',
        'Apple Tree: shhh…..the castle owner mistook my apples for a very big cherry…',
        'Mono: …...',
        'Mona: ……',
        'Apple Tree: Anyways…do you want an apple?',
        'Mono: Oh sure thing! I was getting hungry.',
        'Mono: Thanks, I’ll eat it later.',
        'Mona: …..',
        'Apple Tree: Now… I know why you are here…',
        'Apple Tree: But to get what you want… you must answer my question.',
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
        'Apple Tree: Well, well….correct.',
        'Apple Tree: You can have this as a prize.',
        '*Something fell from the tree.',
        'Mono: It’s a tube of red paint!',
        'Mono: Let’s try adding it to the palette!',
        { call: () => (flags.room1Cleared = true) },
        { call: () => getPaint('red') }, // 대사창 닫힘 → 팔레트에 빨강 채워짐
        { call: () => changePaintStage('red') }, // 페이드 → room1_red + 일러스트 _red
        'Mono: Yayyy! Mona’s scarf color is coming back!',
        'Mona: ……',
        'Mono: Hm? Me? Not yet for me I guess..',
        'Mono: Well, I’m not that great with red colors anyway, right?',
        'Mono: Let’s go find the next paint tube!',
    ],

    // 오답 → 독사과 엔딩 → 타이틀로
    appleTreeWrong: [
        "Apple Tree: Oh well well, I'm surprised...",
        'Apple Tree: Here take another apple.',
        'Mono: Whoa, two apples! Hey Mona, you can have one.',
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
    room2Arrive: ['Mono: This place is gloomy…', 'Mona: …..'],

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
        'Well: …..',
        'Well: ……it feels..so dry…..',
        '*Why did the well love the blue ivy?',
        {
            choice: [
                { text: 'The ivy covered the old stones of the well.', then: [{ run: 'wellWrong' }] },
                { text: 'The ivy gave the well a piece of the sky.', then: [{ run: 'wellCorrect' }] }, // 정답
                { text: 'The ivy promised to take the well under the sky someday.', then: [{ run: 'wellWrong' }] },
                { text: 'I’m not ready to answer.', then: [] }, // 그냥 대화 종료
            ],
        },
    ],

    // 오답 (대본에 없어서 임시: 우물이 대답하지 않고 끝남 → 다시 도전 가능)
    wellWrong: ['Well: …………'],

    wellCorrect: [
        'Well: ……..',
        'Well: …………you’re..right..',
        '*Something spat out of the well.',
        'Mona: ……',
        'Mono: …oh! a paint tube!',
        'Mono: This one is blue. Let’s add it to the palette!',
        { call: () => (flags.room2Cleared = true) },
        { call: () => getPaint('blue') }, // 대사창 닫힘 → 팔레트에 파랑 채워짐
        { call: () => changePaintStage('blue') }, // 페이드 → room2_blue + 일러스트 _blue
        'Mono: Ah! It\'s so refreshing to see blue hues!!',
        'Mono: Hey, don’t look at me like that. I know I still didn’t get any color.',
        'Mono: But who knows! For sure my turn will come once we get the last color.',
        'Mona: …….',
        "Mono: Let's move on now!",
    ],
};
