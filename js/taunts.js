// 對手嗆聲：什麼時候說、說哪一句。純邏輯，不碰畫面和聲音。
// start 開場、hurt 打中你、dodged 被你閃過、blocked 被你擋下、guard 擋住你的拳、hit 挨打、low 快輸了、
// down 你倒地、up 他爬起來、idle 沒人出手、win 他贏了、lose 他輸了；街頭另外有 meet 走到面前、ko 被打飛

// voice：[音高, 語速]，1 是正常
export const FIGHTERS = {
  kun: { voice: [0.9, 1], lines: {
    start: ['來來來，剛出爐的拳頭！', '鍋貼十顆，拳頭免費！'], hurt: ['這一拳，加辣！', '燙不燙？'], dodged: ['欸，你怎麼跑掉了！', '別閃，趁熱吃！'],
    blocked: ['擋得住，算你厲害。'], guard: ['皮厚餡多，打不穿！'], hit: ['打到我的肚子了啦！', '還好我肉多！'], low: ['等等，我鍋子還在火上！'],
    down: ['客人，要不要外帶？'], up: ['翻個面，再煎一下！'], idle: ['站著幹嘛？要排隊嗎？', '不打我要收攤囉！'], win: ['今天的鍋貼，我請客！'], lose: ['焦了，焦了。'] } },
  zhu: { voice: [1.35, 1.1], lines: {
    start: ['少年仔，今天不打折！', '想殺價？先過我這關！'], hurt: ['送你一把蔥！', '這拳算你便宜！'], dodged: ['唉唷，跑得比蝦子還快！'],
    blocked: ['手很硬嘛，有練過喔。'], guard: ['我提菜籃三十年，手很穩！'], hit: ['我的頭髮剛燙好耶！', '沒禮貌！'], low: ['等一下，我菜還沒買完！'],
    down: ['地板很髒，快起來！'], up: ['我菜市場女王耶！'], idle: ['發什麼呆？菜都不新鮮了！', '要打快打，我還要煮飯！'], win: ['回家多吃點青菜！'], lose: ['好啦好啦，算你半價。'] } },
  ma: { voice: [1.15, 1.35], lines: {
    start: ['眨個眼你就輸了！', '跟得上我嗎？'], hurt: ['太慢，太慢！', '看到了嗎？沒看到吧！'], dodged: ['什麼？你比我快？'],
    blocked: ['擋得到第一拳，擋不到第二拳！'], guard: ['我連防守都很快！'], hit: ['只是擦到而已！', '剛剛是我鞋帶鬆了！'], low: ['我、我只是在熱身！'],
    down: ['我都跑完一圈了，你還躺著？'], up: ['閃電會打兩次！'], idle: ['你是在等紅綠燈嗎？', '再慢，天都黑了！'], win: ['下次請看慢動作重播！'], lose: ['居然，追不上你。'] } },
  chen: { voice: [0.75, 0.82], lines: {
    start: ['年輕人，不要急。', '老夫讓你三招。'], hurt: ['這叫四兩撥千斤。', '功夫，是要練的。'], dodged: ['嗯，腳步不錯。'],
    blocked: ['馬步還不夠穩。'], guard: ['軟綿綿，沒吃早餐？', '你這是在幫我抓背？'], hit: ['哎呀，我的老腰！', '有兩下子。'], low: ['老夫，喘口氣。'],
    down: ['起來，再蹲半小時馬步。'], up: ['薑，還是老的辣。'], idle: ['敵不動，我也不動。', '要不要先泡壺茶？'], win: ['明天清晨五點，廟口見。'], lose: ['長江後浪推前浪啊。'] } },
  lun: { voice: [0.95, 1.1], lines: {
    start: ['我的腿，比你的手還長！', '沙灘是我的主場！'], hurt: ['曬傷了沒？', '這一下夠熱吧！'], dodged: ['哇，你也會衝浪？'],
    blocked: ['手會麻吧？'], guard: ['這種拳，像海風一樣！'], hit: ['沙子跑進我眼睛了！', '好痛，我的防曬油！'], low: ['浪，有點大。'],
    down: ['躺著曬太陽，很舒服吧？'], up: ['浪來了，我又回來了！'], idle: ['你在做日光浴嗎？', '再不動就要漲潮了！'], win: ['來杯椰子汁，慶祝一下！'], lose: ['我被浪捲走了。'] } },
  kuai: { voice: [1.2, 1.4], lines: {
    start: ['您的拳頭已送達！', '三分鐘解決你，我還有下一單！'], hurt: ['請簽收！', '記得給五星好評！'], dodged: ['地址錯了？', '客人，不要亂跑！'],
    blocked: ['不收件？我再送一次！'], guard: ['安全帽不是戴好看的！'], hit: ['我的湯要灑出來了！', '客訴，我要客訴！'], low: ['我快要超時了！'],
    down: ['餐點放門口囉！'], up: ['重新派單！'], idle: ['客人在嗎？我到樓下了！', '快點，外面不好停車！'], win: ['準時送達，謝謝惠顧！'], lose: ['訂單，取消了。'] } },
  iron: { voice: [0.55, 0.9], lines: {
    start: ['沒有人能打倒鐵山。', '你走錯擂台了。'], hurt: ['這就是冠軍的重量。', '感覺到了嗎？'], dodged: ['你躲得了一次。'],
    blocked: ['你的手，還能撐多久？'], guard: ['鐵山，是打不穿的。', '蚊子叮我？'], hit: ['有意思。', '總算像樣了。'], low: ['不可能，我是冠軍！'],
    down: ['下一位。'], up: ['山，不會倒。'], idle: ['怕了就回家。', '我在等你出手。'], win: ['腰帶，還是我的。'], lose: ['鐵山，倒了。'] } },
  bear: { voice: [0.4, 0.88], lines: {
    start: ['雪山之王，等你很久了！', '你吵醒我冬眠了！'], hurt: ['嘗嘗熊掌！', '你比蜂蜜還軟！'], dodged: ['小不點，跑得真快！'],
    blocked: ['擋？熊掌是擋不住的！'], guard: ['我的毛很厚！'], hit: ['你把我惹火了！', '吼！會痛耶！'], low: ['我還沒，吃飽！'],
    down: ['要不要一起冬眠？'], up: ['熊，生氣了！'], idle: ['冷到不敢動了嗎？', '再不來，我要睡回去了！'], win: ['下山去吧，小不點！'], lose: ['我要，回去冬眠了。'] } },
};

// 沒有寫專屬台詞的路人和動物，用這一組
const STREET = {
  meet: ['看什麼看？', '這條路是我的！', '就是你喔？', '來啊，單挑！', '你擋到我了！'], hurt: ['會痛齁？', '還敢不敢？', '這是給你的教訓！', '時間不夠囉！'],
  dodged: ['不要躲！', '算你運氣好！'], blocked: ['有種手放下！'], guard: ['就這樣？', '沒吃飯喔？'], hit: ['你完蛋了！', '不會痛，不會痛！', '你給我記住！'], ko: ['我會回來的！', '我飛起來了！', '救命啊！'],
};
const ZOO = {
  meet: ['這裡是我的地盤！', '人類，放馬過來！', '你有帶零食嗎？'], hurt: ['嘿嘿，打到你了！', '兩隻腳的就是慢！'], dodged: ['不要跑！', '咦，人呢？'],
  blocked: ['手拿開！'], guard: ['抓癢嗎？', '毛都沒掉一根！'], hit: ['我的毛！', '沒禮貌的人類！'], ko: ['我會飛了！', '我要回家！'],
};

// 走到面前的那一句最有個性，每種各寫一兩句
const MEET = {
  office: ['我加班到現在，心情很差！'], tourist: ['請問，可以打你嗎？'], hipster: ['你的拳法，太主流了。'], runner: ['熱身完了，換你！'],
  courier: ['讓開，我趕時間！'], manager: ['你的報告呢？'], vendor: ['不買就別擋路！'], auntie: ['少年仔，你擋到我買菜！'], uncle: ['我吃過的鹽，比你吃過的米多！'],
  chef: ['今天的主菜，就是你！'], worker: ['我搬磚的，你行嗎？'], mayor: ['這一拳，是市政建設！'], president: ['我代表全國，跟你單挑！'], big: ['你有我一半大嗎？'],
  police: ['站住，不要動！'], bodyguard: ['退後，不准靠近！'], master: ['報上你的門派！'], champ: ['我退休了，拳頭沒有！'], admiral: ['全體注意，開戰！'], wrestler: ['準備被壓扁吧！'],
  penguin: ['南極來的，冷不冷？'], rabbit: ['誰說兔子好欺負？'], rooster: ['起床了，懶惰鬼！'], cat: ['喵，跪下，奴才！'], goose: ['嘎！這條路我管的！'], dog: ['汪！你身上有肉味！'],
  monkey: ['香蕉交出來！'], pig: ['我衝起來，沒有煞車！'], panda: ['打擾我吃竹子，你慘了！'], croc: ['剛好，我還沒吃午餐。'], bull: ['你穿紅色的，對不對？'], kangaroo: ['口袋裡，都是拳頭！'],
  tiger: ['我不發威，你當我是病貓？'], bear: ['看到我的 V 了嗎？'], gorilla: ['我捶胸，你發抖！'], lion: ['見到大王，還不跪下？'], elephant: ['小心，我踩到你囉！'],
};
const WOMEN = new Set(['runner', 'manager', 'auntie']);

// 依對手給出 { id, lines, voice }；zoo 時體型越大聲音越低
export function speaker(type, mode) {
  if (mode === 'fight') return { id: type.id, ...FIGHTERS[type.id] };
  const zoo = mode === 'zoo', lines = { ...(zoo ? ZOO : STREET) };
  if (MEET[type.id]) lines.meet = MEET[type.id];
  const pitch = zoo ? Math.max(0.4, 1.9 - type.hp / 45) : WOMEN.has(type.id) ? 1.3 : Math.max(0.5, 1.25 - type.hp / 100);
  return { id: type.id, lines, voice: [pitch, zoo ? 1.1 : 1.15] };
}

// 每種時機開口的機率；must：大場面，不管剛剛有沒有說過話
const WHEN = {
  start: { must: true, wait: 1.3 }, down: { must: true, wait: 1.3 }, up: { must: true, wait: 0.3 }, win: { must: true, wait: 0.2 }, lose: { must: true, wait: 0.2 },
  meet: { p: 0.8, wait: 0.35 }, low: { p: 0.6 }, hurt: { p: 0.6 }, dodged: { p: 0.5 }, blocked: { p: 0.3 }, guard: { p: 0.4 }, hit: { p: 0.15 }, ko: { p: 0.35 }, idle: { p: 1 },
};
export const GAP = 5, IDLE = 9;      // 兩句至少隔幾秒；安靜多久會自己開口

export class Taunts {
  constructor(rng = Math.random) { this.rng = rng; this.reset(); }
  reset() { this.time = 0; this.said = -9; this.quiet = 0; this.next = null; this.recent = []; }

  // 發生了一件事；決定要說話的話，等 update 到時間再交出來。owner：說話的那個人，被打飛時用來收掉
  on(kind, who, owner = null) {
    const w = WHEN[kind], all = who?.lines?.[kind];
    if (!w || !all?.length) return false;
    if (!w.must && (this.next || this.time - this.said < GAP || this.rng() >= w.p)) return false;
    const pool = all.filter(t => !this.recent.includes(t)), from = pool.length ? pool : all;
    const text = from[Math.min(from.length - 1, Math.floor(this.rng() * from.length))];
    this.next = { at: this.time + (w.wait || 0), text, voice: who.voice, owner, kind };
    return true;
  }

  cancel(owner) { if (!owner || this.next?.owner === owner) this.next = null; }

  // 回傳現在該說的那句，沒有就是 null
  update(dt) {
    this.time += dt; this.quiet += dt;
    if (!this.next || this.time < this.next.at) return null;
    const n = this.next; this.next = null; this.said = this.time; this.quiet = 0;
    this.recent = [n.text, ...this.recent].slice(0, 6);
    return n;
  }
}

// 泡泡要留多久才看得完
export const holdFor = text => Math.min(3.4, 1.3 + text.length * 0.13);
