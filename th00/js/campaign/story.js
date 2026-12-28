// Cast, stage metadata and dialogue for 「东方星蚀夜 ～ Frozen Astral Orrery」.

export const CAST = {
    cirno: { name: '琪露诺', color: '#8fdcff', side: 'left' },
    daiyousei: { name: '大妖精', color: '#9ef09a', side: 'left' },
    ruri: { name: '星萤 露璃', title: '拾星的宵暗妖精', color: '#9fb6ff', side: 'right' },
    ruriko: { name: '宵镜 琉璃子', title: '万华镜的付丧神', color: '#e0b3ff', side: 'right' },
    souma: { name: '刻轮 苍真', title: '浑天仪的机关人偶', color: '#ffd38a', side: 'right' },
    akane: { name: '天织 茜', title: '织星的天女', color: '#ff9aa8', side: 'right' },
    yura: { name: '蚀星 幽罗', title: '黑日的守门人', color: '#c9a2ff', side: 'right' },
    sorane: { name: '星御 穹音', title: '司掌天球谐律之神', color: '#ffe39a', side: 'right' }
};

export const STAGE_INFO = {
    1: { label: 'Stage I', title: '雾之湖・逆星之夜', sub: 'Stars beneath the Misty Lake', stage: 'stage1', boss: 'boss1', bossId: 'ruri' },
    2: { label: 'Stage II', title: '魔法森林的七色天窗', sub: 'Prism Canopy over the Forest of Magic', stage: 'stage2', boss: 'boss2', bossId: 'ruriko' },
    3: { label: 'Stage III', title: '观星之塔', sub: 'The Tower that Counts the Stars', stage: 'stage3', boss: 'boss3', bossId: 'souma' },
    4: { label: 'Stage IV', title: '云海之上的鹊桥', sub: 'A Magpie Bridge above the Sea of Clouds', stage: 'stage4', boss: 'boss4', bossId: 'akane' },
    5: { label: 'Stage V', title: '星界・日蚀回廊', sub: 'Corridor of the Black Sun', stage: 'stage5', boss: 'boss5', bossId: 'yura' },
    6: { label: 'Stage VI', title: '天球星殿', sub: 'Palace of the Celestial Sphere', stage: 'stage6', boss: 'boss6', bossId: 'sorane' }
};

// line: { who, text, mood? ('normal' | 'happy' | 'upset'), enter? }
// Lines whose speaker is not on the team are skipped automatically.
export const DIALOGUE = {
    1: {
        pre: [
            { who: 'cirno', mood: 'happy', text: '哇，湖里全是星星！今晚的雾之湖亮得像白天一样！' },
            { who: 'daiyousei', text: '琪露诺酱……那不是倒影哦。星星是真的掉进湖里了。' },
            { who: 'cirno', text: '掉下来的星星？那不就是没人要的星星嘛。捡回去冻成冰棍！' },
            { who: 'ruri', mood: 'happy', enter: true, text: '不行不行～这片湖的落星早就被我预订啦。' },
            { who: 'ruri', text: '一颗一颗装进提灯里，可比萤火虫亮多了哦。' },
            { who: 'cirno', mood: 'upset', text: '先到先得？那就用弹幕决定谁先到！' },
            { who: 'ruri', mood: 'happy', text: '好呀，输的人要帮忙捡一晚上星星～' }
        ],
        post: [
            { who: 'ruri', mood: 'upset', text: '呜……提灯里的星星全被冻住了，一闪都不闪了。' },
            { who: 'daiyousei', text: '星星为什么会掉下来呢？你知道些什么吗？' },
            { who: 'ruri', text: '天上的星座从前天开始就不转了。卡住的星星，偶尔就会松脱掉下来。' },
            { who: 'cirno', mood: 'happy', text: '星星卡住了？那一定是有人在天上偷懒！走，去把它踹动！' }
        ]
    },
    2: {
        pre: [
            { who: 'daiyousei', text: '魔法森林的树梢……怎么变成彩色玻璃一样了？' },
            { who: 'cirno', text: '亮闪闪的，晃得眼睛好花。' },
            { who: 'ruriko', mood: 'happy', enter: true, text: '欢迎光临～这是我用落下来的星光折出来的天窗哦。' },
            { who: 'ruriko', text: '一颗星折成七色，七色再折成四十九色。是不是很漂亮？' },
            { who: 'cirno', text: '漂亮是漂亮，可是太亮了，我都看不清路了！' },
            { who: 'ruriko', mood: 'upset', text: '真没品位。那就让你在万华镜里好好迷一次路吧！' }
        ],
        post: [
            { who: 'ruriko', mood: 'upset', text: '我的镜片上全是霜……这下什么都照不出来了。' },
            { who: 'daiyousei', text: '对不起……不过，星星从哪里来的，你知道吗？' },
            { who: 'ruriko', text: '森林那头新冒出来一座塔。星光全是顺着那座塔漏下来的。' }
        ]
    },
    3: {
        pre: [
            { who: 'cirno', text: '好高的塔！上面那些转来转去的铜圈是什么？' },
            { who: 'souma', enter: true, text: '侵入者两名。识别为……妖精。危险度：低。' },
            { who: 'souma', text: '此处为观星之塔。本机负责校准天球，请勿打扰。' },
            { who: 'daiyousei', text: '校准？可是天上的星星都不转了呀。' },
            { who: 'souma', text: '正确。星辰已被固定于最理想的位置。此为主人的命令。' },
            { who: 'cirno', mood: 'upset', text: '那就把你这堆铜圈也固定住——用冰！' }
        ],
        post: [
            { who: 'souma', mood: 'upset', text: '齿轮……冻结。无法……继续校准……' },
            { who: 'souma', text: '主人在云海之上。若要见她，请先渡过天之川。' }
        ]
    },
    4: {
        pre: [
            { who: 'daiyousei', text: '云海上面，居然架着一座桥……' },
            { who: 'akane', enter: true, text: '这是鹊桥。一年只架一次……可如今星星不动了，它就一直架在这里。' },
            { who: 'cirno', mood: 'happy', text: '那不是挺好嘛，天天都能过桥。' },
            { who: 'akane', mood: 'upset', text: '好吗？等待的日子没了，相会也就不再珍贵了。' },
            { who: 'akane', text: '想过桥的话，就请先穿过我织下的星之经纬吧。' }
        ],
        post: [
            { who: 'akane', mood: 'happy', text: '冰与翠叶织出的花纹……真不错。去吧，桥的那头是黑日的回廊。' }
        ]
    },
    5: {
        pre: [
            { who: 'cirno', mood: 'upset', text: '好黑！前面那个黑漆漆的太阳，在把光往里吸！' },
            { who: 'yura', enter: true, text: '止步。此处是吞没旧星轨的日蚀回廊。' },
            { who: 'daiyousei', text: '我们只是想让星星重新转起来。' },
            { who: 'yura', text: '妖精的微光，连一瞬的蚀都撑不过。' },
            { who: 'cirno', text: '那就让你看看，最强的光是什么颜色！' }
        ],
        post: [
            { who: 'yura', text: '……竟然在蚀中留下了影子。去吧，星御大人在等着变数。' }
        ]
    },
    6: {
        pre: [
            { who: 'sorane', enter: true, text: '哎呀，来的不是巫女，而是两只小妖精呢。' },
            { who: 'cirno', mood: 'upset', text: '就是你把星星钉在天上的吧！' },
            { who: 'sorane', mood: 'happy', text: '钉住？不，我只是在给天球调音。' },
            { who: 'sorane', text: '千年来星辰一直走调。我想让它们停在最完美的和弦上。' },
            { who: 'daiyousei', text: '可是……会动的星空，才是大家抬头时喜欢的星空呀。' },
            { who: 'sorane', text: '那么，就用你们的弹幕，奏出比我更动听的和弦吧。' }
        ],
        post: [
            { who: 'sorane', mood: 'happy', text: '……原来如此。不合拍的音，有时反而最动听。' },
            { who: 'sorane', text: '好吧，星辰还给你们。明晚起，天球会重新转动。' },
            { who: 'cirno', mood: 'happy', text: '赢啦！大酱，我们是拯救了星空的英雄！' },
            { who: 'daiyousei', mood: 'happy', text: '嗯！回去的路上，一起看流星吧。' }
        ]
    }
};

export const ENDING = [
    '第二天夜里，幻想乡的星空重新开始缓缓转动。',
    '雾之湖的落星化作萤火，在水面上闪了一整夜。',
    '琪露诺逢人便说是自己踹动了天球，',
    '大妖精只是在一旁笑着，什么也没有纠正。',
    '',
    'Thank you for playing!'
];
