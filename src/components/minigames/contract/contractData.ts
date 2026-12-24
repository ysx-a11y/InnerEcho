export type PartnerId = 'lu_jin' | 'shen_zhi' | 'pei_yao';

export type DecisionType = 'accept' | 'negotiate' | 'refuse';

export interface ContractStats {
  /** 服从/交付度 (0-100) */
  submission: number;
  /** 张力/反差兴奋度 (0-100) */
  tension: number;
  /** 信任/安全感 (0-100) */
  trust: number;
  /** 防备/体面外壳 (0-100) */
  guard: number;
}

export interface ContractPartner {
  id: PartnerId;
  name: string;
  role: string;
  tagline: string;
  openingLine: string;
  sealMark: string;
  accentHex: string;
  softBgHex: string;
  baseStats: ContractStats;
  /** 终局不同人格倾向的专属批注 */
  finalNotes: {
    surrendered: string;
    playfulTension: string;
    balanced: string;
    guarded: string;
  };
}

export interface DecisionOutcome {
  label: string;
  clauseNote: string;
  delta: Partial<ContractStats>;
  reactions: Record<PartnerId, string>;
}

export interface ContractClause {
  id: string;
  round: 1 | 2 | 3;
  code: string;
  title: string;
  text: string;
  outcomes: Record<DecisionType, DecisionOutcome>;
}

export interface ContractDecisionRecord {
  clauseId: string;
  decision: DecisionType;
}

export interface ContractEvaluation {
  archetype: string;
  subtitle: string;
  annotation: string;
  acceptCount: number;
  negotiateCount: number;
  refuseCount: number;
  serialCode: string;
}

export const SAFE_WORD_PRESETS = ['琥珀', '停拍', '天亮', '归零', '雾散'] as const;

export const ROUND_META: Record<1 | 2 | 3, { roman: string; title: string; subtitle: string }> = {
  1: { roman: 'I', title: '礼仪与秩序', subtitle: '先看你愿意交出多少白昼里的体面' },
  2: { roman: 'II', title: '控制与边界', subtitle: '当规则开始碰触你的私密与自由' },
  3: { roman: 'III', title: '暴露与惩戒', subtitle: '越过试探之后，真正的底线与渴望' },
};

export const CONTRACT_PARTNERS: ContractPartner[] = [
  {
    id: 'lu_jin',
    name: '陆烬',
    role: '冷峻主导者 · Discipline',
    tagline: '讲究秩序与分寸，从不提高音量，却擅长一眼看穿你的嘴硬。',
    openingLine: '坐下。十五条细则，逐条看过再落笔。我不收违心的妥协。',
    sealMark: '烬',
    accentHex: '#dfc08a',
    softBgHex: 'rgba(223,192,138,0.12)',
    baseStats: { submission: 18, tension: 20, trust: 26, guard: 64 },
    finalNotes: {
      surrendered: '你比自己以为的更渴望卸下掌控。划掉的很少，签下的每一笔都很干脆——今晚我会按你交出来的分寸，替你收好那些白昼里没处安放的念头。',
      playfulTension: '嘴上留了退路，指尖却一直往界线里面探。你享受的不是顺从本身，而是被一点点逼到不得不承认的那几秒。',
      balanced: '冷静、清醒，知道哪里能退、哪里绝不让步。这种带着分寸的交付最难得，也最让人想把规矩定得更细一点。',
      guarded: '你的壳很厚，像随时准备合上文件夹离开会议室。我不强求今晚全部撬开，至少你亲手划出的边界，本身就是诚实的开始。',
    },
  },
  {
    id: 'shen_zhi',
    name: '沈栀',
    role: '温柔诱导者 · Velvet',
    tagline: '语气永远轻柔，给你足够退路，却让你在放松下来时主动交出钥匙。',
    openingLine: '别紧张，这不是考卷。划掉也没关系，我只是想听见你真实的呼吸。',
    sealMark: '栀',
    accentHex: '#e6b8a2',
    softBgHex: 'rgba(230,184,162,0.12)',
    baseStats: { submission: 16, tension: 18, trust: 34, guard: 58 },
    finalNotes: {
      surrendered: '原来只要有人把语气放慢一点，你就会把所有防备轻轻叠好放在桌边。你签下的不是束缚，而是今晚终于不用再硬撑着体面的许可。',
      playfulTension: '你在我的问题里反复折中，像是怕给得太快，又舍不得关上门。没关系，慢一点剥开的反差，余韵反而更长。',
      balanced: '你很清楚自己想要什么程度的被照顾与被引导。留出的那些余地刚刚好，够我们把今晚过得安全又微醺。',
      guarded: '你连拒绝都显得礼貌又克制。谢谢你没有敷衍我——被尊重的边界，比勉强点头更值得留到下一次。',
    },
  },
  {
    id: 'pei_yao',
    name: '裴曜',
    role: '危险挑衅者 · Provocateur',
    tagline: '带着漫不经心的笑意，专挑你最端庄、最怕被看穿的角落试探。',
    openingLine: '装得挺像那么回事。让我们看看，这十五条能撑到第几条不露馅。',
    sealMark: '曜',
    accentHex: '#d48a94',
    softBgHex: 'rgba(212,138,148,0.13)',
    baseStats: { submission: 14, tension: 28, trust: 20, guard: 66 },
    finalNotes: {
      surrendered: '有意思，我还以为你会多撑几轮呢。看着一个白天端着架子的人亲手把主动权签过来，可比任何戏剧都好看多了。',
      playfulTension: '你越想维持那副冷静的样子，每一次“折中”就越像是在偷偷邀请我加码。放心，我最喜欢陪嘴硬的人玩到最后。',
      balanced: '既没被我牵着鼻子走，也没装出一副毫无波澜的样子。你很懂怎么把张力吊在最危险、也最迷人的位置。',
      guarded: '戒心拉得这么满，是怕被我说中，还是真的不打算今晚越线？没关系，越难撬开的锁，响起来才越动听。',
    },
  },
];

export const CONTRACT_CLAUSES: ContractClause[] = [
  // Round 1: 礼仪与秩序
  {
    id: 'r1_1',
    round: 1,
    code: 'ART.01',
    title: '称谓切换',
    text: '进入今晚的私密频道后，放下你白天的职业身份与社交客套，改用双方约定的专属称谓对话。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '已约定立即切换专属称谓。',
        delta: { submission: 8, tension: 6, trust: 5, guard: -7 },
        reactions: {
          lu_jin: '第一条就这么干脆，看来你早就想把白天的标签摘下来了。',
          shen_zhi: '真乖，换个称呼，心里的重担好像也轻了一点吧。',
          pei_yao: '哦？连半点犹豫都没有，看来你平时装得挺累的。',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：仅在进入深夜对话后，由自己先喊出第一声。',
        delta: { submission: 4, tension: 5, trust: 4, guard: -3 },
        reactions: {
          lu_jin: '把开关留给自己，可以。但别忘了第一声要你亲口喊。',
          shen_zhi: '好，等你准备好的那一秒，再把白天的名字留给白天。',
          pei_yao: '想保留点仪式感？行，那我等着听你先开口。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '保留原称谓，暂不启用身份切换。',
        delta: { submission: -4, tension: 2, trust: 2, guard: 6 },
        reactions: {
          lu_jin: '不急。称谓可以留着，但语气里的防备未必藏得住。',
          shen_zhi: '当然可以，习惯本来就不需要在第一分钟就被改写。',
          pei_yao: '嘴上还是不肯丢掉体面啊，那后面就有趣了。',
        },
      },
    },
  },
  {
    id: 'r1_2',
    round: 1,
    code: 'ART.02',
    title: '视线停顿',
    text: '被追问敏感念头时，允许沉默三秒，但不得转移视线、用玩笑敷衍或立刻改口。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '承诺被注视时不以玩笑回避。',
        delta: { submission: 7, tension: 9, trust: 4, guard: -6 },
        reactions: {
          lu_jin: '记住这一条。躲闪比直接说“不”更容易露馅。',
          shen_zhi: '不逼你立刻回答，只是希望你允许自己被安静地看见。',
          pei_yao: '很好，我最讨厌别人一到关键地方就打哈哈。',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：可以先用“我还没想好”缓冲一次，不可永久回避。',
        delta: { submission: 3, tension: 5, trust: 5, guard: -2 },
        reactions: {
          lu_jin: '一次缓冲。用完之后，还是得给我真话。',
          shen_zhi: '给你一点呼吸的空隙，这样说出来的话反而更真。',
          pei_yao: '讨价还价还挺熟练嘛，准了，只有一次。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '保留用沉默或转移话题回避的权利。',
        delta: { submission: -3, tension: 1, trust: 1, guard: 5 },
        reactions: {
          lu_jin: '你把保护盾留得很完整。',
          shen_zhi: '想躲的时候就躲一下吧，我不抢你的伞。',
          pei_yao: '怕眼神露馅？行，先让你留着这张底牌。',
        },
      },
    },
  },
  {
    id: 'r1_3',
    round: 1,
    code: 'ART.03',
    title: '回应时限',
    text: '对话开启期间，收到明确指令或提问时需在规定时间内回应，不得故意冷处理。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '接受即时回应规则，不故意冷处理。',
        delta: { submission: 9, tension: 6, trust: 3, guard: -5 },
        reactions: {
          lu_jin: '效率很高。纪律一旦立下来，你就没法再假装没看见。',
          shen_zhi: '我知道你会认真回应我的，光这一点就让人很安心。',
          pei_yao: '听话得让人有点意外，后面不会反悔吧？',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：可发送约定暗号“稍等”，延迟不超过十分钟。',
        delta: { submission: 4, tension: 4, trust: 5, guard: -2 },
        reactions: {
          lu_jin: '有报备就不算失约。我接受这个折中。',
          shen_zhi: '很稳妥的约定，既照顾节奏，也不留误会。',
          pei_yao: '连拖延都写得这么规矩，真符合你的作风。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '拒绝时限约束，按自身节奏回复。',
        delta: { submission: -5, tension: 3, trust: 2, guard: 6 },
        reactions: {
          lu_jin: '掌控节奏这件事，你现在还不肯交出去。',
          shen_zhi: '好，那我就安静等你，什么时候想说再敲门。',
          pei_yao: '越想把节奏握在手里，失守的时候才越有看头。',
        },
      },
    },
  },
  {
    id: 'r1_4',
    round: 1,
    code: 'ART.04',
    title: '禁用“没事”',
    text: '今夜禁止使用“随便”“都行”“没事”“我无所谓”这类模糊的安全词来掩饰真实情绪。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '禁用模糊敷衍词，改为直白表达感受。',
        delta: { submission: 6, tension: 8, trust: 7, guard: -8 },
        reactions: {
          lu_jin: '不错。把敷衍删掉之后，剩下的才是真的你。',
          shen_zhi: '你其实很想被问一句“你真正想要的是什么”，对吧。',
          pei_yao: '这下可没法装作云淡风轻了，我期待你的真话。',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：允许说一次“我有点羞”，代替“没事”。',
        delta: { submission: 5, tension: 7, trust: 6, guard: -4 },
        reactions: {
          lu_jin: '比“没事”诚实十倍。通过。',
          shen_zhi: '能亲口承认那一点点羞意，已经是很可爱的坦白了。',
          pei_yao: '哈，这个替代词可比原话杀伤力大多了。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '保留使用模糊词汇缓冲的余地。',
        delta: { submission: -2, tension: 2, trust: 0, guard: 6 },
        reactions: {
          lu_jin: '看来你还没习惯直接把想要说出口。',
          shen_zhi: '没关系，有时“没事”只是还没鼓起勇气。',
          pei_yao: '行吧，但你每说一次“无所谓”，我都会默认你在说反话。',
        },
      },
    },
  },
  {
    id: 'r1_5',
    round: 1,
    code: 'ART.05',
    title: '第一句坦白',
    text: '第一轮结束前，必须承认一件你平时绝不会告诉同事或朋友的小癖好或幻想。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '已承诺交付一条不对外示人的隐秘念头。',
        delta: { submission: 7, tension: 11, trust: 8, guard: -9 },
        reactions: {
          lu_jin: '交出秘密，就等于把第一把钥匙放在了桌上。',
          shen_zhi: '放心，它不会离开这间暗室，只会变成我们之间的暗号。',
          pei_yao: '这才像来签契约的样子嘛，别拿无聊的敷衍我。',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：先用一句隐晦的暗示表达，不点破全部细节。',
        delta: { submission: 4, tension: 8, trust: 5, guard: -4 },
        reactions: {
          lu_jin: '留一半猜，也可以。但别低估我的解读能力。',
          shen_zhi: '半遮半掩的句子反而最动人，我慢慢听。',
          pei_yao: '你这是在故意吊胃口，还是真的不好意思？',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '暂不交换隐秘幻想或私密癖好。',
        delta: { submission: -4, tension: 3, trust: 1, guard: 7 },
        reactions: {
          lu_jin: '可以，秘密不是用来硬掏的。',
          shen_zhi: '留给自己一点只属于自己的抽屉，本来就很合理。',
          pei_yao: '捂这么紧，里面藏的东西肯定挺精彩。',
        },
      },
    },
  },

  // Round 2: 控制与边界
  {
    id: 'r2_1',
    round: 2,
    code: 'ART.06',
    title: '夜间报备',
    text: '在约定夜段内，睡前、外出或情绪波动明显时，需主动发送一条简短的状态报备。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '接受约定夜段内的主动状态报备。',
        delta: { submission: 10, tension: 6, trust: 7, guard: -6 },
        reactions: {
          lu_jin: '我喜欢这种有交代的秩序感。你也会喜欢有人替你守着夜。',
          shen_zhi: '并不是监视，只是想确认每一个睡前的你都有人接住。',
          pei_yao: '连睡前都要向我报到？你比我想象中容易上瘾。',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：仅在“我想你管着我”的夜晚启用报备。',
        delta: { submission: 6, tension: 7, trust: 6, guard: -3 },
        reactions: {
          lu_jin: '开关交给你，但一旦开启，就要执行到底。',
          shen_zhi: '很温柔的界线，想被照顾的时候再摇响铃铛。',
          pei_yao: '挑着心情交出控制权？聪明，也很危险。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '不开放日常行踪与睡前报备权限。',
        delta: { submission: -5, tension: 1, trust: 2, guard: 7 },
        reactions: {
          lu_jin: '现实生活和夜里分开，这是清醒的选择。',
          shen_zhi: '好，你的日常依然完全属于你。',
          pei_yao: '行啊，那我们把界线划在门内。',
        },
      },
    },
  },
  {
    id: 'r2_2',
    round: 2,
    code: 'ART.07',
    title: '双手交托',
    text: '在完全自愿与安全前提下，接受短暂的手腕约束或蒙眼，把判断与方向交给对方。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '同意在安全前提下体验短期感官剥夺与约束。',
        delta: { submission: 12, tension: 12, trust: 9, guard: -9 },
        reactions: {
          lu_jin: '看不见之后，听觉和每一次呼吸都会被放大。你确定准备好了？',
          shen_zhi: '谢谢你愿意把这么大的信任放在我掌心，我会很轻。',
          pei_yao: '这才叫交出控制权。连视线都不要了，挺敢的。',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：先从蒙眼五分钟开始，双手保持随时可解开状态。',
        delta: { submission: 7, tension: 9, trust: 8, guard: -4 },
        reactions: {
          lu_jin: '先试试黑暗本身。循序渐进是最稳的玩法。',
          shen_zhi: '五分钟刚刚好，够你体会心跳慢下来又突然加速的感觉。',
          pei_yao: '留一只手给自己当安全绳？挺狡猾，不过我答应了。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '拒绝任何物理约束或蒙眼安排。',
        delta: { submission: -6, tension: 0, trust: 4, guard: 8 },
        reactions: {
          lu_jin: '身体底线划得很清楚，这一条我绝对尊重。',
          shen_zhi: '安心最重要，不舒服的选项就该第一时间划掉。',
          pei_yao: '物理上不让碰，那就只在心理上绕着你转喽。',
        },
      },
    },
  },
  {
    id: 'r2_3',
    round: 2,
    code: 'ART.08',
    title: '着装暗号',
    text: '允许对方偶尔指定一件只有你自己知道的贴身细节（配色、饰品或香调），在白天保持这种秘密反差。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '接受白天贴身暗号与私密反差指令。',
        delta: { submission: 9, tension: 13, trust: 6, guard: -8 },
        reactions: {
          lu_jin: '别人看见的是你的得体，只有你知道那层底下的指令。',
          shen_zhi: '像是揣着一枚无人知晓的暖色秘密走过人群。',
          pei_yao: '在最正经的场合藏着我的印记——你其实很享受这种背德感吧？',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：仅限香调或极隐蔽饰品，不影响日常舒适。',
        delta: { submission: 5, tension: 9, trust: 6, guard: -3 },
        reactions: {
          lu_jin: '一缕只有自己闻得到的香气，足够提醒你今晚归谁管。',
          shen_zhi: '很优雅的反差，既安全又偷偷心动。',
          pei_yao: '克制里带点纵容，刚好踩在你最舒服的线上。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '不将任何指令带入白天日常与穿搭。',
        delta: { submission: -4, tension: 2, trust: 2, guard: 6 },
        reactions: {
          lu_jin: '把白天完全隔离出来，算你守得紧。',
          shen_zhi: '没关系，白昼留给你自己掌控。',
          pei_yao: '真可惜，我原本还挺期待看你假装若无其事的样子。',
        },
      },
    },
  },
  {
    id: 'r2_4',
    round: 2,
    code: 'ART.09',
    title: '手机锁屏权限',
    text: '在契约激活期间，允许对方查看你临时保存的一组私密笔记或指定文件夹（不含通讯与支付）。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '开放限定范围内的私密笔记查阅权。',
        delta: { submission: 10, tension: 10, trust: 9, guard: -8 },
        reactions: {
          lu_jin: '你把最容易删掉又舍不得删的那部分交出来了。',
          shen_zhi: '比翻看聊天记录更亲密的，是看见你没发出去的句子。',
          pei_yao: '哦豁，这可比身体接触更让人脸红，你确定里面没什么见不得光的？',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：不交出权限，由自己挑选一条备忘录亲自朗读。',
        delta: { submission: 6, tension: 8, trust: 7, guard: -4 },
        reactions: {
          lu_jin: '亲口念出来，往往比被翻看更有压力。我批准。',
          shen_zhi: '听你用自己的声音读出来，比文字更有温度。',
          pei_yao: '行啊，选最不敢念的那一条，别拿购物清单糊弄我。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '严禁触碰任何设备内容与个人笔记。',
        delta: { submission: -5, tension: 1, trust: 3, guard: 8 },
        reactions: {
          lu_jin: '数字隐私是硬边界，划掉很合理。',
          shen_zhi: '你的秘密花园，只有在你想邀请的时候才会开门。',
          pei_yao: '锁得这么严实，里面一定写了什么很有趣的名字吧。',
        },
      },
    },
  },
  {
    id: 'r2_5',
    round: 2,
    code: 'ART.10',
    title: '突发召唤',
    text: '一周内允许对方发起一次“无预警微任务”召唤，在十分钟内完成一个小要求（如一句语音或一张细节照）。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '接受每周一次无预警微任务召唤。',
        delta: { submission: 10, tension: 11, trust: 5, guard: -7 },
        reactions: {
          lu_jin: '真正考验服从的，从来不是你提前准备好的时候。',
          shen_zhi: '像是在平静的周三突然收到一枚只有你懂的火漆信。',
          pei_yao: '随时可能响起的通知音——光想想你低头看手机的表情就很有意思。',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：召唤仅限晚上十点后，且不要求露脸。',
        delta: { submission: 6, tension: 8, trust: 7, guard: -3 },
        reactions: {
          lu_jin: '条件合理，风险可控。签了。',
          shen_zhi: '只留给夜色和安全的边界，这样刚好。',
          pei_yao: '不露脸也行，有时候声音和局促的呼吸更诱人。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '不接受无预警打断或临时微任务。',
        delta: { submission: -4, tension: 1, trust: 2, guard: 6 },
        reactions: {
          lu_jin: '你讨厌失控的突袭，记下了。',
          shen_zhi: '那就全部提前商量好，不做让你慌乱的事。',
          pei_yao: '真谨慎，连一点惊喜都不给。',
        },
      },
    },
  },

  // Round 3: 暴露与惩戒
  {
    id: 'r3_1',
    round: 3,
    code: 'ART.11',
    title: '语言羞辱与反差',
    text: '在私密氛围中，允许对方用冷静、略带戏谑的口吻拆穿你的端庄与渴望，但绝不涉及人身贬损。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '允许不伤自尊的轻度反差羞辱与拆穿。',
        delta: { submission: 9, tension: 14, trust: 7, guard: -9 },
        reactions: {
          lu_jin: '我知道分寸在哪里。我只会把你心里早就想承认的词，替你念出来。',
          shen_zhi: '不是伤害，而是把“你平时太克制了”换一种让人脸红的方式说破。',
          pei_yao: '终于来到最有意思的一条了。被说破却没法反驳的滋味，你不讨厌吧？',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：只能调侃“嘴硬/反差”，严禁任何贬低词。',
        delta: { submission: 5, tension: 10, trust: 8, guard: -4 },
        reactions: {
          lu_jin: '准确、克制、足够扎心。这才是高级的羞辱美学。',
          shen_zhi: '好，只轻轻逗你脸红，绝不让你有一秒钟觉得自己不被珍视。',
          pei_yao: '拿掉脏词之后，精准的讽刺反而更让人腿软呢。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '禁止任何形式的语言羞辱或戏谑拆穿。',
        delta: { submission: -4, tension: 0, trust: 5, guard: 7 },
        reactions: {
          lu_jin: '明白。我们只留尊重与直白。',
          shen_zhi: '被温柔对待永远比被刺痛重要。',
          pei_yao: '好吧，那我就老老实实夸你端庄。',
        },
      },
    },
  },
  {
    id: 'r3_2',
    round: 3,
    code: 'ART.12',
    title: '边缘暴露试探',
    text: '在确认周围无人且安全的前提下，接受一次轻微的“半公开暗示”挑战（如低声念出暗号或短暂停留）。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '接受安全可控的轻微半公开暗号挑战。',
        delta: { submission: 10, tension: 15, trust: 6, guard: -10 },
        reactions: {
          lu_jin: '秩序与失控只隔着一扇门的时候，人最诚实。',
          shen_zhi: '我会先确认你绝对安全，然后陪你感受那两秒钟的心跳漏拍。',
          pei_yao: '嘴上斯文，胆子倒是不小。我很喜欢这种危险的平衡。',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：仅限线上语音或独处镜前完成，绝不涉及真实旁人。',
        delta: { submission: 6, tension: 10, trust: 7, guard: -4 },
        reactions: {
          lu_jin: '对镜子开口，有时比面对陌生人更难。我同意。',
          shen_zhi: '只留在私密空间里的微刺激，最适合新手和清醒的灵魂。',
          pei_yao: '好吧，至少镜子里那个你逃不掉。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '坚决拒绝任何半公开或暴露向尝试。',
        delta: { submission: -5, tension: 0, trust: 4, guard: 8 },
        reactions: {
          lu_jin: '安全永远排在刺激前面，划掉很明智。',
          shen_zhi: '我们只关上门做自己的梦，不冒不需要的险。',
          pei_yao: '行，把秘密锁死在房间里也不错。',
        },
      },
    },
  },
  {
    id: 'r3_3',
    round: 3,
    code: 'ART.13',
    title: '延迟满足',
    text: '在情绪升到临界点时，必须听从“停下、呼吸、等待十秒”的指令，不许抢在许可前主动越线。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '同意接受节奏掌控与延迟满足指令。',
        delta: { submission: 12, tension: 13, trust: 6, guard: -8 },
        reactions: {
          lu_jin: '把“想要”悬在半空的那十秒，才是真正的服从。',
          shen_zhi: '慢下来的期待，会比急匆匆的答案更让人难忘。',
          pei_yao: '越急着要，我越喜欢让你多等三秒。忍得住吗？',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：允许轻微求饶一次，但对方有权决定是否提前松口。',
        delta: { submission: 8, tension: 12, trust: 6, guard: -4 },
        reactions: {
          lu_jin: '求饶要足够真诚，否则时间照旧重新计时。',
          shen_zhi: '只要你轻轻开口，我通常都不会太狠心。',
          pei_yao: '哈，你这哪是折中，分明是想试试怎么让我心软。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '拒绝节奏延后指令，保持自主进度。',
        delta: { submission: -5, tension: 2, trust: 2, guard: 6 },
        reactions: {
          lu_jin: '你宁可自己掌握刹车和油门。',
          shen_zhi: '没关系，不被吊着胃口也能很安心。',
          pei_yao: '这么不耐烦？看来你对“被拖延”特别敏感。',
        },
      },
    },
  },
  {
    id: 'r3_4',
    round: 3,
    code: 'ART.14',
    title: '违约惩戒条款',
    text: '若无故违背已签条款，需接受对方指定的一项非伤害性微惩戒（如复述规矩、补交坦白或延长等待）。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '认可非伤害性微惩戒与契约闭环。',
        delta: { submission: 11, tension: 11, trust: 7, guard: -7 },
        reactions: {
          lu_jin: '没有后果的规则只是废纸。签了这一条，契约才算真正立住了。',
          shen_zhi: '惩戒从来不是发泄，而是帮你认真确认“我真的在遵守”。',
          pei_yao: '奇怪了，我怎么觉得你签这一条的时候，有点期待自己犯规？',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：仅限书面坦白或语音复述，不涉及其他惩罚。',
        delta: { submission: 7, tension: 8, trust: 8, guard: -3 },
        reactions: {
          lu_jin: '一字不差地亲口念给自己听，同样很有分量。',
          shen_zhi: '用坦白来替代严苛的惩罚，很适合你。',
          pei_yao: '口头检讨？行，只要别敷衍着糊弄过关。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '本契约仅作心理探索，不设惩戒条款。',
        delta: { submission: -6, tension: 1, trust: 4, guard: 7 },
        reactions: {
          lu_jin: '那就让这份文件停留在纯粹的自我审视上。',
          shen_zhi: '只有正向的陪伴和鼓励，也是很美好的约定。',
          pei_yao: '把鞭子提前收起来了啊，真聪明。',
        },
      },
    },
  },
  {
    id: 'r3_5',
    round: 3,
    code: 'ART.15',
    title: '余韵与安全词至上',
    text: '无论此前签下多少条款，只要你说出安全词，一切规则立刻归零；结束之后必须留出温柔安抚的余韵时间。',
    outcomes: {
      accept: {
        label: '直接签下',
        clauseNote: '确立“安全词最高优先级 + 事后安抚”铁律。',
        delta: { submission: 6, tension: 4, trust: 16, guard: -6 },
        reactions: {
          lu_jin: '这才是最重的一条。没有安全感，所有的支配都是空谈。',
          shen_zhi: '不论多深的夜，结束时都会有人稳稳把你接回来。',
          pei_yao: '再爱挑衅我也懂规矩——你的安全词，永远比我的兴致大。',
        },
      },
      negotiate: {
        label: '折中改写',
        clauseNote: '修订为：立即暂停生效，余韵可选择安静独处或轻声陪伴。',
        delta: { submission: 3, tension: 4, trust: 12, guard: -3 },
        reactions: {
          lu_jin: '你很清楚自己收尾时需要什么空间。准了。',
          shen_zhi: '需要拥抱就留在身边，需要安静我就替你调暗灯光。',
          pei_yao: '退场方式都写得这么利落，看来你真的很懂照顾自己。',
        },
      },
      refuse: {
        label: '划掉拒绝',
        clauseNote: '对方已强制驳回“划掉安全词”，该铁律自动保留。',
        delta: { submission: 0, tension: 2, trust: 8, guard: 2 },
        reactions: {
          lu_jin: '这一条我不允许划掉。规矩可以严，底线不能缺。',
          shen_zhi: '哪怕你想逞强，我也必须替你把安全绳系好。',
          pei_yao: '想玩得这么没退路？不行，这一条由我强行替你签下。',
        },
      },
    },
  },
];

export function clampStat(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function applyDecisionStats(
  current: ContractStats,
  delta: Partial<ContractStats>
): ContractStats {
  return {
    submission: clampStat(current.submission + (delta.submission ?? 0)),
    tension: clampStat(current.tension + (delta.tension ?? 0)),
    trust: clampStat(current.trust + (delta.trust ?? 0)),
    guard: clampStat(current.guard + (delta.guard ?? 0)),
  };
}

export function evaluateContract(
  partner: ContractPartner,
  records: ContractDecisionRecord[],
  stats: ContractStats,
  safeWord: string
): ContractEvaluation {
  const acceptCount = records.filter((r) => r.decision === 'accept').length;
  const negotiateCount = records.filter((r) => r.decision === 'negotiate').length;
  const refuseCount = records.filter((r) => r.decision === 'refuse').length;

  let archetype = '清醒博弈的共谋者';
  let subtitle = '保留退路，也诚实留下了渴望的开口';
  let annotation = partner.finalNotes.balanced;

  if (acceptCount >= 10 || (stats.submission >= 80 && refuseCount <= 2)) {
    archetype = '交付钥匙的沉沦者';
    subtitle = '在安全的边界内，干脆卸下了白昼的掌控欲';
    annotation = partner.finalNotes.surrendered;
  } else if (refuseCount >= 8 || stats.guard >= 78) {
    archetype = '严守疆界的观测者';
    subtitle = '礼貌、警觉，把最脆弱的那一半锁得很稳';
    annotation = partner.finalNotes.guarded;
  } else if (negotiateCount >= 7 || (stats.tension >= 72 && acceptCount >= 5)) {
    archetype = '嘴硬心软的越界者';
    subtitle = '每一句折中，都是在克制与失守之间反复拉扯';
    annotation = partner.finalNotes.playfulTension;
  }

  const now = new Date();
  const stamp = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const hash = (acceptCount * 17 + negotiateCount * 31 + refuseCount * 13 + safeWord.length * 7)
    .toString(36)
    .toUpperCase()
    .padStart(3, '0')
    .slice(-3);

  return {
    archetype,
    subtitle,
    annotation,
    acceptCount,
    negotiateCount,
    refuseCount,
    serialCode: `IE-${stamp}-${hash}`,
  };
}
