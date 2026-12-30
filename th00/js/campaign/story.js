// Cast, stage metadata, 3-route dialogue, True/Bad endings and staff roll
// for 「东方星蚀夜 ～ Frozen Astral Orrery」.

export const CAST = {
    cirno: { name: '琪露诺', title: '湖上的冰精', color: '#8fdcff', side: 'left' },
    daiyousei: { name: '大妖精', title: '雾之湖的翠影', color: '#9ef09a', side: 'left' },
    ruri: { name: '星萤 露璃', title: '拾星的宵暗妖精', color: '#9fb6ff', side: 'right' },
    ruriko: { name: '宵镜 琉璃子', title: '万华镜的付丧神', color: '#e0b3ff', side: 'right' },
    souma: { name: '刻轮 苍真', title: '浑天仪的机关人偶', color: '#ffd38a', side: 'right' },
    akane: { name: '天织 茜', title: '织星的天女', color: '#ff9aa8', side: 'right' },
    yura: { name: '蚀星 幽罗', title: '黑日的守门人', color: '#c9a2ff', side: 'right' },
    sorane: { name: '星御 穹音', title: '司掌天球谐律之神', color: '#ffe39a', side: 'right' }
};

export const STAGE_INFO = {
    1: { label: 'Chapter I', title: '雾之湖・逆星之夜', sub: 'Stars beneath the Misty Lake', stage: 'stage1', boss: 'boss1', bossId: 'ruri' },
    2: { label: 'Chapter II', title: '魔法森林的七色天窗', sub: 'Prism Canopy over the Forest of Magic', stage: 'stage2', boss: 'boss2', bossId: 'ruriko' },
    3: { label: 'Chapter III', title: '观星之塔', sub: 'The Tower that Counts the Stars', stage: 'stage3', boss: 'boss3', bossId: 'souma' },
    4: { label: 'Chapter IV', title: '云海之上的鹊桥', sub: 'A Magpie Bridge above the Sea of Clouds', stage: 'stage4', boss: 'boss4', bossId: 'akane' },
    5: { label: 'Chapter V', title: '星界・日蚀回廊', sub: 'Corridor of the Black Sun', stage: 'stage5', boss: 'boss5', bossId: 'yura' },
    6: { label: 'Chapter VI', title: '天球星殿', sub: 'Palace of the Celestial Sphere', stage: 'stage6', boss: 'boss6', bossId: 'sorane' }
};

export function getRouteId(teamId) {
    if (teamId === 'solo_cirno') return 'cirno';
    if (teamId === 'solo_daiyousei') return 'daiyousei';
    return 'pair';
}

// line: { who, text, mood? ('normal' | 'happy' | 'upset'), enter?, onlyTeam?, ifBad?, ifGood? }
export const DIALOGUE = {
    1: {
        pair: {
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
        cirno: {
            pre: [
                { who: 'cirno', mood: 'happy', text: '哈哈！今晚的雾之湖闪闪发光，简直是为最强妖精铺的星光地毯！' },
                { who: 'ruri', mood: 'happy', enter: true, text: '咦？只有你一只冰精呀。这片湖的落星可都被我先占下来了哦。' },
                { who: 'cirno', mood: 'upset', text: '胡说！雾之湖本来就是我的地盘，掉进湖里的东西全都是我的！' },
                { who: 'ruri', text: '那你可得先问问我这盏提灯同不同意啦～' },
                { who: 'cirno', mood: 'happy', text: '正好拿你练练手，连星星带提灯一起冻成冰雕！' }
            ],
            post: [
                { who: 'ruri', mood: 'upset', text: '好冷好冷！提灯结了一层厚冰，连萤火都要打喷嚏了……' },
                { who: 'cirno', mood: 'happy', text: '哼哼，见识到最强的厉害了吧！说，天上的星星怎么全往下掉？' },
                { who: 'ruri', text: '前天晚上星座突然卡住不动了，松脱的星星就顺着雾气落下来啦。' },
                { who: 'cirno', text: '卡住了？那我飞上去一脚踹开不就得了！等着瞧吧！' }
            ]
        },
        daiyousei: {
            pre: [
                { who: 'daiyousei', text: '雾之湖的水面……全都是落下来的星光。要是星星都掉光了，琪露诺酱明天抬头会失望的吧。' },
                { who: 'ruri', mood: 'happy', enter: true, text: '呀，是湖边那位温柔的大妖精？你也是来捡落星的吗？' },
                { who: 'daiyousei', text: '我想弄清楚星星为什么会掉下来……如果可以的话，想把它们送回天上。' },
                { who: 'ruri', mood: 'upset', text: '诶——好不容易才捡到这么亮的星屑，我可舍不得还回去呢！' },
                { who: 'daiyousei', mood: 'normal', text: '对不起……不过，还是请让我过去吧。' }
            ],
            post: [
                { who: 'ruri', mood: 'upset', text: '呜呀，别看你平时文文静静的，弹幕还真是不留情呢……' },
                { who: 'daiyousei', mood: 'happy', text: '抱歉呀。请问你知道星星是从哪里松脱掉下来的吗？' },
                { who: 'ruri', text: '天上的星座前天起就停转了。魔法森林那边亮得反常，去看看或许会有线索哦。' },
                { who: 'daiyousei', text: '谢谢你。等星空恢复了，我们再一起在湖边看流星吧。' }
            ]
        }
    },
    2: {
        pair: {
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
        cirno: {
            pre: [
                { who: 'cirno', mood: 'upset', text: '哇啊！这片森林亮得像打翻了颜料桶，晃得我都要迷路了！' },
                { who: 'ruriko', mood: 'happy', enter: true, text: '这可不是颜料，是星光在万华镜里折射出的四十九色哦。' },
                { who: 'cirno', text: '四十九色？听起来比九还要麻烦！' },
                { who: 'ruriko', mood: 'upset', text: '把我的杰作说成麻烦……看来得让你在镜子里好好反省一下了！' },
                { who: 'cirno', mood: 'happy', text: '镜子什么的，糊上一层冰霜就全都一样白啦！' }
            ],
            post: [
                { who: 'ruriko', mood: 'upset', text: '啊……我的棱镜全起雾结冰了，色彩全糊成一团……' },
                { who: 'cirno', mood: 'happy', text: '这下清爽多了！快说，把星星卡住的犯人在哪儿？' },
                { who: 'ruriko', text: '往森林深处看那座高塔吧……星光就是从塔顶漏下来的。真是粗暴的小冰精。' }
            ]
        },
        daiyousei: {
            pre: [
                { who: 'daiyousei', mood: 'happy', text: '林间的星光折射成了七种颜色……像夏夜的琉璃一样美呢。' },
                { who: 'ruriko', mood: 'happy', enter: true, text: '哎呀，终于来了位懂欣赏的客人！要不要留下来看看四十九色的星穹？' },
                { who: 'daiyousei', text: '真的很漂亮……可是，星光如果一直被留在这里，森林外面的夜空会变暗的。' },
                { who: 'ruriko', mood: 'upset', text: '真扫兴呀。既然不肯留下来做镜中客，那就试试能不能走出我的万华镜吧！' }
            ],
            post: [
                { who: 'ruriko', mood: 'upset', text: '竟然顺着光线的缝隙穿出来了……你比我想象的更敏锐呢。' },
                { who: 'daiyousei', text: '因为森林里的风会告诉我哪一道光是真实的。请问星光是从哪里涌出来的？' },
                { who: 'ruriko', text: '穿过树海就能看见一座观星之塔。如果真想让夜空恢复，就去那里看看吧。' }
            ]
        }
    },
    3: {
        pair: {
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
        cirno: {
            pre: [
                { who: 'cirno', text: '咔哒咔哒吵死了！这堆大铜圈就是把星星卡住的罪魁祸首吧！' },
                { who: 'souma', enter: true, text: '侵入者一名。识别为……冰之妖精。威胁评估：极低。' },
                { who: 'cirno', mood: 'upset', text: '喂！谁极低了！老娘可是幻想乡最强！' },
                { who: 'souma', text: '更正：噪音分贝极高。即将执行驱离程序，维护星历静止。' },
                { who: 'cirno', mood: 'happy', text: '正合我意！看我把你的齿轮全冻成大冰块！' }
            ],
            post: [
                { who: 'souma', mood: 'upset', text: '警告……冷气渗入主发条。威胁评估修正为……无法估算。' },
                { who: 'cirno', mood: 'happy', text: '哼哼，这下知道谁最强了吧！你的主人躲在塔顶上面吗？' },
                { who: 'souma', text: '否定。主人在云海之上的星殿。请沿着天之川继续上升……' }
            ]
        },
        daiyousei: {
            pre: [
                { who: 'daiyousei', text: '这么多巨大的齿轮和铜环……它们把整片星空的节拍都锁住了。' },
                { who: 'souma', enter: true, text: '侵入者一名。未登记名称之妖精。请立即离开观星之塔。' },
                { who: 'daiyousei', text: '虽然精密得令人惊叹，可没有误差的星空，连四季都不会再来临了呀。' },
                { who: 'souma', text: '四季变化属于轨道偏差。主人的指令是消除一切不协和。开始排除。' },
                { who: 'daiyousei', text: '那么，就请允许我打乱一下你的节拍吧。' }
            ],
            post: [
                { who: 'souma', mood: 'upset', text: '发条失衡……你的回避轨迹，完全不在预设星历之内。' },
                { who: 'daiyousei', text: '因为风和星光，本来就不是按刻度运行的呀。' },
                { who: 'souma', text: '……主人在云海彼端。渡过鹊桥，你就能见到真正的天球。' }
            ]
        }
    },
    4: {
        pair: {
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
        cirno: {
            pre: [
                { who: 'cirno', mood: 'happy', text: '哇哦！云彩上面居然飘着一座挂满灯笼的木桥！' },
                { who: 'akane', enter: true, text: '独自飞到云海之上的小妖精？这座鹊桥可不是用来玩闹的。' },
                { who: 'cirno', text: '我才不是来玩的，我是去把卡住的天球踹动的！' },
                { who: 'akane', mood: 'happy', text: '呵呵，真有干劲呢。既然星星停滞让今宵永不落幕，那就让我试一试你的决心吧。' }
            ],
            post: [
                { who: 'akane', mood: 'happy', text: '居然用冰晶把银河的经纬都切开了……真是干脆利落的孩子。' },
                { who: 'cirno', mood: 'happy', text: '过桥咯！前面那团黑漆漆的东西就是终点吗？' },
                { who: 'akane', text: '那是日蚀回廊。别大意，里面的光可全都会被吞掉哦。' }
            ]
        },
        daiyousei: {
            pre: [
                { who: 'daiyousei', text: '云海之上的灯笼桥……每一盏灯都像在等一个迟迟不来的人。' },
                { who: 'akane', enter: true, text: '……你能听见鹊桥的叹息吗？很少有妖精会注意到这件事。' },
                { who: 'daiyousei', text: '如果今夜永远不会结束，明天也就永远不会到来。那样太寂寞了。' },
                { who: 'akane', mood: 'happy', text: '说得真好。可是，只凭温柔可穿不过黑日的回廊——让我亲手检验一下你的翅膀吧。' }
            ],
            post: [
                { who: 'akane', mood: 'happy', text: '轻盈又坚定……像穿过银河的一缕夜风。你一定能走到星殿。' },
                { who: 'daiyousei', mood: 'happy', text: '谢谢你。等星空重新转动，鹊桥一定会在最值得期待的那一天再次架起。' },
                { who: 'akane', text: '嗯，我会把这一夜织进锦缎里等你们凯旋的。' }
            ]
        }
    },
    5: {
        pair: {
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
        cirno: {
            pre: [
                { who: 'cirno', mood: 'upset', text: '切，好刺眼的黑太阳！连我的冰晶都要被吸过去了！' },
                { who: 'yura', enter: true, text: '孤身闯入日蚀的冰精？连太阳都会在此沉寂，你的寒气又能照亮什么。' },
                { who: 'cirno', mood: 'happy', text: '寒气本来就不是用来照亮的——是用来把你这黑太阳冻住的！' },
                { who: 'yura', text: '狂妄。那就沉入黑日之下最长的影子吧。' }
            ],
            post: [
                { who: 'yura', mood: 'upset', text: '日冕居然结霜了……真是完全不讲道理的寒气。' },
                { who: 'cirno', mood: 'happy', text: '大胜！前面那座亮晶晶的大殿，就是罪魁祸首的老窝吧！' },
                { who: 'yura', text: '星御大人就在殿中。去把你的狂妄带给她看看吧。' }
            ]
        },
        daiyousei: {
            pre: [
                { who: 'daiyousei', text: '连星光都被吞进去了……这里就是黑日的回廊。' },
                { who: 'yura', enter: true, text: '无名的小妖精，为什么独自走到这里？你的同伴不在身边吗？' },
                { who: 'daiyousei', text: '即使一个人，我也想把夜空还给雾之湖。微弱的光，也不该被轻易抹去。' },
                { who: 'yura', text: '既然如此，就证明给我看——微光也能在全蚀之中存续。' }
            ],
            post: [
                { who: 'yura', text: '……在最深的暗影里，反而看得清最细微的翠光。' },
                { who: 'daiyousei', text: '黑暗并不是为了吞噬星星，是为了让星星被看见呀。' },
                { who: 'yura', mood: 'happy', text: '说得不错。去吧，星御大人正在天球星殿候着你。' }
            ]
        }
    },
    6: {
        pair: {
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
                { who: 'sorane', text: '好吧，星辰还给你们。明晚起，天球会重新转动。', ifGood: true },
                { who: 'sorane', text: '嗯……虽然磕磕绊绊的，倒也算勉强合上了拍子。我松手便是。', ifBad: true },
                { who: 'cirno', mood: 'happy', text: '赢啦！大酱，我们是拯救了星空的英雄！' },
                { who: 'daiyousei', mood: 'happy', text: '嗯！而且刚才我们的配合，真是天衣无缝呢。', onlyTeam: 'coop' },
                { who: 'daiyousei', mood: 'happy', text: '嗯！回去的路上，一起看流星吧。' }
            ]
        },
        cirno: {
            pre: [
                { who: 'sorane', enter: true, text: '嗯？天球星殿的访客，竟然只有一只冰之妖精？' },
                { who: 'cirno', mood: 'happy', text: '对付你这种把星星钉死的家伙，我一个人就绰绰有余啦！' },
                { who: 'sorane', mood: 'happy', text: '呵，我是司掌天球谐律的星御穹音。我让群星停在完美的延长记号上，何错之有？' },
                { who: 'cirno', mood: 'upset', text: '延长记号是什么我不懂，反正不转的星星一点也不好玩！' },
                { who: 'sorane', text: '真是有趣的杂音。那就让我听听，你一个人的独奏能响到什么地步吧！' }
            ],
            post: [
                { who: 'sorane', mood: 'upset', text: '天球的谐律……竟然被一记冷气硬生生冻裂了一角……' },
                { who: 'cirno', mood: 'happy', text: '哈哈！这下星星就能重新咕噜噜转起来了吧！' },
                { who: 'sorane', mood: 'happy', text: '败给你了。既然完美的休止已被敲碎，就让群星按你的节奏继续流转吧。', ifGood: true },
                { who: 'sorane', text: '虽然节拍有点歪斜……不过，算你过关好了。', ifBad: true },
                { who: 'cirno', mood: 'happy', text: '回去得赶紧跟大酱炫耀，我一个人把天球踹动啦！' }
            ]
        },
        daiyousei: {
            pre: [
                { who: 'sorane', enter: true, text: '真是意外。穿过黑日走到星殿的，竟是一位连名字都没有的妖精。' },
                { who: 'daiyousei', text: '星御大人……请把转动的夜空还给大家好吗？' },
                { who: 'sorane', text: '我耗费千年才调出这组毫无瑕疵的星辰和弦。让它们继续转动，只会再次走调。' },
                { who: 'daiyousei', text: '可是，正因为没有名字、也没有固定的刻度，抬头仰望流动的星空时才最自由呀。' },
                { who: 'sorane', mood: 'happy', text: '……好美的回答。那就用你的翅膀，替这片静止的星海谱下新的休止吧。' }
            ],
            post: [
                { who: 'sorane', mood: 'happy', text: '原来让乐章活起来的，从来不是凝固的音符，而是音符之间流动的风。' },
                { who: 'sorane', text: '我收回延长记号。今夜过后，群星会重新为你旋转。', ifGood: true },
                { who: 'sorane', text: '虽有些许仓促，但这份心意我收到了。群星归还于你。', ifBad: true },
                { who: 'daiyousei', mood: 'happy', text: '谢谢您，星御大人。雾之湖的夜空，一定会比昨天更温柔的。' }
            ]
        }
    }
};

export function getStageDialogue(stageN, teamId, phase, { isBad = false } = {}) {
    const stageDlg = DIALOGUE[stageN];
    if (!stageDlg) return [];
    const route = getRouteId(teamId);
    const lines = stageDlg[route]?.[phase] || stageDlg.pair?.[phase] || [];
    return lines.filter((line) => {
        if (line.onlyTeam && line.onlyTeam !== teamId) return false;
        if (line.ifBad && !isBad) return false;
        if (line.ifGood && isBad) return false;
        return true;
    });
}

// ---------------------------------------------------------------------------
// True & Bad Endings (3 routes × 2 outcomes)
// ---------------------------------------------------------------------------
export const ENDINGS = {
    pair: {
        true: {
            id: 'pair_true',
            code: 'Ending No.01 — True Ending',
            title: '不合拍的星夜合奏',
            sub: 'A Duet Out of Time',
            scene: 1,
            cg: 'ending_true',
            track: 'ending',
            staffTrack: 'staff',
            staffCg: 'staff_bg',
            unlocksExtra: true,
            pages: [
                {
                    portraits: [{ id: 'cirno', mood: 'happy', side: 'left' }, { id: 'daiyousei', mood: 'happy', side: 'right' }],
                    lines: [
                        '第二天夜里，幻想乡的星空重新开始缓缓转动。',
                        '曾经卡在天球上的星辰化作细碎的流星，',
                        '顺着晚风落进雾之湖，在水面上闪了一整夜。'
                    ]
                },
                {
                    portraits: [{ id: 'cirno', mood: 'happy', side: 'left' }, { id: 'daiyousei', mood: 'normal', side: 'right' }],
                    lines: [
                        '琪露诺站在湖畔的冰块上叉着腰，',
                        '逢人便大声宣布是自己一脚踹动了天球。',
                        '大妖精只是在一旁笑着递上冰镇果子，什么也没有纠正。'
                    ]
                },
                {
                    portraits: [{ id: 'sorane', mood: 'happy', side: 'right' }],
                    lines: [
                        '云海之上的星殿里，星御穹音合上了天球乐谱。',
                        '可她并没有注意到，在乐谱最后一页的背面，',
                        '一个古老的金色记号正悄然亮起——「Da Capo」。'
                    ]
                }
            ]
        },
        bad: {
            id: 'pair_bad',
            code: 'Bad Ending No.01',
            title: '歪斜的北斗七星',
            sub: 'Tilted Dipper over the Lake',
            scene: 1,
            cg: 'ending_bad',
            track: 'ending',
            unlocksExtra: false,
            hint: '提示：尝试不续关（1CC）通关即可解锁 True Ending。',
            pages: [
                {
                    portraits: [{ id: 'cirno', mood: 'upset', side: 'left' }, { id: 'daiyousei', mood: 'upset', side: 'right' }],
                    lines: [
                        '虽然勉强让星御穹音松开了手，',
                        '可匆忙重启的天球转得有些歪歪扭扭。',
                        '第二天晚上，北斗七星居然倒挂在了雾之湖正上方。'
                    ]
                },
                {
                    portraits: [{ id: 'cirno', mood: 'happy', side: 'left' }, { id: 'daiyousei', mood: 'normal', side: 'right' }],
                    lines: [
                        '「这样倒过来看不是更酷嘛！」琪露诺嘴硬地摆着姿势。',
                        '大妖精望着歪斜的银河，轻轻叹了口气：',
                        '「下次……我们一鼓作气，不中途停下来再试试看吧。」'
                    ]
                }
            ]
        }
    },
    cirno: {
        true: {
            id: 'cirno_true',
            code: 'Ending No.02 — True Ending',
            title: '最强冰精的星夜传说',
            sub: 'The Strongest Starlight',
            scene: 1,
            cg: 'ending_true',
            track: 'ending',
            staffTrack: 'staff',
            staffCg: 'staff_bg',
            unlocksExtra: true,
            pages: [
                {
                    portraits: [{ id: 'cirno', mood: 'happy', side: 'left' }],
                    lines: [
                        '静止的天球被最强的冷气敲开了一道清脆的裂纹。',
                        '伴随着冰晶碎裂般的回响，',
                        '凝固了数日的群星重新沿着银河奔涌起来。'
                    ]
                },
                {
                    portraits: [{ id: 'cirno', mood: 'happy', side: 'left' }, { id: 'ruri', mood: 'upset', side: 'right' }],
                    lines: [
                        '雾之湖畔，露璃抱着刚刚解冻的提灯直呼不可思议。',
                        '琪露诺骄傲地把一颗晶莹的落星冻成冰棍高高举起：',
                        '「听好了，以后天上的星星都归老娘罩着！」'
                    ]
                },
                {
                    portraits: [{ id: 'sorane', mood: 'happy', side: 'right' }],
                    lines: [
                        '遥远的星殿里，一道调皮的星光翻回了乐谱第一页。',
                        '被冰精敲响的「Da Capo」记号，',
                        '正在静静等待下一场不按常理出牌的安可。'
                    ]
                }
            ]
        },
        bad: {
            id: 'cirno_bad',
            code: 'Bad Ending No.02',
            title: '冻卡壳的冰雹星云',
            sub: 'A Frozen Detour',
            scene: 1,
            cg: 'ending_bad',
            track: 'ending',
            unlocksExtra: false,
            hint: '提示：尝试不续关（1CC）通关即可解锁 True Ending。',
            pages: [
                {
                    portraits: [{ id: 'cirno', mood: 'upset', side: 'left' }],
                    lines: [
                        '大概是用力过猛的缘故，',
                        '天球不仅没能顺畅转动，反而在半空结出了一层厚冰霜。',
                        '雾之湖下了一整晚亮晶晶的冰雹星屑。'
                    ]
                },
                {
                    portraits: [{ id: 'cirno', mood: 'happy', side: 'left' }],
                    lines: [
                        '「哼，这叫战略性休整！」',
                        '琪露诺搓了搓冻红的双手，抬头瞪着云端：',
                        '「明天一口气冲上去，绝对不许再输一次！」'
                    ]
                }
            ]
        }
    },
    daiyousei: {
        true: {
            id: 'daiyousei_true',
            code: 'Ending No.03 — True Ending',
            title: '无名妖精的流星雨',
            sub: 'Meteor Shower for the Nameless',
            scene: 1,
            cg: 'ending_true',
            track: 'ending',
            staffTrack: 'staff',
            staffCg: 'staff_bg',
            unlocksExtra: true,
            pages: [
                {
                    portraits: [{ id: 'daiyousei', mood: 'happy', side: 'left' }],
                    lines: [
                        '星御穹音收回了延长记号，',
                        '一阵温柔的夜风拂过天球星殿，也拂过了整片幻想乡。',
                        '久违的流星雨静静划过雾之湖的夜空。'
                    ]
                },
                {
                    portraits: [{ id: 'daiyousei', mood: 'happy', side: 'left' }, { id: 'cirno', mood: 'happy', side: 'right' }],
                    lines: [
                        '回到湖边时，琪露诺正仰着头数流星数到第九颗又忘了数。',
                        '大妖精没有提起云海之上的冒险，',
                        '只是悄悄握住她的手，一起看着重新流转的星河。'
                    ]
                },
                {
                    portraits: [{ id: 'akane', mood: 'happy', side: 'right' }],
                    lines: [
                        '而在银河彼端，鹊桥的灯笼轻轻摇曳。',
                        '星谱末尾亮起的「Da Capo」记号，',
                        '正轻声邀约那缕最温柔的夜风再度归来。'
                    ]
                }
            ]
        },
        bad: {
            id: 'daiyousei_bad',
            code: 'Bad Ending No.03',
            title: '湖底遗落的那颗星',
            sub: 'One Star Left Behind',
            scene: 1,
            cg: 'ending_bad',
            track: 'ending',
            unlocksExtra: false,
            hint: '提示：尝试不续关（1CC）通关即可解锁 True Ending。',
            pages: [
                {
                    portraits: [{ id: 'daiyousei', mood: 'upset', side: 'left' }],
                    lines: [
                        '群星总算缓缓恢复了转动，',
                        '可回到雾之湖时，大妖精发现最亮的那颗星仍沉在湖底，',
                        '像是还在等待一曲更完整的合奏。'
                    ]
                },
                {
                    portraits: [{ id: 'daiyousei', mood: 'normal', side: 'left' }],
                    lines: [
                        '她望着湖心里微微闪烁的光点，轻轻点了点头：',
                        '「下一次，一定要一口气走到终点，',
                        '把最后这颗星星也送回夜空才行呢。」'
                    ]
                }
            ]
        }
    }
};

export function getEnding(routeId, isTrue) {
    const bucket = ENDINGS[routeId] || ENDINGS.pair;
    return isTrue ? bucket.true : bucket.bad;
}

// Backwards-compatible default lines
export const ENDING = ENDINGS.pair.true.pages[0].lines;

// ---------------------------------------------------------------------------
// Staff Roll (shown after True Ending)
// ---------------------------------------------------------------------------
export const STAFF_ROLL = [
    { kind: 'title', text: '东方星蚀夜', sub: '～ Frozen Astral Orrery ～' },
    { kind: 'space' },
    { kind: 'heading', text: 'STAFF' },
    { kind: 'credit', role: 'Planning & Direction', name: 'Cirno Nya' },
    { kind: 'credit', role: 'Engine & Danmaku Scripting', name: 'th00 Campaign Engine' },
    { kind: 'credit', role: '3D Stage Direction & Shaders', name: 'Three.js Astral Scene3' },
    { kind: 'credit', role: 'Portraits & Pixel Sprites', name: 'Astral Art Pipeline' },
    { kind: 'credit', role: 'Music & Beat Synchronization', name: 'Astral Sound Team' },
    { kind: 'space' },
    { kind: 'heading', text: 'CAST' },
    { kind: 'credit', role: '湖上的冰精', name: '琪露诺' },
    { kind: 'credit', role: '雾之湖的翠影', name: '大妖精' },
    { kind: 'credit', role: 'Chapter I · 拾星的宵暗妖精', name: '星萤 露璃' },
    { kind: 'credit', role: 'Chapter II · 万华镜的付丧神', name: '宵镜 琉璃子' },
    { kind: 'credit', role: 'Chapter III · 浑天仪的机关人偶', name: '刻轮 苍真' },
    { kind: 'credit', role: 'Chapter IV · 织星的天女', name: '天织 茜' },
    { kind: 'credit', role: 'Chapter V · 黑日的守门人', name: '蚀星 幽罗' },
    { kind: 'credit', role: 'Finale · 司掌天球谐律之神', name: '星御 穹音' },
    { kind: 'space' },
    { kind: 'heading', text: 'SPECIAL THANKS' },
    { kind: 'credit', role: 'Original Touhou Project', name: 'Team Shanghai Alice / ZUN' },
    { kind: 'credit', role: 'And Most of All', name: 'You, for playing!' },
    { kind: 'space' },
    { kind: 'fin', text: 'Thank you for playing!' }
];
