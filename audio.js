'use strict';
/*
 * 狗狗哇沙米光律方塊 — 重製版音訊引擎（Web Audio 即時合成）
 * - FM + 減法混合合成器、共振峰人聲/合唱、金屬泛音鈸組、暖聲母帶與立體聲殘響/乒乓延遲
 * - 26 首全新原創編曲（對應全部 25 個場景＋龍光乍現），每首皆具備專屬主歌、副歌、對位與動態層次
 * - 玩家操作音效依當下和弦取音並支援立體聲場定位
 */
(function (root) {
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11],
    minor: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    gong: [0, 2, 4, 7, 9],      // 五聲音階：宮調
    zhi: [0, 2, 5, 7, 9],       // 五聲音階：徵調
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    hijaz: [0, 1, 4, 5, 7, 8, 10], // 西域弗里吉亞大調
    gyemyeon: [0, 3, 5, 7, 10], // 韓國界面調
    in: [0, 1, 5, 7, 8],        // 日本都節音階
  };
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // 鼓組各聲部最早出現的階段
  const DRUM_STAGE = {
    kick: 2, kickSoft: 2, tom: 2, hat: 2, shaker: 2, tanggu: 2, woodblock: 2,
    janggu: 2, jangguHi: 2, buk: 2, brush: 2, ride: 2, doum: 2, tek: 2,
    frame: 2, kickHard: 2, bowl: 0, taikoBig: 2, gated: 3, tamb: 3,
    snare: 3, clap: 3, rim: 3, ohat: 3, cymbal: 3,
  };
  // 鼓組立體聲定位（-1 左、1 右）
  const DRUM_PAN = {
    ride: 0.38, brush: -0.28, tamb: 0.42, tek: 0.34, doum: -0.12,
    hat: 0.32, ohat: 0.35, shaker: -0.34, rim: -0.22, woodblock: 0.28,
    jangguHi: 0.3, janggu: -0.18, tom: -0.24, cymbal: 0.22, clap: -0.08,
  };

  // ================= 26 首全新原創重製曲目 =================
  // 每首都擁有獨立的 prog / verseProg / chorus 和弦進行，以及手寫主歌、副歌、對位旋律
  const SONGS = [
    { // 1. 星空 — Cosmic Ambient / Dreamwave（寬闊星際合成器 + 晶透 FM 鐘聲 + 太空合唱）
      name: '星空', bpm: 86, steps: 16, beat: 4, root: 62, scale: 'lydian',
      prog: [0, 4, 5, 3], verseProg: [0, 2, 5, 4], chorus: [3, 4, 5, 0, 3, 4, 2, 5],
      sevenths: true, ext: true, pump: true, wet: 1.55, vol: 1.0,
      pad: 'glass', arp: 'bell', arpOct: 1, bass: 'sub', bassOct: -2, lead: 'synthBell', leadOct: 1, epic: 'choir',
      arpSeq: [0, -1, 4, -1, 2, -1, 6, 4, 0, -1, 5, -1, 3, 2, -1, 4],
      bassSeq: 'R-------R---5---',
      drums: { kickSoft: 'x.......x.......', rim: '....x.......x...', shaker: '..x.x.x...x.x.x.' },
      mel: ['4/6 6/2 7/4 9/4 11/8 9/4 7/4', '6/6 4/2 2/4 4/4 7/12 r/4'],
      verse: ['7/4 9/2 11/2 9/4 7/4 6/6 4/2 2/8', '4/4 6/4 7/4 11/4 9/10 7/2 6/4'],
      chorusMel: ['11/6 9/2 7/4 11/4 13/8 11/4 9/4', '7/4 9/4 11/4 14/4 11/12 r/4'],
      counter: { t: 'soft', oct: 0, seq: ['r/4 2/4 4/4 6/4 7/8 r/8', 'r/4 4/4 6/4 7/4 4/12 r/4'] },
    },
    { // 2. 深海 — Liquid Downtempo / Ambient DnB（深邃重低音 + 晶瑩電鋼琴 + 浮游鯨歌）
      name: '深海', bpm: 96, steps: 16, beat: 4, root: 57, scale: 'dorian',
      prog: [0, 5, 3, 4], verseProg: [0, 2, 3, 6], chorus: [3, 4, 0, 5, 3, 6, 0, 0],
      sevenths: true, ext: true, swing: 0.08, pump: true, wet: 1.45, vol: 1.05,
      pad: 'warm', arp: 'epiano', arpOct: 0, bass: 'reese', bassOct: -2, lead: 'whale', leadOct: 1, epic: 'choir',
      arpSeq: [0, -1, -1, 2, -1, 4, -1, 1, -1, 3, -1, 5, 2, -1, 4, -1],
      bassSeq: 'R---------R-5---',
      drums: { kick: 'x.........x.....', snare: '....x.......x...', hat: 'x.x.x.xx..x.x.x.', shaker: '..x...x...x...x.' },
      mel: ['4/8 6/4 7/4 6/6 4/2 2/8', '3/6 4/2 6/4 7/4 4/12 r/4'],
      verse: ['7/6 6/2 4/4 2/4 3/6 2/2 0/8', '2/4 3/4 4/4 7/4 6/12 r/4'],
      chorusMel: ['9/6 7/2 6/4 7/4 9/6 11/2 9/8', '7/6 6/2 4/4 6/4 7/12 r/4'],
      counter: { t: 'epiano', oct: 1, seq: ['r/2 4/2 6/2 7/6 r/4 4/4 2/4 r/8', 'r/2 6/2 7/2 9/6 r/4 7/4 6/4 r/8'] },
    },
    { // 3. 竹林 — Zen Guzheng & Lo-fi Chill（清透古琴古箏 + 輕柔洞簫 + 禪意節拍）
      name: '竹林', bpm: 78, steps: 16, beat: 4, root: 60, scale: 'gong',
      prog: [0, 3, 4, 0], verseProg: [0, 2, 3, 4], chorus: [3, 4, 2, 0, 3, 4, 0, 0],
      sevenths: false, swing: 0.12, wet: 1.4, vol: 0.98,
      pad: 'warm', arp: 'qin', arpOct: 0, bass: 'round', bassOct: -2, lead: 'xiao', leadOct: 1, epic: 'eastern',
      arpSeq: [0, -1, 2, -1, 4, -1, 2, 1, 0, -1, 3, -1, 4, -1, 2, -1],
      bassSeq: 'R-------5-------',
      drums: { kickSoft: 'x.........x.....', woodblock: '....x.......x.x.', shaker: '..x...x...x...x.' },
      mel: ['5/6 6/2 7/4 5/4 4/6 2/2 0/8', '2/4 4/4 5/4 7/4 5/12 r/4'],
      verse: ['7/6 5/2 4/4 5/4 7/4 8/4 7/8', '5/6 4/2 2/4 4/4 5/12 r/4'],
      chorusMel: ['9/6 8/2 7/4 9/4 10/8 9/4 7/4', '8/6 7/2 5/4 7/4 5/12 r/4'],
      counter: { t: 'zheng', oct: 1, seq: ['r/8 7/2 5/2 4/4 r/8 5/2 4/2 2/4', 'r/8 9/2 7/2 5/4 r/16'] },
    },
    { // 4. 極光 — Nordic Cinematic Synth-Orchestra 3/4（北歐豎琴圓舞曲 + 寬廣合唱與弦樂）
      name: '極光', bpm: 126, steps: 12, beat: 4, root: 62, scale: 'dorian',
      prog: [0, 6, 3, 4], verseProg: [0, 5, 3, 6], chorus: [3, 6, 0, 4, 5, 6, 0, 0],
      sevenths: true, wet: 1.45, vol: 1.0,
      pad: 'stringsPad', arp: 'harp', arpOct: 0, bass: 'round', bassOct: -2, lead: 'choirLead', leadOct: 1, epic: 'choir',
      arpSeq: [0, 2, 4, 6, 4, 2, 0, 2, 4, 7, 4, 2],
      bassSeq: 'R-------5---',
      drums: { frame: 'x.....x.....', tamb: '....x...x...', rim: '........x...' },
      mel: ['4/4 6/2 7/2 9/4 7/4 6/4 4/4', '7/4 9/2 10/2 11/4 9/4 7/8'],
      verse: ['7/6 6/2 4/4 2/4 4/4 6/4', '7/6 9/2 7/4 6/4 4/8'],
      chorusMel: ['11/6 9/2 7/4 11/4 13/4 11/4', '9/6 7/2 6/4 7/4 9/8'],
      counter: { t: 'flute', oct: 1, seq: ['r/4 7/4 9/4 r/4 6/4 7/4', 'r/4 9/4 11/4 r/4 9/8'] },
    },
    { // 5. 景福宮 — Royal Korean Orchestral Chill 12/8（伽倻琴 + 大笒 + 長鼓 + 優雅弦樂）
      name: '景福宮', bpm: 80, steps: 12, beat: 3, root: 63, scale: 'zhi',
      prog: [0, 3, 1, 4], verseProg: [0, 4, 3, 1], chorus: [3, 4, 0, 1, 3, 4, 0, 0],
      sevenths: false, gong: true, wet: 1.3, vol: 0.96,
      pad: 'stringsPad', arp: 'gayageum', arpOct: 0, bass: 'round', bassOct: -2, lead: 'daegeum', leadOct: 1, epic: 'eastern',
      arpSeq: [0, -1, 2, 4, -1, 2, 3, -1, 4, 2, 1, -1],
      bassSeq: 'R-----5-----',
      drums: { janggu: 'x.....x..x..', jangguHi: '...x.x...x.x', woodblock: '..x.....x...' },
      mel: ['5/4 6/2 7/3 5/3 4/6 3/3 2/3', '5/3 7/3 8/3 7/3 5/9 r/3'],
      verse: ['7/4 8/2 7/3 5/3 4/4 5/2 4/3 2/3', '3/3 4/3 5/3 7/3 5/9 r/3'],
      chorusMel: ['9/4 10/2 9/3 7/3 8/6 7/3 5/3', '7/3 8/3 9/3 7/3 5/9 r/3'],
      counter: { t: 'gayageum', oct: 1, seq: ['r/6 5/2 4/2 2/2 r/6 4/2 5/2 7/2', 'r/6 7/2 5/2 4/2 r/12'] },
    },
    { // 6. 水墨 — Neo-Classical Ink Wash（古箏流水琶音 + 琵琶輪指 + 笛韻留白）
      name: '水墨', bpm: 84, steps: 16, beat: 4, root: 62, scale: 'gong',
      prog: [0, 4, 3, 1], verseProg: [0, 3, 2, 4], chorus: [3, 4, 0, 2, 3, 4, 1, 0],
      sevenths: false, gong: true, wet: 1.4, vol: 0.95,
      pad: 'warm', arp: 'zheng', arpOct: 0, bass: 'round', bassOct: -2, lead: 'pipaTrem', leadOct: 1, epic: 'eastern',
      arpSeq: [0, 1, 2, 4, 5, -1, 4, 2, 0, 2, 3, 4, 2, -1, 1, -1],
      bassSeq: 'R-------5-------',
      drums: { tanggu: 'x...........x...', woodblock: '....x...x.x.....', shaker: '..x...x...x...x.' },
      mel: ['5/4 4/2 2/2 4/4 5/4 7/6 5/2 4/8', '5/4 7/4 8/4 7/4 5/6 4/2 2/8'],
      verse: ['7/4 5/2 4/2 2/4 0/4 2/4 4/4 5/8', '7/4 8/4 9/4 7/4 5/12 r/4'],
      chorusMel: ['9/4 8/2 7/2 9/4 10/4 9/6 7/2 5/8', '7/4 8/4 9/4 7/4 5/12 r/4'],
      counter: { t: 'dizi', oct: 1, seq: ['r/8 7/4 5/4 r/8 4/4 5/4', 'r/8 9/4 7/4 r/16'] },
    },
    { // 7. 荷塘月色 — Moonlight Erhu Lo-fi 6/8（二胡婉轉主奏 + 古箏搖籃琶音 + 溫暖電鋼琴）
      name: '荷塘月色', bpm: 64, steps: 12, beat: 3, root: 62, scale: 'gong',
      prog: [0, 3, 4, 0], verseProg: [0, 2, 3, 4], chorus: [3, 4, 2, 0, 3, 4, 0, 0],
      sevenths: false, wet: 1.5, vol: 0.96,
      pad: 'epianoComp', padSeq: 'x.....x.....', arp: 'zheng', arpOct: 0, bass: 'sub', bassOct: -2, lead: 'erhu', leadOct: 1, epic: 'eastern',
      arpSeq: [0, 2, 4, 5, 4, 2, 1, 3, 5, 4, 3, 2],
      bassSeq: 'R-----5-----',
      drums: { kickSoft: 'x...........', woodblock: '......x.....', brush: '...x.....x..' },
      mel: ['5/4 4/2 2/3 4/3 5/6 7/6', '8/4 7/2 5/3 4/3 2/9 r/3'],
      verse: ['7/4 5/2 4/3 5/3 7/6 5/6', '4/3 5/3 7/3 8/3 7/9 r/3'],
      chorusMel: ['9/4 8/2 7/3 9/3 10/6 9/6', '8/4 7/2 5/3 7/3 5/9 r/3'],
      counter: { t: 'xiao', oct: 1, seq: ['r/6 7/3 5/3 r/6 4/6', 'r/6 9/3 7/3 r/12'] },
    },
    { // 8. 螢火森林 — Celtic Electro-Folk 6/8（靈動哨笛 + 豎琴吉他 + 輕快舞曲律動）
      name: '螢火森林', bpm: 118, steps: 12, beat: 3, root: 67, scale: 'mixolydian',
      prog: [0, 6, 3, 0], verseProg: [0, 3, 6, 4], chorus: [3, 0, 6, 4, 3, 0, 6, 0],
      sevenths: false, pump: true, wet: 1.15, vol: 1.0,
      pad: 'warm', arp: 'guitar', arpOct: -1, bass: 'round', bassOct: -2, lead: 'whistle', leadOct: 1, epic: 'orch',
      arpSeq: [0, 2, 4, 0, 2, 4, 0, 3, 4, 0, 2, 4],
      bassSeq: 'R--5--R--5--',
      drums: { kick: 'x.....x.....', frame: 'x..x..x..x..', tamb: '..x..x..x..x', clap: '...x.....x..' },
      mel: ['4/2 6/1 7/2 6/1 4/2 2/1 0/3 2/2 4/1 6/2 4/1 2/3', '4/2 6/1 7/2 9/1 7/2 6/1 4/3 6/2 4/1 2/2 0/1 0/3'],
      verse: ['7/2 6/1 4/2 2/1 4/2 6/1 7/3 9/2 7/1 6/2 4/1 2/3', '4/2 2/1 0/2 2/1 4/2 6/1 7/3 6/2 4/1 2/3 0/3'],
      chorusMel: ['11/2 9/1 7/2 9/1 11/2 9/1 7/3 9/2 7/1 6/2 4/1 7/3', '11/2 9/1 7/2 6/1 4/2 6/1 7/3 6/2 4/1 2/2 4/1 0/3'],
      counter: { t: 'harp', oct: 1, seq: ['r/3 4/3 r/3 6/3 r/3 7/3 r/3 4/3', 'r/3 7/3 r/3 9/3 r/3 6/3 r/3 4/3'] },
    },
    { // 9. 霓虹都市 — Outrun Synthwave（80 年代超寬 Supersaw + 滾動八度貝斯 + 閘門小鼓）
      name: '霓虹都市', bpm: 112, steps: 16, beat: 4, root: 53, scale: 'minor',
      prog: [0, 5, 2, 6], verseProg: [0, 3, 5, 4], chorus: [5, 6, 0, 2, 5, 6, 3, 4],
      sevenths: true, pump: true, drive: true, vol: 1.15, wet: 0.95,
      pad: 'supersaw', arp: 'pluck', arpOct: 1, bass: 'saw', bassOct: -1, lead: 'supersawLead', leadOct: 1, epic: 'synth',
      arpSeq: [0, 2, 4, 7, 4, 2, 0, 4, 7, 4, 2, 0, 2, 4, 7, 9],
      bassSeq: 'RORORORORORORORO',
      drums: { kick: 'x...x...x...x...', gated: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      mel: ['7/4 6/2 4/2 2/4 4/4 7/6 6/2 4/8', '9/4 7/2 6/2 4/4 2/4 4/8 0/8'],
      verse: ['4/2 4/2 6/4 7/4 4/4 2/2 4/2 6/4 4/8', '7/2 7/2 9/4 7/4 6/4 4/4 2/4 0/8'],
      chorusMel: ['11/4 9/2 7/2 11/4 9/4 7/6 6/2 4/8', '9/4 11/2 9/2 7/4 6/4 7/12 r/4'],
      counter: { t: 'square', oct: 1, seq: ['r/4 4/2 2/2 0/4 r/4 r/4 2/2 4/2 6/4 r/4', 'r/4 7/2 6/2 4/4 r/4 r/4 4/2 2/2 0/4 r/4'] },
    },
    { // 10. 土星環 — Cosmic French House / Nu-Disco（律動擊勾貝斯 + 切分電鋼 + 太空銅管）
      name: '土星環', bpm: 120, steps: 16, beat: 4, root: 62, scale: 'dorian',
      prog: [0, 3, 6, 4], verseProg: [0, 5, 3, 4], chorus: [3, 4, 0, 6, 3, 4, 5, 0],
      sevenths: true, ext: true, pump: true, drive: true, vol: 1.08, wet: 0.92,
      pad: 'stab', padSeq: '..x..x....x..x..', arp: 'clav', arpOct: 0, bass: 'slap', bassOct: -1, lead: 'trumpetLead', leadOct: 1, epic: 'synth',
      arpSeq: [0, -1, 2, 4, -1, 2, -1, 6, 0, -1, 4, -1, 2, 4, -1, 6],
      bassSeq: 'R..R.O.R..R.5.O.',
      drums: { kick: 'x...x...x...x...', clap: '....x.......x...', ohat: '..x...x...x...x.', hat: 'x.x.x.x.x.x.x.x.', tamb: 'x.x.x.x.x.x.x.x.' },
      mel: ['7/2 9/2 r/2 7/2 6/2 4/2 2/4 4/2 6/2 7/4 9/4 7/4', '9/2 11/2 r/2 9/2 7/2 6/2 4/4 6/2 4/2 2/4 0/8'],
      verse: ['4/2 r/2 6/2 7/4 6/2 4/4 2/2 4/2 6/4 4/4 2/4', '7/2 r/2 9/2 11/4 9/2 7/4 6/2 7/2 9/4 7/8'],
      chorusMel: ['11/2 11/2 r/2 9/2 11/4 7/4 9/2 11/2 13/4 11/4 9/4', '7/2 9/2 11/4 9/2 7/2 6/4 7/2 6/2 4/4 7/8'],
      counter: { t: 'epiano', oct: 1, seq: ['r/2 4/2 r/4 6/2 7/2 r/4 r/2 6/2 r/4 4/2 2/2 r/4', 'r/2 7/2 r/4 9/2 7/2 r/4 r/2 6/2 r/4 4/4 r/4'] },
    },
    { // 11. 敦煌 — Silk Road Desert Electronica（西域 Hijaz 音階 + 烏德琴 + 蘆笛 + 史詩女聲）
      name: '敦煌', bpm: 102, steps: 16, beat: 4, root: 57, scale: 'hijaz',
      prog: [0, 1, 6, 0], verseProg: [0, 1, 3, 1], chorus: [3, 1, 0, 6, 3, 1, 4, 0],
      sevenths: false, swing: 0.06, pump: true, wet: 1.2, vol: 1.12,
      pad: 'choir', arp: 'oud', arpOct: 0, bass: 'sub', bassOct: -2, lead: 'ney', leadOct: 1, epic: 'choir',
      arpSeq: [0, 1, 2, 4, 2, 1, 0, -1, 2, 3, 4, 6, 4, 2, 1, 0],
      bassSeq: 'R---..R-R---5---',
      drums: { doum: 'x.....x.x.......', tek: '..x.x...x.x.x.x.', kick: 'x.......x.......', shaker: 'x.x.x.x.x.x.x.x.' },
      mel: ['4/3 5/1 4/4 2/2 1/2 0/4 1/4 2/2 4/2 6/8', '7/3 6/1 5/4 4/2 2/2 1/4 2/4 1/4 0/8'],
      verse: ['2/3 4/1 5/4 4/2 2/2 1/4 0/4 1/2 2/2 4/8', '5/3 6/1 7/4 6/2 4/2 2/4 1/4 2/4 0/8'],
      chorusMel: ['7/4 8/2 7/2 6/4 4/4 6/4 7/4 9/8', '8/3 7/1 6/4 4/2 2/2 4/4 2/4 1/4 0/8'],
      counter: { t: 'oud', oct: 1, seq: ['r/4 4/2 2/2 1/4 0/4 r/4 1/2 2/2 4/8', 'r/4 6/2 4/2 2/4 1/4 r/16'] },
    },
    { // 12. 櫻花 — Sakura Future-Chill（日本都節音階 + 箏 + 尺八 + 現代 Future Bass 律動）
      name: '櫻花', bpm: 92, steps: 16, beat: 4, root: 64, scale: 'in',
      prog: [0, 3, 2, 0], verseProg: [0, 1, 3, 2], chorus: [3, 2, 0, 1, 3, 4, 0, 0],
      sevenths: false, pump: true, wet: 1.35, vol: 0.96,
      pad: 'warm', arp: 'koto', arpOct: 0, bass: '808', bassOct: -2, lead: 'shaku', leadOct: 1, epic: 'eastern',
      arpSeq: [0, -1, 1, 2, 4, -1, 3, 2, 0, -1, 2, 4, 5, -1, 3, 1],
      bassSeq: 'R-----R---5-----',
      drums: { kick: 'x.........x.....', taikoBig: 'x.......x..x....', rim: '....x.......x...', hat: 'x.x.x.xxx.x.x.x.' },
      mel: ['5/6 4/2 3/4 2/4 1/6 2/2 3/8', '5/4 6/4 7/4 5/4 4/6 3/2 1/8'],
      verse: ['3/4 4/2 5/2 4/4 3/4 2/4 1/4 0/8', '2/4 3/4 5/4 6/4 5/12 r/4'],
      chorusMel: ['8/6 7/2 5/4 8/4 9/6 8/2 7/8', '6/4 5/4 4/4 3/4 5/12 r/4'],
      counter: { t: 'bell', oct: 2, seq: ['r/4 5/4 r/4 3/4 r/4 2/4 r/8', 'r/4 7/4 r/4 5/4 r/4 4/8 r/4'] },
    },
    { // 13. 韓屋月夜 — Hanok Moonlight Ballad 3/4（韓國界面調 + 伽倻琴 + 奚琴 + 詩意管弦）
      name: '韓屋月夜', bpm: 94, steps: 12, beat: 4, root: 57, scale: 'gyemyeon',
      prog: [0, 3, 2, 4], verseProg: [0, 4, 3, 2], chorus: [3, 4, 0, 2, 3, 4, 0, 0],
      sevenths: false, gong: true, wet: 1.45, vol: 0.95,
      pad: 'stringsPad', arp: 'gayageum', arpOct: 0, bass: 'sub', bassOct: -2, lead: 'haegeum', leadOct: 1, epic: 'eastern',
      arpSeq: [0, -1, 2, -1, 4, -1, 3, -1, 2, -1, 4, 3],
      bassSeq: 'R-------5---',
      drums: { buk: 'x...........', jangguHi: '....x...x.x.', brush: '....x...x...' },
      mel: ['5/6 4/2 3/4 4/4 5/4 7/4', '8/6 7/2 5/4 4/4 3/8'],
      verse: ['4/4 5/4 7/4 5/4 4/4 2/4', '3/4 4/4 5/4 7/6 5/6'],
      chorusMel: ['9/6 8/2 7/4 9/4 10/4 8/4', '7/6 5/2 4/4 5/4 7/8'],
      counter: { t: 'harp', oct: 1, seq: ['r/4 5/4 7/4 r/4 4/4 5/4', 'r/4 7/4 8/4 r/4 5/8'] },
    },
    { // 14. 長城 — Epic Cinematic Hybrid Orchestral（宏偉法國號 + 急促弦樂固定音型 + 戰鼓）
      name: '長城', bpm: 104, steps: 16, beat: 4, root: 55, scale: 'gong',
      prog: [0, 3, 4, 2], verseProg: [0, 2, 3, 4], chorus: [3, 4, 0, 4, 3, 2, 4, 0],
      sevenths: false, gong: true, drive: true, wet: 1.15, vol: 0.98,
      pad: 'choir', arp: 'stringOst', arpOct: 0, bass: 'round', bassOct: -2, lead: 'horn', leadOct: 0, epic: 'orch',
      arpSeq: [0, 0, 2, 0, 4, 0, 2, 0, 0, 0, 3, 0, 4, 2, 1, 0],
      bassSeq: 'R..RR..RR..RR.5.',
      drums: { taikoBig: 'x.....x.x..x....', snare: '..x.x..x..x.x.xx', timpani: 'x.......x.......' },
      mel: ['5/4 6/2 7/2 8/6 7/2 6/4 5/4 4/8', '5/4 7/4 8/6 9/2 10/8 8/8'],
      verse: ['7/4 5/2 6/2 7/4 8/4 7/4 5/4 4/8', '6/4 7/4 8/4 9/4 10/12 r/4'],
      chorusMel: ['10/6 9/2 8/4 10/4 12/8 10/4 9/4', '8/4 9/4 10/4 8/4 7/8 5/8'],
      counter: { t: 'pizz', oct: 1, seq: ['0/2 2/2 4/2 5/2 4/2 2/2 0/4 2/2 4/2 5/2 7/2 5/4 r/4', '0/2 2/2 4/2 7/2 5/2 4/2 2/4 4/2 5/2 7/2 8/2 7/4 r/4'] },
    },
    { // 15. 冰晶洞窟 — Crystal IDM / Musicbox Waltz 3/4（璀璨 FM 音樂盒 + 鋼片琴 + 冰晶微節拍）
      name: '冰晶洞窟', bpm: 108, steps: 12, beat: 4, root: 69, scale: 'minor',
      prog: [0, 5, 3, 4], verseProg: [0, 2, 5, 6], chorus: [5, 6, 0, 2, 3, 4, 5, 0],
      sevenths: true, wet: 1.55, vol: 1.28,
      pad: 'glass', arp: 'musicbox', arpOct: 0, bass: 'sub', bassOct: -2, lead: 'celesta', leadOct: 1, epic: 'choir',
      arpSeq: [0, 2, 4, 7, 4, 2, 0, 4, 6, 7, 6, 4],
      bassSeq: 'R-----------',
      drums: { kickSoft: 'x...........', rim: '....x...x...', hat: '..x.x.x.x.x.' },
      mel: ['4/4 6/2 7/2 9/4 7/4 6/4 4/4', '7/4 9/2 11/2 9/4 7/4 6/8'],
      verse: ['7/4 6/2 4/2 2/4 4/4 6/4 7/4', '9/4 7/2 6/2 4/4 2/4 0/8'],
      chorusMel: ['11/4 13/2 11/2 9/4 11/4 14/4 11/4', '9/4 11/2 9/2 7/4 6/4 7/8'],
      counter: { t: 'bell', oct: 1, seq: ['r/4 7/4 r/4 r/4 6/4 r/4', 'r/4 9/4 r/4 r/4 7/8'] },
    },
    { // 16. 首爾夜光 — K-Pop / Future Bass（閃耀 Future Bass 和弦 + 人聲切片 + 彈跳 808）
      name: '首爾夜光', bpm: 126, steps: 16, beat: 4, root: 54, scale: 'minor',
      prog: [5, 6, 0, 2], verseProg: [0, 5, 3, 4], chorus: [5, 6, 0, 2, 5, 6, 3, 4],
      sevenths: true, ext: true, pump: true, drive: true, wet: 0.95, vol: 1.02,
      pad: 'stab', padSeq: 'x..x..x...x..x..', arp: 'futurePluck', arpOct: 1, bass: '808', bassOct: -1, lead: 'chop', leadOct: 1, epic: 'synth',
      arpSeq: [0, -1, 4, 2, 7, -1, 4, 2, 0, -1, 5, 4, 7, -1, 9, 7],
      bassSeq: 'R--R--R-R--R-5-O',
      drums: { kick: 'x.....x.x...x...', clap: '....x.......x...', hat: 'x.xxx.x.x.xxx.x.', ohat: '..x...x...x...x.' },
      mel: ['7/2 7/2 9/2 7/2 4/4 2/2 4/2 7/6 9/2 7/8', '11/2 11/2 9/2 7/4 6/2 4/4 2/4 4/4 0/8'],
      verse: ['4/2 4/2 6/2 7/2 4/4 r/4 6/2 7/2 9/4 7/4 4/4', '7/2 7/2 9/2 11/2 9/4 r/4 7/2 6/2 4/4 2/8'],
      chorusMel: ['11/2 11/2 13/2 11/2 9/4 7/2 9/2 11/6 9/2 7/8', '11/2 13/2 14/2 11/2 9/4 7/2 6/2 7/12 r/4'],
      counter: { t: 'pluck', oct: 2, seq: ['r/4 7/2 9/2 11/4 r/4 r/4 9/2 7/2 6/4 r/4', 'r/4 11/2 9/2 7/4 r/4 r/4 6/2 7/2 4/4 r/4'] },
    },
    { // 17. 楓紅 — Autumn Jazzhop Lo-fi（慵懶搖擺 + 溫暖電鋼九和弦 + 尼龍吉他主奏）
      name: '楓紅', bpm: 82, steps: 16, beat: 4, root: 60, scale: 'major',
      prog: [1, 4, 0, 5], verseProg: [3, 4, 2, 5], chorus: [3, 4, 2, 5, 1, 4, 0, 0],
      sevenths: true, ext: true, swing: 0.16, lofi: true, vol: 1.2, wet: 1.05,
      pad: 'epianoComp', padSeq: 'x.....x...x.....', arp: 'epiano', arpOct: 1, bass: 'upright', bassOct: -2, lead: 'nylon', leadOct: 1, epic: 'none',
      arpSeq: [-1, -1, 4, -1, -1, -1, 6, -1, -1, 2, -1, -1, 4, -1, 7, -1],
      bassSeq: 'R.....R...5---..',
      drums: { kickSoft: 'x......x..x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', shaker: '..x...x...x...x.' },
      mel: ['4/3 6/1 7/2 9/2 7/6 6/2 4/8 r/8', 'r/4 9/2 7/2 6/2 4/2 2/6 4/2 2/8 r/4'],
      verse: ['7/3 6/1 4/4 2/2 4/2 6/4 4/8 r/8', 'r/4 6/2 7/2 9/4 7/2 6/2 4/12 r/4'],
      chorusMel: ['9/3 11/1 12/4 11/2 9/2 7/4 9/6 7/2 6/8', '7/3 9/1 11/4 9/2 7/2 6/4 4/12 r/4'],
      counter: { t: 'flute', oct: 1, seq: ['r/8 7/4 6/4 r/8 4/8', 'r/8 9/4 7/4 r/8 6/8'] },
    },
    { // 18. 燈節 — Festival Electro-Folk（歡騰元宵 + 琵琶急奏 + 嗩吶與現代電音節拍融合）
      name: '燈節', bpm: 132, steps: 16, beat: 4, root: 55, scale: 'zhi',
      prog: [0, 3, 1, 4], verseProg: [0, 4, 3, 1], chorus: [3, 4, 0, 1, 3, 4, 0, 0],
      sevenths: false, gong: true, pump: true, drive: true, wet: 0.95, vol: 0.9,
      pad: 'stab', padSeq: '..x...x...x...x.', arp: 'pipa', arpOct: 1, bass: 'saw', bassOct: -1, lead: 'suona', leadOct: 1, epic: 'eastern',
      arpSeq: [0, 2, 4, 2, 3, 4, 5, 4, 0, 2, 4, 5, 4, 2, 3, 1],
      bassSeq: 'R-R-5-R-R-R-5-O-',
      drums: { kick: 'x...x...x...x...', tanggu: 'x.x.x.x.x.xxx.x.', cymbal: '..x...x...x...x.', woodblock: 'x...x...x...x...' },
      mel: ['5/2 6/2 7/4 5/2 4/2 3/4 4/2 5/2 7/4 8/4 7/4', '8/2 7/2 6/4 5/2 4/2 3/4 2/2 3/2 5/4 4/4 0/4'],
      verse: ['7/2 5/2 4/2 5/2 7/4 8/4 7/2 5/2 4/2 3/2 5/8', '8/2 7/2 5/2 6/2 7/4 9/4 8/4 7/4 5/8'],
      chorusMel: ['10/2 9/2 8/4 7/2 8/2 10/4 9/2 8/2 7/4 8/4 10/4', '9/2 8/2 7/4 5/2 7/2 8/4 7/2 5/2 4/4 5/8'],
      counter: { t: 'dizi', oct: 2, seq: ['r/4 7/2 8/2 10/4 r/4 r/4 8/2 7/2 5/4 r/4', 'r/4 9/2 8/2 7/4 r/4 r/4 5/2 7/2 5/8'] },
    },
    { // 19. 雨夜 — Noir Rainy Jazz / Chillhop 12/8（爵士行走低音 + 刷鼓 + 弱音小號 + 細雨氛圍）
      name: '雨夜', bpm: 94, steps: 12, beat: 3, root: 57, scale: 'dorian',
      prog: [1, 4, 0, 5], verseProg: [0, 3, 1, 4], chorus: [3, 4, 0, 5, 1, 4, 0, 0],
      sevenths: true, ext: true, rain: true, wet: 1.2, vol: 1.0,
      pad: 'epianoComp', padSeq: 'x.....x..x..', arp: 'epiano', arpOct: 0, bass: 'upright', bassSeq: 'walk', bassOct: -2, lead: 'trumpet', leadOct: 0, epic: 'none',
      arpSeq: [-1, -1, 2, -1, 4, -1, -1, 6, -1, 4, -1, -1],
      drums: { ride: 'x..x.xx..x.x', brush: '...x.....x..', kickSoft: 'x...........' },
      mel: ['6/3 7/2 6/1 4/3 2/3 r/3 4/2 6/1 7/6', '9/3 8/2 7/1 6/3 4/3 2/3 3/2 2/1 0/6'],
      verse: ['4/3 6/2 7/1 6/3 4/3 2/6 r/6', '6/3 7/2 9/1 7/3 6/3 4/9 r/3'],
      chorusMel: ['11/3 9/2 7/1 9/3 11/3 9/3 7/2 6/1 7/6', '9/3 7/2 6/1 4/3 6/3 7/3 6/2 4/1 2/6'],
      counter: { t: 'epiano', oct: 1, seq: ['r/6 6/2 4/2 2/2 r/6 4/2 6/2 7/2', 'r/6 7/2 6/2 4/2 r/12'] },
    },
    { // 20. 仙山 — Celestial Ambient Choir（空靈頌缽 + 雲端合唱 + 悠遠竹笛與古琴）
      name: '仙山', bpm: 64, steps: 16, beat: 4, root: 59, scale: 'zhi',
      prog: [0, 3, 1, 4], verseProg: [0, 4, 2, 3], chorus: [3, 4, 0, 2, 3, 4, 0, 0],
      sevenths: false, wet: 1.65, vol: 0.96,
      pad: 'choir', arp: 'qin', arpOct: 1, bass: 'sub', bassOct: -2, lead: 'dizi', leadOct: 1, epic: 'choir',
      arpSeq: [0, -1, -1, -1, 2, -1, 4, -1, -1, -1, 3, -1, 4, -1, 2, -1],
      bassSeq: 'R---------------',
      drums: { bowl: 'x...............', shaker: '........x.......' }, drumStage: { bowl: 0 },
      mel: ['7/8 8/4 9/4 7/12 r/4', '9/6 10/2 9/4 8/4 7/12 r/4'],
      verse: ['5/8 7/4 8/4 9/8 7/8', '8/6 7/2 5/4 7/4 5/12 r/4'],
      chorusMel: ['10/8 12/4 10/4 9/8 8/8', '9/6 10/2 9/4 7/4 5/12 r/4'],
      counter: { t: 'bell', oct: 2, seq: ['r/8 7/8 r/8 9/8', 'r/8 10/8 r/8 7/8'] },
    },
    { // 21. 海上風暴 — Symphonic Pirate Rock 6/8（狂風驟雨 + 急促弦樂 + 提琴主奏 + 定音鼓）
      name: '海上風暴', bpm: 108, steps: 12, beat: 3, root: 50, scale: 'minor',
      prog: [0, 5, 6, 4], verseProg: [0, 3, 5, 4], chorus: [5, 6, 0, 2, 3, 4, 5, 4],
      sevenths: false, rain: true, drive: true, wet: 1.05, vol: 1.08,
      pad: 'stringsPad', arp: 'stringOst', arpOct: 0, bass: 'saw', bassOct: -1, lead: 'fiddle', leadOct: 1, epic: 'orch',
      arpSeq: [0, 0, 2, 4, 0, 2, 0, 0, 4, 6, 4, 2],
      bassSeq: 'R..R..R..5..',
      drums: { kick: 'x.....x.....', tom: 'x..x..x..x..', snare: '...x.....x..', cymbal: 'x...........', },
      mel: ['4/2 4/1 6/2 7/1 9/3 7/3 6/2 4/1 2/3 4/6', '7/2 7/1 9/2 11/1 9/3 7/3 6/2 7/1 4/3 2/6'],
      verse: ['0/2 2/1 4/2 6/1 7/3 6/3 4/2 2/1 4/3 6/6', '7/2 6/1 4/2 2/1 3/3 4/3 6/2 4/1 2/3 0/6'],
      chorusMel: ['11/2 11/1 13/2 14/1 11/3 9/3 11/2 9/1 7/3 9/6', '11/2 9/1 7/2 6/1 7/3 9/3 6/2 4/1 2/3 4/6'],
      counter: { t: 'horn', oct: 0, seq: ['0/6 4/6 6/6 4/6', '5/6 6/6 7/6 4/6'] },
    },
    { // 22. 熔岩 — Cyber-Industrial Metal（弗里吉亞音階 + 失真強力和弦 + 雙大鼓 + 飆速吉他）
      name: '熔岩', bpm: 148, steps: 16, beat: 4, root: 52, scale: 'phrygian',
      prog: [0, 0, 1, 0], verseProg: [0, 1, 6, 1], chorus: [1, 0, 3, 1, 6, 1, 4, 0],
      sevenths: false, drive: true, wet: 0.72, vol: 1.1,
      pad: 'power', padSeq: 'x..x..x.x..x..x.', arp: 'acid', arpOct: 0, bass: 'saw', bassOct: -1, lead: 'guitarLead', leadOct: 1, epic: 'synth',
      arpSeq: [0, 0, 1, 0, 4, 0, 3, 1, 0, 0, 1, 3, 4, 3, 1, 0],
      bassSeq: 'R.RR.RR.R.RR.R.5',
      drums: { kickHard: 'x.x.x.x.x.x.x.x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', cymbal: 'x.......x.......' },
      mel: ['4/2 3/2 1/2 0/2 1/4 3/4 4/6 5/2 4/8', '7/2 5/2 4/2 3/2 1/4 3/4 1/4 0/12'],
      verse: ['0/2 1/2 0/2 3/2 4/4 1/4 0/2 1/2 3/2 4/2 5/8', '7/2 5/2 4/2 1/2 3/4 1/4 0/16'],
      chorusMel: ['8/4 7/2 5/2 8/4 7/4 5/4 4/4 3/8', '7/4 5/2 4/2 3/4 1/4 4/4 3/4 0/8'],
      counter: { t: 'saw', oct: 1, seq: ['r/4 1/2 0/2 4/4 r/4 r/4 3/2 1/2 0/4 r/4', 'r/4 5/2 4/2 1/4 r/4 r/4 3/2 1/2 0/8'] },
    },
    { // 23. 飛龍 — Eastern Cyber-Rock（強力和弦 + 急奏琵琶 + 狂放二胡 + 現代電子搖滾）
      name: '飛龍', bpm: 132, steps: 16, beat: 4, root: 57, scale: 'zhi',
      prog: [0, 3, 4, 1], verseProg: [0, 4, 3, 1], chorus: [3, 4, 0, 4, 3, 1, 4, 0],
      sevenths: false, drive: true, pump: true, wet: 0.92, vol: 1.02,
      pad: 'power', padSeq: 'x...x...x...x.x.', arp: 'pipa', arpOct: 1, bass: 'saw', bassOct: -1, lead: 'erhu', leadOct: 1, epic: 'eastern',
      arpSeq: [0, 2, 4, 2, 5, 4, 3, 2, 0, 3, 4, 5, 4, 3, 2, 1],
      bassSeq: 'R.R.R.R.R.R.R.RO',
      drums: { kickHard: 'x.....x.x.....x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', taikoBig: 'x.......x...x...' },
      mel: ['5/3 6/1 7/4 8/2 7/2 5/4 6/4 5/2 4/2 5/8', '8/2 9/2 10/4 9/4 8/4 7/4 5/4 7/8'],
      verse: ['7/2 5/2 6/4 7/2 8/2 7/4 5/4 4/4 2/8', '5/2 6/2 7/4 8/2 9/2 10/4 9/4 7/8'],
      chorusMel: ['10/4 9/2 8/2 10/4 12/4 10/4 9/4 8/8', '10/2 9/2 8/4 7/2 8/2 10/4 8/4 7/4 5/8'],
      counter: { t: 'dizi', oct: 2, seq: ['r/8 7/2 8/2 10/4 r/8 8/2 7/2 5/4', 'r/8 10/2 9/2 8/4 r/8 7/4 5/4'] },
    },
    { // 24. 夕陽雲海 — Sunset Melodic House（暖陽側鏈和弦 + 玫瑰木馬林巴 + 晶亮鋼鼓）
      name: '夕陽雲海', bpm: 114, steps: 16, beat: 4, root: 58, scale: 'major',
      prog: [5, 3, 0, 4], verseProg: [3, 4, 5, 0], chorus: [3, 4, 2, 5, 3, 4, 0, 0],
      sevenths: true, ext: true, pump: true, drive: true, wet: 1.05, vol: 0.98,
      pad: 'stab', padSeq: '..x...x...x...x.', arp: 'marimba', arpOct: 0, bass: 'round', bassOct: -2, lead: 'steelpan', leadOct: 1, epic: 'synth',
      arpSeq: [0, -1, 2, 4, -1, 6, 4, 2, 0, -1, 4, 2, 6, -1, 4, 2],
      bassSeq: 'R..R..R.R..R..5.',
      drums: { kick: 'x...x...x...x...', clap: '....x.......x...', shaker: 'x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.' },
      mel: ['4/2 6/2 7/4 6/2 4/2 2/4 4/2 6/2 7/4 9/4 7/4', '9/2 7/2 6/4 4/2 2/2 4/4 2/4 0/12'],
      verse: ['7/2 6/2 4/2 2/2 4/4 6/4 7/2 9/2 7/4 6/4 4/4', '2/2 4/2 6/4 7/2 9/2 11/4 9/4 7/8'],
      chorusMel: ['11/2 11/2 9/2 7/2 9/4 11/4 12/4 11/2 9/2 7/8', '9/2 11/2 9/2 7/2 6/4 4/4 7/4 6/4 4/8'],
      counter: { t: 'pluck', oct: 1, seq: ['r/4 4/2 6/2 7/4 r/4 r/4 6/2 4/2 2/4 r/4', 'r/4 7/2 6/2 4/4 r/4 r/4 4/2 2/2 0/8'] },
    },
    { // 25. 主場應援 — 全新原創球場搖滾電音應援曲（熱血銅管號角 + 體育場齊喊 + 磅礴交響搖滾）
      name: '主場應援', bars: 36, bpm: 122, steps: 16, beat: 4, root: 55, scale: 'minor',
      prog: [0, 5, 6, 4], verseProg: [0, 5, 2, 6], chorus: [5, 6, 0, 2, 5, 6, 3, 4],
      sevenths: false, drive: true, pump: true, wet: 0.8, vol: 1.05,
      pad: 'power', padSeq: 'x.....x.x...x...', arp: 'pluck', arpOct: 1, bass: 'saw', bassOct: -1, lead: 'trumpetLead', leadOct: 1, epic: 'orch', fixedMel: true, chorusVoice: 'choirLead',
      arpSeq: [0, -1, 4, -1, 7, -1, 4, 2, 0, -1, 4, -1, 7, 4, 2, -1],
      bassSeq: 'R.R.R.R.R.R.R.5.',
      drums: { kickHard: 'x...x...x...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', clap: '....x.......x...' },
      accent: { every: 4, at: 3, steps: [12, 14] },
      mel: ['0/4 4/2 7/2 7/4 6/2 4/2 7/6 6/2 4/8', '2/4 4/2 6/2 7/4 4/4 2/4 0/4 4/8'],
      verse: ['4/2 4/2 6/2 7/2 4/4 2/4 0/2 2/2 4/4 6/4 4/4', '7/2 7/2 9/2 7/2 6/4 4/4 2/4 4/4 7/8'],
      chorusMel: [
        '7/4 7/2 9/2 11/4 9/2 7/2 9/6 7/2 6/8',
        '7/4 9/2 11/2 13/4 11/4 9/4 7/4 11/8',
        '11/4 9/2 7/2 9/4 7/2 6/2 7/6 6/2 4/8',
        '6/4 7/2 9/2 11/4 9/4 7/12 r/4',
      ],
    },
    { // 26. 龍光乍現 — 全新原創極速應援電音（148 BPM 體育場 Big Room + 號角齊鳴 + 呼喊互動段）
      name: '龍光乍現', bars: 36, bpm: 148, steps: 16, beat: 4, root: 57, scale: 'minor',
      prog: [0, 0, 5, 6, 3, 2, 5, 4], chorus: [5, 6, 0, 2, 5, 6, 4, 0],
      sevenths: false, pump: true, drive: true, wet: 0.82, vol: 1.04,
      pad: 'supersaw', padSeq: 'x..x..x...x..x..', arp: 'futurePluck', arpOct: 1, bass: 'saw', bassOct: -1, lead: 'trumpetLead', leadOct: 1, epic: 'synth', fixedMel: true, chorusVoice: 'choirLead',
      arpSeq: [0, 4, 7, 4, 0, 4, 7, 9, 0, 4, 7, 4, 6, 4, 2, 4],
      bassSeq: 'R.RRR.RRR.RRR.5.',
      drums: { kickHard: 'x...x...x...x...', clap: '....x.......x...', hat: '..x...x...x...x.', ohat: '..x.......x.....' },
      accent: { every: 4, at: 1, steps: [12, 14] },
      chant: true,
      mel: ['0/3 2/1 4/2 7/4 4/2 6/4 7/3 6/1 4/2 2/4 0/6', '4/3 6/1 7/2 9/4 7/2 6/4 4/4 6/4 7/8'],
      verse: ['7/2 7/2 6/2 4/2 7/4 4/4 6/2 6/2 4/2 2/2 4/8', '7/2 9/2 11/4 9/2 7/2 6/4 4/4 6/4 7/8'],
      chorusMel: [
        '11/4 9/2 7/2 11/4 9/4 11/2 13/2 14/4 11/8',
        '9/4 11/2 9/2 7/4 6/4 7/4 9/4 7/8',
        '11/4 9/2 7/2 11/4 13/4 14/4 13/2 11/2 9/8',
        '7/4 9/2 11/2 9/4 7/4 11/12 r/4',
      ],
    },
  ];

  // 解析旋律字串
  for (const s of SONGS) {
    const parse = (str) => {
      const out = []; let pos = 0;
      for (const tok of str.trim().split(/\s+/)) {
        const [d, l] = tok.split('/');
        const len = +l;
        if (d !== 'r') {
          const acc = d.endsWith('#') ? 1 : d.endsWith('b') ? -1 : 0;
          out.push([pos, parseInt(d, 10), len, acc]);
        }
        pos += len;
      }
      return out;
    };
    s.leadSeq = s.mel.map(parse);
    if (s.verse) s.verseSeq = s.verse.map(parse);
    if (s.chorusMel) s.chorusSeq = s.chorusMel.map(parse);
    if (s.counter) s.counter.notes = s.counter.seq.map(parse);
  }

  function degToMidi(song, deg, oct) {
    const s = SCALES[song.scale];
    const n = s.length;
    const o = Math.floor(deg / n);
    const d = ((deg % n) + n) % n;
    return song.root + s[d] + 12 * (o + (oct || 0));
  }

  // 平滑聲部連接
  function voiceLead(chord, prev, center) {
    const n = chord.length;
    const cands = [];
    for (let inv = 0; inv < n; inv++) {
      const v = chord.slice(inv).concat(chord.slice(0, inv).map((m) => m + 12));
      for (const sh of [-12, 0, 12]) cands.push(v.map((m) => m + sh));
    }
    let best = cands[0], bestCost = Infinity;
    for (const v of cands) {
      const mean = v.reduce((a, b) => a + b, 0) / n;
      let cost = Math.abs(mean - center) * 0.6;
      if (prev && prev.length === n) for (let i = 0; i < n; i++) cost += Math.abs(v[i] - prev[i]);
      if (cost < bestCost) { bestCost = cost; best = v; }
    }
    return best;
  }

  function chorusProg(song) {
    if (song.chorus) return song.chorus;
    const n = SCALES[song.scale].length;
    if (n === 5) return [3, 4, 0, 0];
    return ['major', 'lydian', 'mixolydian'].includes(song.scale) ? [3, 4, 5, 0] : [5, 6, 0, 4];
  }

  function chorusBar(song, deg, cbar, S, Bt) {
    const five = SCALES[song.scale].length === 5;
    const up = five ? [2, 3, 5, 7] : [2, 4, 7, 9];
    const down = five ? [7, 5, 4, 3] : [9, 7, 6, 4];
    const rise = cbar % 2 === 0;
    const rh = S === 16 ? (rise ? [[0, 6], [6, 2], [8, 4], [12, 4]] : [[0, 4], [4, 4], [8, 8]])
      : Bt === 3 ? (rise ? [[0, 6], [6, 3], [9, 3]] : [[0, 3], [3, 3], [6, 6]])
      : (rise ? [[0, 4], [4, 4], [8, 4]] : [[0, 6], [6, 2], [8, 4]]);
    const tones = rise ? up : down;
    return rh.map(([st, len], i) => [st, deg + tones[Math.min(i, tones.length - 1)] + (cbar % 4 === 3 && !rise ? -2 : 0), len]);
  }

  function chordMidis(song, rootDeg, oct, size) {
    const n = size || (song.sevenths ? 4 : 3);
    const out = [];
    for (let i = 0; i < n; i++) out.push(degToMidi(song, rootDeg + i * 2, oct));
    return out;
  }

  function extTone(song, rootDeg, i, oct) {
    const tones = [0, 2, 4, song.sevenths ? 6 : 7];
    return degToMidi(song, rootDeg + tones[i % 4], oct + Math.floor(i / 4));
  }

  // ================= 引擎 =================
  const A = {
    ctx: null,
    musicVol: 0.6,
    sfxVol: 0.7,
    players: [],
    noiseBuf: null,
    sfxIdx: 0,
    boost: 0,
    build: false,
    voiceBudget: 96,
    SONGS,

    init() {
      if (this.ctx) return;
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      const c = (this.ctx = new AC({ latencyHint: 'interactive' }));

      this.masterFilter = c.createBiquadFilter();
      this.masterFilter.type = 'lowpass';
      this.masterFilter.frequency.value = 20000;
      this.masterFilter.Q.value = 0.6;

      // 母帶鏈：膠水壓縮 → 溫暖低頻與清亮高頻塑形 → 防爆音限幅 + 柔飽和
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -13; comp.knee.value = 12; comp.ratio.value = 2.0; comp.attack.value = 0.01; comp.release.value = 0.22;
      const hp1 = c.createBiquadFilter(); hp1.type = 'highpass'; hp1.frequency.value = 36; hp1.Q.value = 0.7;
      const warmLow = c.createBiquadFilter(); warmLow.type = 'lowshelf'; warmLow.frequency.value = 95; warmLow.gain.value = 2.0;
      const mud = c.createBiquadFilter(); mud.type = 'peaking'; mud.frequency.value = 310; mud.Q.value = 0.9; mud.gain.value = -2.4;
      const pres = c.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 3100; pres.Q.value = 0.8; pres.gain.value = 1.2;
      const air = c.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 9200; air.gain.value = 2.4;
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -5.5; limiter.knee.value = 4; limiter.ratio.value = 14; limiter.attack.value = 0.0025; limiter.release.value = 0.26;

      const soft = c.createWaveShaper();
      const curve = new Float32Array(2048);
      for (let i = 0; i < curve.length; i++) {
        const x = (i / (curve.length - 1)) * 2 - 1;
        curve[i] = Math.tanh(x * 1.18) / Math.tanh(1.18);
      }
      soft.curve = curve; soft.oversample = '2x';
      this.master = c.createGain();
      this.master.gain.value = 0.82;

      this.masterFilter.connect(comp);
      comp.connect(hp1); hp1.connect(warmLow); warmLow.connect(mud); mud.connect(pres); pres.connect(air);
      air.connect(limiter); limiter.connect(this.master); this.master.connect(soft); soft.connect(c.destination);

      // 立體聲音樂廳殘響 + 節拍同步乒乓延遲
      this.fxIn = c.createGain();
      const pre = c.createDelay(0.1); pre.delayTime.value = 0.026;
      this.reverb = c.createConvolver();
      this.reverb.buffer = this.makeImpulse(3.1);
      const revLo = c.createBiquadFilter(); revLo.type = 'highpass'; revLo.frequency.value = 190;
      const revHi = c.createBiquadFilter(); revHi.type = 'lowpass'; revHi.frequency.value = 7800;

      this.delay = c.createDelay(2); this.delay.delayTime.value = 0.375;
      this.delayR = c.createDelay(2); this.delayR.delayTime.value = 0.375;
      const fb = c.createGain(); fb.gain.value = 0.34;
      const dlp = c.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 3400;
      const dhp = c.createBiquadFilter(); dhp.type = 'highpass'; dhp.frequency.value = 260;
      const merge = c.createChannelMerger(2);
      const dret = c.createGain(); dret.gain.value = 0.52;
      const ret = c.createGain(); ret.gain.value = 0.88;

      this.fxIn.connect(pre); pre.connect(revLo); revLo.connect(revHi); revHi.connect(this.reverb);
      this.fxIn.connect(dhp); dhp.connect(this.delay);
      this.delay.connect(dlp); dlp.connect(this.delayR); this.delayR.connect(fb); fb.connect(this.delay);
      dlp.connect(merge, 0, 0); this.delayR.connect(merge, 0, 1);
      merge.connect(dret); dret.connect(ret);
      dret.connect(this.reverb);
      this.reverb.connect(ret);
      ret.connect(this.masterFilter);

      // 動態音色濾波與強度增益
      this.musicTone = c.createBiquadFilter(); this.musicTone.type = 'lowpass'; this.musicTone.frequency.value = 2400; this.musicTone.Q.value = 0.7;
      this.wetTone = c.createBiquadFilter(); this.wetTone.type = 'lowpass'; this.wetTone.frequency.value = 2400;
      this.musicBus = c.createGain(); this.musicBus.gain.value = this.musicVol;
      this.stageGain = c.createGain(); this.stageGain.gain.value = 0.84;
      this.musicBus.connect(this.musicTone); this.musicTone.connect(this.stageGain); this.stageGain.connect(this.masterFilter);

      // 即時頻譜分析（供畫面低/中/高頻視覺連動）
      this.analyser = c.createAnalyser();
      this.analyser.fftSize = 1024; this.analyser.smoothingTimeConstant = 0.38;
      this.stageGain.connect(this.analyser);
      this.fftData = new Uint8Array(this.analyser.frequencyBinCount);
      this.bassPeak = 0.2;
      this.midPeak = 0.2;
      this.highPeak = 0.16;

      this.musicWet = c.createGain(); this.musicWet.gain.value = this.musicVol;
      this.musicWet.connect(this.wetTone); this.wetTone.connect(this.fxIn);

      this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.sfxVol; this.sfxBus.connect(this.masterFilter);
      this.sfxWet = c.createGain(); this.sfxWet.gain.value = this.sfxVol * 0.82; this.sfxWet.connect(this.fxIn);
      this.sfxOut = { dry: this.sfxBus, wet: this.sfxWet };

      const len = c.sampleRate * 2;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

      setInterval(() => this.tick(), 25);
    },

    makeImpulse(sec) {
      const c = this.ctx;
      const len = Math.floor(c.sampleRate * sec);
      const buf = c.createBuffer(2, len, c.sampleRate);
      const sr = c.sampleRate;
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        let lp = 0, lp2 = 0;
        for (let i = 0; i < len; i++) {
          const k = i / len;
          const cut = 0.88 - 0.78 * Math.pow(k, 0.55);
          const n = Math.random() * 2 - 1;
          lp += (n - lp) * cut;
          lp2 += (lp - lp2) * (cut * 0.7);
          const env = Math.pow(1 - k, 2.35) * (i < sr * 0.016 ? i / (sr * 0.016) : 1);
          // 柔和尾音微光澤
          const shimmer = 1 + 0.06 * Math.sin(i * 0.0018 + ch * 1.7);
          d[i] = (lp * 0.65 + lp2 * 0.35) * env * 1.45 * shimmer;
        }
        const taps = ch ? [0.011, 0.019, 0.031, 0.044, 0.059, 0.077] : [0.008, 0.016, 0.027, 0.039, 0.053, 0.071];
        taps.forEach((tt, j) => {
          const i = Math.floor(tt * sr);
          if (i < len) d[i] += (j % 2 ? -1 : 1) * (0.46 - j * 0.055);
        });
      }
      return buf;
    },

    resume() {
      this.init();
      if (this.ctx && this.ctx.state !== 'running') this.ctx.resume();
    },
    suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); },

    setMusicVolume(v) {
      this.musicVol = v;
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.musicBus.gain.setTargetAtTime(v, t, 0.05);
      this.musicWet.gain.setTargetAtTime(v * (this.zone ? 2.5 : 1), t, 0.05);
    },

    // 低/中/高頻即時能量（供畫面特效與光影連動）
    energyLevels() {
      if (!this.analyser || !this.ctx || this.ctx.state !== 'running') return { bass: 0, mid: 0, high: 0 };
      this.analyser.getByteFrequencyData(this.fftData);
      const d = this.fftData;
      const rawB = (d[1] + d[2] + d[3] + d[4]) / (4 * 255);
      let sumM = 0; for (let i = 8; i < 36; i++) sumM += d[i];
      const rawM = sumM / (28 * 255);
      let sumH = 0; for (let i = 52; i < 140; i++) sumH += d[i];
      const rawH = sumH / (88 * 255);

      this.bassPeak = Math.max(rawB, this.bassPeak * 0.996, 0.12);
      this.midPeak = Math.max(rawM, this.midPeak * 0.996, 0.1);
      this.highPeak = Math.max(rawH, this.highPeak * 0.995, 0.08);
      return {
        bass: Math.max(0, Math.min(1, (rawB / this.bassPeak - 0.52) / 0.48)),
        mid: Math.max(0, Math.min(1, (rawM / this.midPeak - 0.45) / 0.55)),
        high: Math.max(0, Math.min(1, (rawH / this.highPeak - 0.4) / 0.6)),
      };
    },

    // 對數分頻即時光譜（供棋盤兩側聲光能量條使用）
    spectrumBars(count) {
      const n = count || 20;
      if (!this._bars || this._bars.length !== n) this._bars = new Float32Array(n);
      const out = this._bars;
      if (!this.analyser || !this.ctx || this.ctx.state !== 'running') {
        out.fill(0);
        return out;
      }
      const d = this.fftData;
      const maxBin = Math.min(d.length - 1, 180);
      for (let i = 0; i < n; i++) {
        const f0 = i / n, f1 = (i + 1) / n;
        const b0 = Math.max(1, Math.floor(Math.pow(maxBin, f0)));
        const b1 = Math.max(b0 + 1, Math.ceil(Math.pow(maxBin, f1)));
        let sum = 0;
        for (let b = b0; b < b1 && b < d.length; b++) sum += d[b];
        const v = sum / ((b1 - b0) * 255);
        out[i] = Math.min(1, Math.pow(v, 0.85) * 1.45);
      }
      return out;
    },

    bassLevel() {
      return this.energyLevels().bass;
    },

    // ---------- Zone：水下濾波 + 深邃殘響；結束前漸強 ----------
    setZone(on) {
      this.zone = !!on;
      this.zoneRise = false;
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.musicWet.gain.cancelScheduledValues(t);
      this.musicWet.gain.setTargetAtTime(this.musicVol * (on ? 2.5 : 1), t, on ? 0.15 : 0.08);
      const p = this.current();
      this.applyTone(p ? p.stageTarget : 0);
    },
    zoneCrescendo(sec) {
      if (!this.ctx || this.zoneRise) return;
      this.zoneRise = true;
      const now = this.ctx.currentTime;
      for (const node of [this.musicTone, this.wetTone]) {
        node.frequency.cancelScheduledValues(now);
        node.frequency.setValueAtTime(Math.max(200, node.frequency.value), now);
        node.frequency.exponentialRampToValueAtTime(19000, now + sec);
      }
      this.stageGain.gain.cancelScheduledValues(now);
      this.stageGain.gain.setValueAtTime(this.stageGain.gain.value, now);
      this.stageGain.gain.linearRampToValueAtTime(1.42, now + sec);
      this.riser(now, now + sec);
      const N = 24;
      for (let i = 0; i < N; i++) {
        const k = Math.sqrt(i / N);
        this.drum(i % 4 === 0 ? 'taikoBig' : 'snare', now + sec * k, 0.25 + 0.78 * (i / N), this.sfxOut);
      }
    },
    setSfxVolume(v) {
      this.sfxVol = v;
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      this.sfxBus.gain.setTargetAtTime(v, t, 0.05);
      this.sfxWet.gain.setTargetAtTime(v * 0.82, t, 0.05);
    },
    setMuffled(on) {
      if (!this.ctx) return;
      this.masterFilter.frequency.setTargetAtTime(on ? 540 : 20000, this.ctx.currentTime, on ? 0.12 : 0.25);
    },

    // ---------- 合成核心（支援 FM 調變、共振濾波、立體聲定位） ----------
    connectOut(node, out, wet, pan) {
      let src = node;
      if (pan && this.ctx.createStereoPanner) {
        const sp = this.ctx.createStereoPanner();
        sp.pan.value = Math.max(-1, Math.min(1, pan));
        node.connect(sp);
        src = sp;
      }
      src.connect(out.dry);
      if (wet > 0 && out.wet) {
        const g = this.ctx.createGain(); g.gain.value = wet;
        src.connect(g); g.connect(out.wet);
      }
    },

    synth(o) {
      const c = this.ctx;
      const t = Math.max(o.t, c.currentTime);
      const isMusic = o.out && o.out !== this.sfxOut;
      const nOsc = (o.waves || [1]).length + (o.vib ? 1 : 0) + (o.fm ? 1 : 0);
      if (isMusic) {
        const now = c.currentTime;
        if (!this.voiceList) this.voiceList = [];
        if (this.voiceList.length > 72) this.voiceList = this.voiceList.filter((v) => v[0] > now);
        let active = 0;
        for (const v of this.voiceList) if (v[0] > now) active += v[1];
        if (active + nOsc > this.voiceBudget) return;
        const a0 = o.a || 0.005;
        this.voiceList.push([o.d ? t + a0 + o.d : t + Math.max(o.dur || 0.2, a0) + (o.r || 0.1), nOsc]);
      }
      const g = c.createGain();
      let input = g;
      if (o.dist) {
        if (!this.distCurves) this.distCurves = {};
        if (!this.distCurves[o.dist]) {
          const cv = new Float32Array(1024);
          for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; cv[i] = Math.tanh(x * o.dist) / Math.tanh(o.dist); }
          this.distCurves[o.dist] = cv;
        }
        const ws = c.createWaveShaper(); ws.curve = this.distCurves[o.dist];
        ws.connect(g); input = ws;
      }
      if (o.cut) {
        const f = c.createBiquadFilter();
        f.type = o.ftype || 'lowpass';
        f.Q.value = o.q || 0.7;
        f.frequency.setValueAtTime(Math.min(18500, Math.max(40, o.cut * (o.cutEnv || 1))), t);
        if (o.cutEnv) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.cut), t + (o.cutTime || 0.15));
        f.connect(input);
        input = f;
      }
      const a = o.a || 0.005;
      const peak = o.peak || 0.1;
      let end;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + a);
      if (o.d) {
        g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.d);
        end = t + a + o.d + 0.05;
      } else {
        const dur = Math.max(o.dur || 0.2, a + 0.01);
        const r = o.r || 0.1;
        if (o.s != null && o.s < 1) g.gain.setTargetAtTime(Math.max(0.0001, peak * o.s), t + a, 0.12);
        g.gain.setTargetAtTime(0.0001, t + dur, r / 4);
        end = t + dur + r + 0.05;
      }
      let lfoGain = null;
      if (o.vib) {
        const lfo = c.createOscillator(); lfo.frequency.value = o.vib[0];
        lfoGain = c.createGain();
        lfoGain.gain.setValueAtTime(0.0001, t);
        lfoGain.gain.linearRampToValueAtTime(o.f * o.vib[1], t + 0.28);
        lfo.connect(lfoGain);
        lfo.start(t + 0.08); lfo.stop(end);
      }
      // FM 調變振盪器：賦予金屬、鐘聲、電鋼、木琴、晶體真實泛音包絡
      let fmGain = null;
      if (o.fm) {
        const [ratio, index, decay] = o.fm;
        const mod = c.createOscillator();
        mod.type = 'sine';
        mod.frequency.setValueAtTime(o.f * ratio, t);
        fmGain = c.createGain();
        const depth = Math.min(8000, o.f * index);
        fmGain.gain.setValueAtTime(Math.max(0.01, depth), t);
        fmGain.gain.exponentialRampToValueAtTime(0.01, t + (decay || 0.35));
        mod.connect(fmGain);
        mod.start(t); mod.stop(end);
      }
      const waves = o.waves || [[o.wave || 'sine', 0, 1, 1]];
      waves.forEach(([type, cents, gain, ratio], idx) => {
        const osc = c.createOscillator();
        osc.type = type;
        const f = o.f * (ratio || 1);
        if (o.pitchFrom) {
          osc.frequency.setValueAtTime(f * o.pitchFrom, t);
          osc.frequency.exponentialRampToValueAtTime(f, t + (o.glide || 0.03));
        } else osc.frequency.setValueAtTime(f, t);
        if (cents) osc.detune.value = cents;
        if (lfoGain) lfoGain.connect(osc.frequency);
        if (fmGain && idx === 0) fmGain.connect(osc.frequency);
        if (gain !== 1) {
          const wg = c.createGain(); wg.gain.value = gain;
          osc.connect(wg); wg.connect(input);
        } else osc.connect(input);
        osc.start(t); osc.stop(end);
      });
      this.connectOut(g, o.out || this.sfxOut, o.wet || 0, o.pan);
    },

    noise(o) {
      const c = this.ctx;
      const t = Math.max(o.t, c.currentTime);
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = c.createBiquadFilter();
      f.type = o.ftype || 'highpass';
      f.frequency.setValueAtTime(o.freq || 1000, t);
      if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, t + (o.sweep || o.d || 0.2));
      f.Q.value = o.q || 0.7;
      const g = c.createGain();
      const a = o.a || 0.002;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.peak || 0.1, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + (o.d || 0.1));
      src.connect(f); f.connect(g);
      this.connectOut(g, o.out || this.sfxOut, o.wet || 0, o.pan);
      src.start(t, Math.random() * 1.5);
      src.stop(t + a + (o.d || 0.1) + 0.05);
    },

    // ---------- 升級版樂器庫 ----------
    pad(t, midis, dur, timbre, out, vel) {
      const outs = Array.isArray(out) ? out : [out];
      const n = midis.length;
      const v = (vel || 1) / Math.sqrt(n);
      if (timbre === 'epianoComp') {
        midis.forEach((m, i) => this.pluck(t + i * 0.012, m, 'epiano', outs[i % outs.length], 0.86 * (vel || 1)));
        return;
      }
      if (timbre === 'power') midis = [midis[0], midis[0] + 7, midis[0] + 12];
      const P = {
        warm: { waves: [['sawtooth', -9, 0.42], ['sawtooth', 9, 0.42], ['triangle', 0, 0.52, 0.5]], cut: 980, cutEnv: 1.5, cutTime: 0.7, a: 0.5, s: 0.85, r: 1.35, peak: 0.062, wet: 0.6 },
        glass: { waves: [['sine', -4, 0.55], ['triangle', 5, 0.35, 2], ['sine', 0, 0.14, 3]], fm: [2, 0.65, 0.8], a: 0.4, s: 0.8, r: 1.7, peak: 0.068, wet: 0.7 },
        saw: { waves: [['sawtooth', -12, 0.4], ['sawtooth', 0, 0.3], ['sawtooth', 12, 0.4]], cut: 1750, cutEnv: 1.8, cutTime: 0.35, a: 0.2, r: 0.85, peak: 0.052, wet: 0.5 },
        choir: { waves: [['sawtooth', -7, 0.36], ['sawtooth', 7, 0.36], ['sine', 0, 0.32, 2]], ftype: 'bandpass', cut: 960, q: 1.9, vib: [4.6, 0.005], a: 0.75, s: 0.9, r: 1.6, peak: 0.072, wet: 0.72 },
        stringsPad: { waves: [['sawtooth', -14, 0.34], ['sawtooth', -4, 0.28], ['sawtooth', 6, 0.28], ['sawtooth', 15, 0.34]], cut: 1650, cutEnv: 1.3, cutTime: 0.9, a: 0.55, s: 0.88, r: 1.3, peak: 0.052, wet: 0.65 },
        stab: { waves: [['sawtooth', -12, 0.35], ['sawtooth', 12, 0.35], ['square', 0, 0.18], ['triangle', 0, 0.25, 0.5]], cut: 880, cutEnv: 4.8, cutTime: 0.14, q: 1.3, d: 0.36, peak: 0.072, wet: 0.42 },
        supersaw: { waves: [['sawtooth', -22, 0.2], ['sawtooth', -11, 0.22], ['sawtooth', 0, 0.24], ['sawtooth', 11, 0.22], ['sawtooth', 22, 0.2]], cut: 2600, cutEnv: 1.9, cutTime: 0.3, a: 0.12, s: 0.85, r: 0.65, peak: 0.058, wet: 0.55 },
        power: { waves: [['sawtooth', -7, 0.5], ['sawtooth', 7, 0.5], ['square', 0, 0.2, 0.5]], dist: 4.2, cut: 2600, q: 0.8, a: 0.004, s: 0.88, r: 0.08, peak: 0.078, wet: 0.18 },
      }[timbre] || { waves: [['sawtooth', -8, 0.45], ['triangle', 8, 0.5]], cut: 1000, a: 0.4, r: 1.2, peak: 0.06, wet: 0.5 };
      midis.forEach((m, i) => this.synth(Object.assign({}, P, { t, f: mtof(m), dur, peak: P.peak * v, out: outs[i % outs.length] })));
    },

    pluck(t, midi, timbre, out, vel) {
      const v = vel || 1;
      const f = mtof(midi);
      const P = {
        bell: { waves: [['sine', 0, 0.78], ['sine', 0, 0.18, 2]], fm: [3.01, 2.1, 0.55], a: 0.002, d: 1.5, peak: 0.075, wet: 0.72 },
        pluck: { waves: [['sawtooth', -6, 0.45], ['sawtooth', 6, 0.45], ['square', 0, 0.15]], cut: 720, cutEnv: 6.2, cutTime: 0.14, q: 1.4, a: 0.002, d: 0.34, peak: 0.07, wet: 0.5 },
        futurePluck: { waves: [['triangle', -4, 0.55], ['sawtooth', 5, 0.35]], fm: [2, 1.3, 0.16], cut: 2800, cutEnv: 2.5, cutTime: 0.12, a: 0.002, d: 0.42, peak: 0.08, wet: 0.52 },
        acid: { waves: [['sawtooth', 0, 0.75], ['square', -4, 0.25]], cut: 520, cutEnv: 7.5, cutTime: 0.11, q: 5.5, dist: 2.2, a: 0.002, d: 0.24, peak: 0.065, wet: 0.3 },
        drop: { waves: [['sine', 0, 1]], pitchFrom: 0.6, glide: 0.05, d: 0.28, peak: 0.1, wet: 0.7 },
        glass: { waves: [['triangle', 0, 0.65], ['sine', 0, 0.3, 2]], fm: [2.5, 1.1, 0.28], d: 0.7, peak: 0.072, wet: 0.6 },
        koto: { waves: [['triangle', 0, 0.68], ['sawtooth', 0, 0.2]], fm: [2, 0.9, 0.12], cut: 2800, cutEnv: 2.6, cutTime: 0.18, pitchFrom: 1.028, glide: 0.055, d: 0.85, peak: 0.084, wet: 0.45, pick: 2600 },
        zheng: { waves: [['triangle', 0, 0.62], ['sawtooth', 0, 0.22], ['sine', 0, 0.18, 2]], fm: [2, 0.8, 0.15], cut: 3200, cutEnv: 2.2, cutTime: 0.22, pitchFrom: 0.984, glide: 0.065, d: 1.55, peak: 0.088, wet: 0.55, pick: 3000 },
        qin: { waves: [['triangle', 0, 0.75], ['sine', 0, 0.3, 2]], cut: 1700, cutEnv: 1.7, cutTime: 0.32, pitchFrom: 0.968, glide: 0.14, vib: [4.2, 0.008], d: 2.2, peak: 0.105, wet: 0.62 },
        kalimba: { waves: [['sine', 0, 0.85], ['sine', 0, 0.12, 5.4]], fm: [5.4, 0.9, 0.08], a: 0.002, d: 0.95, peak: 0.09, wet: 0.52 },
        oud: { waves: [['sawtooth', -3, 0.42], ['triangle', 3, 0.52]], cut: 2400, cutEnv: 2.2, cutTime: 0.11, pitchFrom: 1.028, glide: 0.045, d: 0.65, peak: 0.084, wet: 0.44, pick: 2100 },
        celesta: { waves: [['sine', 0, 0.8], ['triangle', 0, 0.14, 2]], fm: [4.0, 1.4, 0.22], a: 0.001, d: 1.65, peak: 0.078, wet: 0.76 },
        epiano: { waves: [['sine', 0, 0.82], ['triangle', 0, 0.14, 2]], fm: [7.0, 0.85, 0.12], a: 0.003, d: 1.55, peak: 0.088, wet: 0.52 },
        pipa: { waves: [['triangle', 0, 0.58], ['sawtooth', 0, 0.28]], cut: 3600, cutEnv: 2.1, cutTime: 0.08, d: 0.38, peak: 0.08, wet: 0.38, pick: 3600 },
        harp: { waves: [['triangle', 0, 0.64], ['sine', 0, 0.3, 2]], fm: [2, 0.55, 0.18], pitchFrom: 1.004, glide: 0.02, d: 1.75, peak: 0.082, wet: 0.64 },
        musicbox: { waves: [['sine', 0, 0.82], ['sine', 0, 0.2, 4.01]], fm: [4.01, 1.85, 0.16], a: 0.001, d: 1.6, peak: 0.092, wet: 0.74 },
        marimba: { waves: [['sine', 0, 0.88], ['sine', 0, 0.2, 3.98]], fm: [3.98, 1.2, 0.07], a: 0.002, pitchFrom: 1.012, glide: 0.018, d: 0.52, peak: 0.105, wet: 0.36 },
        clav: { waves: [['square', 0, 0.42], ['sawtooth', 0, 0.32]], cut: 2600, cutEnv: 2.3, cutTime: 0.055, q: 4.2, d: 0.18, peak: 0.088, wet: 0.24 },
        guitar: { waves: [['sawtooth', -3, 0.4], ['triangle', 3, 0.45]], cut: 2300, cutEnv: 2.1, cutTime: 0.1, d: 0.34, peak: 0.068, wet: 0.34, pick: 2400 },
        nylon: { waves: [['triangle', 0, 0.72], ['sine', 0, 0.28, 2], ['sawtooth', 0, 0.06]], cut: 3000, cutEnv: 1.6, cutTime: 0.15, pitchFrom: 1.003, glide: 0.02, d: 1.2, peak: 0.092, wet: 0.48, pick: 1900 },
        pizz: { waves: [['triangle', 0, 0.72], ['sine', 0, 0.3]], cut: 1700, pitchFrom: 1.015, glide: 0.015, d: 0.26, peak: 0.105, wet: 0.52 },
        stringOst: { waves: [['sawtooth', -7, 0.42], ['sawtooth', 7, 0.42]], cut: 2100, cutEnv: 1.8, cutTime: 0.08, a: 0.008, d: 0.22, peak: 0.066, wet: 0.35 },
        steelpan: { waves: [['sine', 0, 0.8], ['sine', 0, 0.28, 2]], fm: [2.0, 1.35, 0.14], a: 0.002, pitchFrom: 1.012, glide: 0.02, d: 0.78, peak: 0.092, wet: 0.46 },
        gayageum: { waves: [['triangle', 0, 0.7], ['sine', 0, 0.25, 2], ['sawtooth', 0, 0.09]], cut: 2700, cutEnv: 2.3, cutTime: 0.18, pitchFrom: 0.986, glide: 0.06, vib: [5.2, 0.012], d: 1.4, peak: 0.094, wet: 0.54, pick: 2500 },
      }[timbre];
      if (!P) return;
      this.synth(Object.assign({}, P, { t, f, peak: P.peak * v, out }));
      if (P.pick) this.noise({ t, ftype: 'bandpass', freq: P.pick, q: 2.5, a: 0.001, d: 0.014, peak: 0.024 * v, out, wet: 0.2 });
    },

    strings(t, midis, dur, vel, out) {
      const outs = Array.isArray(out) ? out : [out];
      const v = vel / Math.sqrt(midis.length);
      midis.forEach((m, i) => {
        this.synth({
          t, f: mtof(m), dur,
          waves: [['sawtooth', -14, 0.34], ['sawtooth', 0, 0.32], ['sawtooth', 14, 0.34]],
          cut: 1450 + vel * 1800, q: 0.55, a: 0.42, s: 0.9, r: 1.15,
          peak: 0.052 * v, out: outs[i % outs.length], wet: 0.65,
        });
      });
    },

    brass(t, midis, dur, vel, out) {
      const v = vel / Math.sqrt(midis.length);
      for (const m of midis) {
        this.synth({
          t, f: mtof(m), dur,
          waves: [['sawtooth', -6, 0.48], ['sawtooth', 6, 0.48], ['square', 0, 0.14]],
          fm: [1.0, 0.8, 0.12],
          cut: 700, cutEnv: 4.5, cutTime: 0.18, q: 1.3, a: 0.022, s: 0.74, r: 0.32,
          peak: 0.064 * v, out, wet: 0.4,
        });
      }
    },

    bassNote(t, midi, dur, timbre, out) {
      const P = {
        sub: { waves: [['sine', 0, 1], ['triangle', 0, 0.32], ['sine', 0, 0.15, 2]], a: 0.01, s: 0.85, r: 0.14, peak: 0.19 },
        saw: { waves: [['sawtooth', -5, 0.55], ['sawtooth', 5, 0.45], ['sine', 0, 0.45]], cut: 420, cutEnv: 4.5, cutTime: 0.11, q: 3.6, a: 0.004, s: 0.65, r: 0.09, peak: 0.13 },
        reese: { waves: [['sawtooth', -16, 0.48], ['sawtooth', 16, 0.48], ['sine', 0, 0.6]], cut: 540, cutEnv: 2.2, cutTime: 0.35, q: 1.5, a: 0.03, s: 0.85, r: 0.2, peak: 0.14 },
        round: { waves: [['triangle', 0, 0.95], ['sine', 0, 0.6], ['sawtooth', 0, 0.12]], cut: 920, cutEnv: 1.8, cutTime: 0.12, a: 0.008, s: 0.74, r: 0.12, peak: 0.2 },
        upright: { waves: [['triangle', 0, 1], ['sine', 0, 0.55]], cut: 1150, pitchFrom: 1.022, glide: 0.028, a: 0.005, s: 0.42, r: 0.12, peak: 0.21 },
        slap: { waves: [['sawtooth', 0, 0.55], ['square', 0, 0.28], ['sine', 0, 0.4]], fm: [2, 1.4, 0.06], cut: 950, cutEnv: 5.2, cutTime: 0.065, q: 3.2, a: 0.002, s: 0.52, r: 0.08, peak: 0.145 },
        808: { waves: [['sine', 0, 1], ['triangle', 0, 0.32]], dist: 1.6, pitchFrom: 1.42, glide: 0.065, a: 0.003, s: 0.88, r: 0.2, peak: 0.21 },
      }[timbre] || { waves: [['sine', 0, 1]], a: 0.01, s: 0.8, r: 0.12, peak: 0.18 };
      while (midi < 33) midi += 12;
      this.synth(Object.assign({}, P, { t, f: mtof(midi), dur, out, wet: 0.04 }));
    },

    leadNote(t, midi, dur, timbre, out, vel) {
      const f = mtof(midi);
      if (timbre === 'pipaTrem') {
        for (let k = 0; k * 0.072 < dur; k++) this.pluck(t + k * 0.072, midi, 'pipa', out, (vel || 1) * (k ? 0.58 + 0.1 * Math.sin(k) : 1));
        return;
      }
      const P = {
        synthBell: { waves: [['sine', -4, 0.65], ['triangle', 5, 0.35, 2]], fm: [2.0, 1.5, 0.35], a: 0.015, s: 0.72, r: 0.65, vib: [4.8, 0.005], peak: 0.082, wet: 0.68 },
        supersawLead: { waves: [['sawtooth', -16, 0.28], ['sawtooth', -5, 0.3], ['sawtooth', 5, 0.3], ['sawtooth', 16, 0.28]], cut: 2800, cutEnv: 2.0, cutTime: 0.16, a: 0.012, s: 0.82, r: 0.24, vib: [5.6, 0.006], peak: 0.058, wet: 0.52 },
        choirLead: { waves: [['sawtooth', -9, 0.36], ['sawtooth', 9, 0.36], ['sine', 0, 0.32]], ftype: 'bandpass', cut: 960, q: 1.4, a: 0.16, s: 0.86, r: 0.55, vib: [5, 0.006], peak: 0.092, wet: 0.74 },
        whistle: { waves: [['sine', 0, 0.88], ['sine', 0, 0.08, 2]], pitchFrom: 1.032, glide: 0.038, a: 0.018, s: 0.85, r: 0.14, vib: [6, 0.008], peak: 0.086, wet: 0.48 },
        square: { waves: [['square', -6, 0.38], ['square', 6, 0.38]], cut: 2700, cutEnv: 1.5, cutTime: 0.1, a: 0.008, s: 0.8, r: 0.18, vib: [5.5, 0.006], peak: 0.052, wet: 0.48 },
        trumpetLead: { waves: [['sawtooth', -5, 0.48], ['sawtooth', 6, 0.42], ['square', 0, 0.12]], fm: [1.0, 0.9, 0.09], cut: 960, cutEnv: 3.4, cutTime: 0.12, q: 1.5, a: 0.025, s: 0.82, r: 0.18, vib: [5.5, 0.006], peak: 0.066, wet: 0.4 },
        trumpet: { waves: [['sawtooth', 0, 0.6], ['square', 0, 0.2]], ftype: 'bandpass', cut: 1350, q: 2.8, pitchFrom: 0.97, glide: 0.06, a: 0.038, s: 0.8, r: 0.28, vib: [5, 0.009], peak: 0.084, wet: 0.55 },
        ney: { waves: [['sine', 0, 0.8], ['triangle', 0, 0.16, 2], ['sawtooth', 0, 0.035]], pitchFrom: 0.95, glide: 0.15, a: 0.11, s: 0.8, r: 0.42, vib: [5, 0.012], peak: 0.084, wet: 0.64 },
        shaku: { waves: [['sine', 0, 0.85], ['triangle', 0, 0.12, 2]], pitchFrom: 0.92, glide: 0.24, a: 0.09, s: 0.76, r: 0.52, vib: [4.2, 0.014], peak: 0.092, wet: 0.68 },
        horn: { waves: [['sawtooth', -4, 0.34], ['triangle', 4, 0.62]], cut: 780, cutEnv: 2.3, cutTime: 0.2, a: 0.07, s: 0.86, r: 0.38, vib: [4.5, 0.004], peak: 0.108, wet: 0.58 },
        fiddle: { waves: [['sawtooth', -4, 0.48], ['sawtooth', 4, 0.4]], ftype: 'bandpass', cut: 1950, q: 1.0, pitchFrom: 0.985, glide: 0.048, a: 0.036, s: 0.86, r: 0.22, vib: [6.2, 0.012], peak: 0.076, wet: 0.48 },
        guitarLead: { waves: [['sawtooth', -4, 0.5], ['square', 4, 0.32]], dist: 3.4, cut: 2800, q: 0.9, pitchFrom: 0.97, glide: 0.055, a: 0.008, s: 0.86, r: 0.22, vib: [5.5, 0.01], peak: 0.054, wet: 0.4 },
        soft: { waves: [['triangle', -4, 0.65], ['sine', 4, 0.32, 2]], a: 0.03, s: 0.74, r: 0.42, vib: [5, 0.006], peak: 0.078, wet: 0.62 },
        saw: { waves: [['sawtooth', -7, 0.44], ['sawtooth', 7, 0.44]], cut: 2400, a: 0.018, s: 0.74, r: 0.28, vib: [5.5, 0.005], peak: 0.05, wet: 0.52 },
        flute: { waves: [['sine', 0, 0.82], ['triangle', 0, 0.15, 2]], a: 0.065, s: 0.8, r: 0.34, vib: [4.6, 0.007], peak: 0.084, wet: 0.64 },
        whale: { waves: [['sine', -4, 0.92], ['triangle', 4, 0.24]], pitchFrom: 0.94, glide: 0.32, a: 0.3, s: 0.85, r: 1.25, vib: [3.2, 0.01], peak: 0.074, wet: 0.86 },
        xiao: { waves: [['sine', 0, 0.88], ['triangle', 0, 0.12, 2]], pitchFrom: 0.97, glide: 0.14, a: 0.09, s: 0.8, r: 0.52, vib: [4.1, 0.007], peak: 0.092, wet: 0.72 },
        suona: { waves: [['square', 0, 0.34], ['sawtooth', 0, 0.46]], ftype: 'bandpass', cut: 1550, q: 1.5, pitchFrom: 0.945, glide: 0.075, a: 0.025, s: 0.85, r: 0.22, vib: [6, 0.012], peak: 0.092, wet: 0.44 },
        dizi: { waves: [['sine', 0, 0.85], ['triangle', 0, 0.14, 2]], pitchFrom: 1.055, glide: 0.065, a: 0.045, s: 0.82, r: 0.28, vib: [5.5, 0.008], peak: 0.088, wet: 0.6 },
        erhu: { waves: [['sawtooth', -4, 0.46], ['sawtooth', 4, 0.38]], cut: 1800, q: 1.25, pitchFrom: 0.955, glide: 0.13, a: 0.075, s: 0.85, r: 0.32, vib: [6, 0.011], peak: 0.056, wet: 0.54 },
        daegeum: { waves: [['sine', 0, 0.85], ['triangle', 0, 0.16, 2], ['sawtooth', 0, 0.03, 3]], pitchFrom: 0.94, glide: 0.19, a: 0.085, s: 0.82, r: 0.48, vib: [4.4, 0.013], peak: 0.088, wet: 0.68 },
        haegeum: { waves: [['sawtooth', -3, 0.5], ['sawtooth', 5, 0.32]], ftype: 'bandpass', cut: 1280, q: 2.1, pitchFrom: 0.95, glide: 0.15, a: 0.085, s: 0.85, r: 0.36, vib: [6.4, 0.014], peak: 0.088, wet: 0.58 },
        chop: { waves: [['sawtooth', -8, 0.42], ['square', 8, 0.24], ['sine', 0, 0.32, 2]], ftype: 'bandpass', cut: 1450, cutEnv: 1.9, cutTime: 0.085, q: 2.4, a: 0.008, s: 0.64, r: 0.14, vib: [5.8, 0.005], peak: 0.078, wet: 0.52 },
      }[timbre];
      if (!P) { this.pluck(t, midi, timbre, out, vel); return; }
      this.synth(Object.assign({}, P, { t, f, dur, out, peak: P.peak * (vel || 1) }));
      const breath = { flute: 0.013, dizi: 0.013, xiao: 0.013, whistle: 0.011, ney: 0.028, shaku: 0.034 }[timbre];
      if (breath) this.noise({ t, ftype: 'bandpass', freq: f * 2, q: 3, a: 0.045, d: Math.min(dur, 0.5), peak: breath * (vel || 1), out, wet: 0.35 });
      if (timbre === 'daegeum') this.noise({ t, ftype: 'bandpass', freq: f * 1.5, q: 2, a: 0.075, d: Math.min(dur, 0.6), peak: 0.024 * (vel || 1), out, wet: 0.45 });
    },

    // ---------- 升級版立體打擊樂組 ----------
    drum(kind, t, vel, out) {
      const v = vel || 1;
      switch (kind) {
        case 'kick':
          this.synth({ t, f: 48, pitchFrom: 3.4, glide: 0.075, waves: [['sine', 0, 1], ['triangle', 0, 0.25, 2]], d: 0.36, peak: 0.64 * v, out });
          this.noise({ t, ftype: 'bandpass', freq: 3800, q: 1.2, d: 0.01, peak: 0.1 * v, out });
          break;
        case 'kickSoft':
          this.synth({ t, f: 48, pitchFrom: 2.5, glide: 0.1, waves: [['sine', 0, 1], ['sine', 0, 0.2, 2]], d: 0.44, peak: 0.42 * v, out });
          break;
        case 'kickHard':
          this.synth({ t, f: 54, pitchFrom: 3.6, glide: 0.055, waves: [['sine', 0, 1], ['triangle', 0, 0.3, 2]], dist: 1.5, d: 0.26, peak: 0.58 * v, out });
          this.noise({ t, freq: 4200, d: 0.012, peak: 0.18 * v, out });
          break;
        case 'snare':
          this.noise({ t, ftype: 'bandpass', freq: 2100, q: 0.75, d: 0.19, peak: 0.24 * v, out, wet: 0.32 });
          this.noise({ t, ftype: 'highpass', freq: 5200, d: 0.07, peak: 0.09 * v, out, wet: 0.2 });
          this.synth({ t, f: 185, pitchFrom: 1.45, glide: 0.035, waves: [['triangle', 0, 0.9], ['sine', 0, 0.4]], d: 0.11, peak: 0.17 * v, out });
          break;
        case 'clap':
          for (let i = 0; i < 4; i++) {
            this.noise({ t: t + i * 0.009, ftype: 'bandpass', freq: 1450 + i * 160, q: 1.1, d: i === 3 ? 0.18 : 0.022, peak: (i === 3 ? 0.18 : 0.12) * v, out, wet: 0.36 });
          }
          break;
        case 'hat':
          this.noise({ t, freq: 7800, d: 0.042, peak: 0.07 * v, out });
          this.synth({ t, f: 6400, waves: [['square', 0, 0.3], ['square', 0, 0.3, 1.47]], cut: 7000, ftype: 'highpass', d: 0.032, peak: 0.012 * v, out });
          break;
        case 'ohat':
          this.noise({ t, freq: 6600, d: 0.28, peak: 0.055 * v, out, wet: 0.16 });
          this.synth({ t, f: 5800, waves: [['square', 0, 0.3], ['square', 0, 0.3, 1.44]], cut: 6200, ftype: 'highpass', d: 0.22, peak: 0.011 * v, out, wet: 0.12 });
          break;
        case 'shaker':
          this.noise({ t, ftype: 'bandpass', freq: 6400, q: 1.6, a: 0.01, d: 0.055, peak: 0.052 * v, out });
          break;
        case 'rim':
          this.noise({ t, ftype: 'bandpass', freq: 2900, q: 4.5, d: 0.032, peak: 0.12 * v, out, wet: 0.34 });
          this.synth({ t, f: 520, pitchFrom: 1.2, glide: 0.01, waves: [['triangle', 0, 1]], d: 0.035, peak: 0.09 * v, out });
          break;
        case 'tom':
          this.synth({ t, f: 74, pitchFrom: 1.75, glide: 0.09, waves: [['sine', 0, 1], ['triangle', 0, 0.2, 1.5]], d: 0.55, peak: 0.52 * v, out, wet: 0.28 });
          this.noise({ t, ftype: 'lowpass', freq: 720, d: 0.08, peak: 0.12 * v, out });
          break;
        case 'timpani':
          this.synth({ t, f: 62, pitchFrom: 1.18, glide: 0.28, waves: [['sine', 0, 1], ['triangle', 0, 0.22, 1.5]], d: 1.25, peak: 0.48 * v, out, wet: 0.45 });
          this.synth({ t, f: 112, waves: [['sine', 0, 1]], d: 0.5, peak: 0.13 * v, out });
          this.noise({ t, ftype: 'lowpass', freq: 340, d: 0.15, peak: 0.12 * v, out });
          break;
        case 'taikoBig':
          this.synth({ t, f: 54, pitchFrom: 2.0, glide: 0.14, waves: [['sine', 0, 1], ['triangle', 0, 0.25, 2]], d: 0.88, peak: 0.58 * v, out, wet: 0.44 });
          this.noise({ t, ftype: 'lowpass', freq: 520, d: 0.2, peak: 0.22 * v, out });
          break;
        case 'woodblock':
          this.synth({ t, f: 880, pitchFrom: 1.12, glide: 0.018, waves: [['sine', 0, 1]], fm: [2.4, 0.6, 0.025], d: 0.065, peak: 0.21 * v, out, wet: 0.24 });
          this.noise({ t, ftype: 'bandpass', freq: 1900, q: 6, d: 0.02, peak: 0.06 * v, out });
          break;
        case 'tanggu':
          this.synth({ t, f: 66, pitchFrom: 1.85, glide: 0.11, waves: [['sine', 0, 1], ['triangle', 0, 0.2, 1.5]], d: 0.55, peak: 0.5 * v, out, wet: 0.28 });
          this.noise({ t, ftype: 'lowpass', freq: 440, d: 0.11, peak: 0.16 * v, out });
          break;
        case 'cymbal':
          this.noise({ t, freq: 4800, d: 0.48, peak: 0.082 * v, out, wet: 0.35 });
          this.synth({ t, f: 4200, waves: [['square', 0, 0.35], ['square', 0, 0.35, 1.41], ['square', 0, 0.25, 1.73]], cut: 5000, ftype: 'highpass', d: 0.36, peak: 0.014 * v, out, wet: 0.3 });
          break;
        case 'gong':
          [[1, 0.095], [1.48, 0.052], [2.03, 0.04], [2.74, 0.025]].forEach(([r, pk]) => {
            this.synth({ t, f: 98 * r, pitchFrom: 1.02, glide: 0.5, waves: [['sine', 0, 1]], a: 0.02, d: 3.6, peak: pk * v, out, wet: 0.74 });
          });
          this.noise({ t, ftype: 'lowpass', freq: 850, d: 0.42, peak: 0.05 * v, out });
          break;
        case 'crash':
          this.noise({ t, freq: 3400, d: 1.8, peak: 0.105 * v, out, wet: 0.5 });
          this.synth({ t, f: 3600, waves: [['square', 0, 0.3], ['square', 0, 0.3, 1.43]], cut: 4200, ftype: 'highpass', d: 1.2, peak: 0.012 * v, out, wet: 0.4 });
          break;
        case 'brush':
          this.noise({ t, ftype: 'bandpass', freq: 3200, q: 0.65, a: 0.018, d: 0.19, peak: 0.085 * v, out, wet: 0.24 });
          break;
        case 'ride':
          this.noise({ t, freq: 7200, d: 0.36, peak: 0.045 * v, out, wet: 0.24 });
          this.synth({ t, f: 5200, waves: [['square', 0, 0.45], ['square', 0, 0.45, 1.42]], cut: 4800, ftype: 'highpass', d: 0.32, peak: 0.013 * v, out });
          break;
        case 'gated':
          this.noise({ t, ftype: 'bandpass', freq: 1850, q: 0.65, a: 0.002, d: 0.24, peak: 0.28 * v, out, wet: 0.66 });
          this.synth({ t, f: 195, pitchFrom: 1.38, glide: 0.03, waves: [['triangle', 0, 1]], d: 0.12, peak: 0.16 * v, out });
          break;
        case 'doum':
          this.synth({ t, f: 84, pitchFrom: 1.35, glide: 0.06, waves: [['sine', 0, 1]], d: 0.36, peak: 0.52 * v, out, wet: 0.22 });
          this.noise({ t, ftype: 'lowpass', freq: 420, d: 0.05, peak: 0.1 * v, out });
          break;
        case 'tek':
          this.noise({ t, ftype: 'bandpass', freq: 3600, q: 2, d: 0.04, peak: 0.2 * v, out, wet: 0.22 });
          this.synth({ t, f: 720, waves: [['triangle', 0, 1]], d: 0.05, peak: 0.08 * v, out });
          break;
        case 'frame':
          this.synth({ t, f: 90, pitchFrom: 1.6, glide: 0.05, waves: [['sine', 0, 1]], d: 0.32, peak: 0.46 * v, out, wet: 0.24 });
          this.noise({ t, ftype: 'lowpass', freq: 1200, d: 0.06, peak: 0.1 * v, out });
          break;
        case 'tamb':
          this.noise({ t, freq: 7600, a: 0.004, d: 0.12, peak: 0.062 * v, out });
          this.noise({ t: t + 0.028, freq: 9200, d: 0.08, peak: 0.032 * v, out });
          break;
        case 'bowl':
          [[1, 0.065], [1.005, 0.055], [2.71, 0.024]].forEach(([r, pk]) => {
            this.synth({ t, f: 262 * r, waves: [['sine', 0, 1]], a: 0.06, d: 5.2, peak: pk * v, out, wet: 0.84 });
          });
          break;
        case 'janggu':
          this.synth({ t, f: 96, pitchFrom: 1.45, glide: 0.08, waves: [['sine', 0, 1], ['triangle', 0, 0.22, 1.5]], d: 0.46, peak: 0.44 * v, out, wet: 0.28 });
          this.noise({ t, ftype: 'lowpass', freq: 900, d: 0.05, peak: 0.08 * v, out });
          break;
        case 'jangguHi':
          this.noise({ t, ftype: 'bandpass', freq: 2250, q: 1.8, d: 0.06, peak: 0.16 * v, out, wet: 0.28 });
          this.synth({ t, f: 345, pitchFrom: 1.32, glide: 0.02, waves: [['triangle', 0, 1]], d: 0.07, peak: 0.12 * v, out });
          break;
        case 'buk':
          this.synth({ t, f: 62, pitchFrom: 1.75, glide: 0.12, waves: [['sine', 0, 1]], d: 0.66, peak: 0.5 * v, out, wet: 0.34 });
          this.noise({ t, ftype: 'lowpass', freq: 460, d: 0.1, peak: 0.14 * v, out });
          break;
      }
    },

    // ---------- 播放器 ----------
    makePlayer(idx, startAt, stage, rate) {
      const c = this.ctx;
      const song = SONGS[idx];
      const p = {
        idx, song, step: 0, start: startAt, next: startAt, stage: stage || 0, stageTarget: stage || 0, rate: rate || 1,
        stepDur: 60 / (song.bpm * (rate || 1)) / (song.beat || 4), chords: [], stopping: false, dead: false,
      };
      p.fadeDry = c.createGain(); p.fadeWet = c.createGain();
      p.fadeDry.gain.value = 0.0001; p.fadeWet.gain.value = 0.0001;
      p.fadeDry.gain.setValueAtTime(0.0001, startAt);
      p.fadeDry.gain.exponentialRampToValueAtTime(song.vol || 1, startAt + 0.65);
      p.fadeWet.gain.setValueAtTime(0.0001, startAt);
      p.fadeWet.gain.exponentialRampToValueAtTime((song.wet || 1) * (song.vol || 1), startAt + 0.65);
      if (song.lofi) {
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.Q.value = 0.5;
        p.fadeDry.connect(lp); lp.connect(this.musicBus);
      } else p.fadeDry.connect(this.musicBus);
      p.fadeWet.connect(this.musicWet);

      p.duck = c.createGain(); p.duck.connect(p.fadeDry);
      p.duckWet = c.createGain(); p.duckWet.connect(p.fadeWet);
      p.outMain = { dry: p.duck, wet: p.duckWet };
      p.outDrum = { dry: p.fadeDry, wet: p.fadeWet };
      const panned = (dest, wet, pan) => {
        if (!c.createStereoPanner) return { dry: dest, wet };
        const sp = c.createStereoPanner(); sp.pan.value = pan; sp.connect(dest);
        return { dry: sp, wet };
      };
      p.outL = panned(p.duck, p.duckWet, -0.62);
      p.outR = panned(p.duck, p.duckWet, 0.62);
      p.outWide = [p.outL, p.outMain, p.outR];
      p.drumPan = {};
      for (const k in DRUM_PAN) p.drumPan[k] = panned(p.fadeDry, p.fadeWet, DRUM_PAN[k]);
      p.voicing = null;
      return p;
    },

    songProgress() {
      const p = this.current();
      if (!p || !this.ctx) return null;
      return { name: p.song.name, bars: (this.ctx.currentTime - p.start) / (p.stepDur * (p.song.steps || 16)), len: p.song.bars || 0 };
    },
    current() {
      for (let i = this.players.length - 1; i >= 0; i--) if (!this.players[i].stopping) return this.players[i];
      return null;
    },

    playSong(idx, stage, rate) {
      this.init();
      if (!this.ctx) return;
      if (typeof idx === 'string') idx = Math.max(0, SONGS.findIndex((x) => x.name === idx));
      rate = rate || 1;
      const cur = this.current();
      if (cur && cur.idx === idx && cur.rate === rate) { this.setStage(stage || 0); return; }
      const now = this.ctx.currentTime;
      let startAt = now + 0.08;
      if (cur && now >= cur.start) {
        const bar = cur.stepDur * (cur.song.steps || 16);
        const el = now - cur.start;
        let tb = cur.start + Math.ceil(el / bar) * bar;
        if (tb - now < 0.35) tb += bar;
        startAt = tb;
        this.fadeOut(cur, tb, 1.6);
        this.riser(now, tb);
        this.drum('crash', tb, 1, this.sfxOut);
      } else if (cur) {
        this.fadeOut(cur, now, 0.3);
      }
      const p = this.makePlayer(idx, startAt, stage, rate);
      this.players.push(p);
      this.applyTone(stage || 0, startAt);
      this.delay.delayTime.setTargetAtTime(p.stepDur * 3, startAt, 0.05);
      this.delayR.delayTime.setTargetAtTime(p.stepDur * 2, startAt, 0.05);
    },

    fadeOut(p, at, dur) {
      p.stopping = true;
      p.stopAt = at;
      const t = Math.max(at, this.ctx.currentTime);
      for (const g of [p.fadeDry.gain, p.fadeWet.gain]) {
        g.cancelScheduledValues(t);
        g.setTargetAtTime(0.0001, t, dur / 4);
      }
      p.deadAt = t + dur + 0.5;
    },

    stopMusic(dur) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      for (const p of this.players) if (!p.stopping) this.fadeOut(p, now, dur || 1.5);
    },

    setStage(s) {
      const p = this.current();
      if (!p) return;
      p.stageTarget = Math.max(0, Math.min(5, s));
      this.applyTone(p.stageTarget);
    },

    setBuild(on) {
      if (this.build === !!on) return;
      this.build = !!on;
      const p = this.current();
      this.applyTone(p ? p.stageTarget : 0);
    },

    setBoost(n) {
      this.boost = n || 0;
      const p = this.current();
      this.applyTone(p ? p.stageTarget : 0);
    },

    applyTone(stage, at) {
      if (!this.ctx) return;
      if (this.zoneRise) return;
      let f = this.boost >= 2 || this.build ? 20000 : [1800, 3200, 5200, 9200, 15000, 20000][Math.max(0, Math.min(5, stage))];
      if (this.zone) f = 620;
      const t = Math.max(at || 0, this.ctx.currentTime);
      for (const node of [this.musicTone, this.wetTone]) {
        node.frequency.cancelScheduledValues(t);
        node.frequency.setTargetAtTime(f, t, this.zone ? 0.1 : 0.75);
      }
      const st = Math.max(0, Math.min(5, stage));
      const g = [0.56, 0.68, 0.82, 1.0, 1.18, 1.36][st] * (this.boost >= 2 || this.build ? 1.08 : 1);
      this.stageGain.gain.cancelScheduledValues(t);
      this.stageGain.gain.setTargetAtTime(g, t, 0.75);
    },

    tick() {
      const c = this.ctx;
      if (!c || c.state !== 'running') return;
      const ahead = c.currentTime + 0.12;
      for (const p of this.players) {
        if (p.next < c.currentTime - 0.25) {
          const skip = Math.ceil((c.currentTime - p.next) / p.stepDur);
          p.step += skip; p.next += skip * p.stepDur;
        }
        while (p.next < ahead && !(p.stopping && p.next > p.stopAt + 0.01)) {
          const swing = p.song.swing && (p.song.beat || 4) === 4 && p.step % 2 ? p.song.swing * p.stepDur : 0;
          this.scheduleStep(p, p.step, p.next + swing);
          p.step++;
          p.next += p.stepDur;
        }
        if (p.stopping && c.currentTime > p.deadAt) {
          p.dead = true;
          try { p.fadeDry.disconnect(); p.fadeWet.disconnect(); } catch (_) { /* ignore */ }
        }
      }
      this.players = this.players.filter((p) => !p.dead);
    },

    scheduleStep(p, step, t) {
      const S = p.song.steps || 16, Bt = p.song.beat || 4;
      const s16 = step % S;
      const bar = Math.floor(step / S);
      let entered = 0;
      if (s16 === 0) {
        const prev = p.stage;
        p.stage = p.stageTarget;
        if (p.stage > prev) entered = p.stage;
        if (p.stage < 3) p.chorusBar = null; else if (p.chorusBar == null) p.chorusBar = bar;
      }
      const stage = p.stage;
      const song = stage >= 5 ? (p.songUp || (p.songUp = Object.assign({}, p.song, { root: p.song.root + 2 }))) : p.song;
      const chorus = stage >= 3;
      const prog = chorus ? chorusProg(song) : (stage >= 2 && song.verseProg) || song.prog;
      const cbar = chorus && p.chorusBar != null ? bar - p.chorusBar : bar;
      const deg = prog[cbar % prog.length];
      if (s16 === 0) {
        p.chords.push({ t, deg });
        if (p.chords.length > 4) p.chords.shift();
      }
      const out = p.outMain;
      const climax = stage >= 5;
      const hot = climax || this.boost >= 2;
      const onBeat = s16 % Bt === 0;
      const dpan = (k) => p.drumPan[k] || p.outDrum;

      // 段落推進過門衝擊
      if (entered >= 2) {
        const east = song.epic === 'eastern' || song.gong;
        this.drum(east ? 'gong' : 'crash', t, 0.92, p.outDrum);
        this.drum(east ? 'taikoBig' : song.epic === 'orch' ? 'timpani' : 'kickHard', t, 1, p.outDrum);
        if (entered >= 3) this.pad(t, chordMidis(song, deg, 1, 3), p.stepDur * S, song.epic === 'synth' ? 'supersaw' : 'choir', p.outWide, 0.72);
      }

      // 和聲鋪底
      if (s16 === 0) p.voicing = voiceLead(chordMidis(song, deg, 0, song.ext ? 5 : undefined), p.voicing, song.root + 5);
      if (song.pad) {
        if (song.padSeq) {
          if (song.padSeq[s16] === 'x' && (stage >= 1 || s16 === 0)) this.pad(t, p.voicing, p.stepDur * 2.2, song.pad, p.outWide, 1);
        } else if (s16 === 0) this.pad(t, p.voicing, p.stepDur * S, song.pad, p.outWide, 1);
      }

      // 琶音 / 伴奏音型
      if (song.arp && song.arpSeq) {
        const ai = song.arpSeq[s16];
        if (ai >= 0) {
          const hv = 0.86 + Math.random() * 0.24 + (onBeat ? 0.08 : 0);
          const side = (s16 >> 1) % 2 ? p.outR : p.outL;
          this.pluck(t + Math.random() * 0.005, extTone(song, deg, ai, song.arpOct || 0), song.arp, side, (stage === 0 ? 0.84 : 1) * hv);
          if (hot || stage >= 4) {
            this.pluck(t + p.stepDur * 0.5, extTone(song, deg, ai + 2, (song.arpOct || 0) + 1), song.arp, side === p.outL ? p.outR : p.outL, 0.42);
          }
        }
      }

      // 低音
      if (stage >= 1 && song.bass) {
        if (song.bassSeq === 'walk') {
          if (onBeat) {
            const bi = s16 / Bt, nb = S / Bt;
            const nextDeg = prog[(cbar + 1) % prog.length];
            let m;
            if (bi === 0) m = degToMidi(song, deg, song.bassOct);
            else if (bi === nb - 1) m = degToMidi(song, nextDeg, song.bassOct) + (Math.random() < 0.5 ? -1 : 1);
            else m = degToMidi(song, deg + [0, 2, 4, 5][bi], song.bassOct);
            this.bassNote(t, m, p.stepDur * Bt * 0.9, song.bass, out);
          }
        } else if (song.bassSeq) {
          const ch = song.bassSeq[s16];
          if (ch && ch !== '.' && ch !== '-') {
            let len = 1;
            while (s16 + len < S && song.bassSeq[s16 + len] === '-') len++;
            const off = (SCALES[song.scale].length === 5 ? { R: 0, 5: 3, 3: 2, O: 5 } : { R: 0, 5: 4, 3: 2, O: 7 })[ch] || 0;
            this.bassNote(t, degToMidi(song, deg + off, song.bassOct), p.stepDur * len * 0.95, song.bass, out);
          }
        }
      }

      // 鼓組與側鏈壓縮（Sidechain Pump）
      for (const kind in song.drums) {
        const need = song.drumStage && song.drumStage[kind] != null ? song.drumStage[kind] : DRUM_STAGE[kind] != null ? DRUM_STAGE[kind] : 2;
        if (stage < need) continue;
        const ch = song.drums[kind][s16];
        if (!ch || ch === '.') continue;
        let v = ch === 'X' ? 1.25 : ch === 'o' ? 0.5 : 1;
        if (kind === 'hat' || kind === 'shaker' || kind === 'tamb' || kind === 'ride') v *= onBeat ? 1 : 0.62 + Math.random() * 0.18;
        this.drum(kind, t, v, dpan(kind));
        if ((kind === 'kick' || kind === 'kickHard' || kind === 'kickSoft') && song.pump) {
          for (const g of [p.duck.gain, p.duckWet.gain]) {
            g.cancelScheduledValues(t);
            g.setValueAtTime(0.46, t);
            g.linearRampToValueAtTime(1, t + p.stepDur * 2.8);
          }
        }
      }

      // 句尾齊喊重音
      if (song.accent && stage >= 2 && (chorus ? cbar : bar) % song.accent.every === (song.accent.at != null ? song.accent.at : song.accent.every - 1) && song.accent.steps.includes(s16)) {
        this.drum('kickHard', t, 1, p.outDrum); this.drum('clap', t, 1.1, p.outDrum);
        if (stage >= 3) this.pad(t, chordMidis(song, deg, 0, 3), p.stepDur * 1.5, 'stab', p.outWide, 0.9);
      }

      // 每 4/8 小節過門
      if (stage >= 2 && !this.build && bar % 8 === 7 && s16 >= S - Bt) {
        const d = song.drums || {};
        const kind = d.snare ? 'snare' : d.gated ? 'gated' : d.tanggu ? 'tanggu' : d.janggu ? 'jangguHi' : d.frame ? 'frame' : d.doum ? 'tek' : d.buk ? 'buk' : d.taikoBig ? 'taikoBig' : d.brush ? 'brush' : null;
        if (kind && ((s16 - (S - Bt)) % 2 === 0 || stage >= 3)) this.drum(kind, t, 0.45 + (s16 - (S - Bt)) * 0.13, dpan(kind));
      }

      // 副歌推進層
      if (chorus && song.drums && Object.keys(song.drums).length && !song.drums.bowl) {
        const big = song.drive ? 'kick' : song.epic === 'eastern' || song.gong ? 'taikoBig' : song.epic === 'orch' ? 'timpani' : 'tom';
        const every = stage >= 5 ? Bt : Bt * 2;
        if (s16 % every === 0 && !(song.drums[big] && song.drums[big][s16] === 'x')) this.drum(big, t, s16 === 0 ? 0.8 : 0.55, p.outDrum);
      }
      if (chorus && song.bass && song.bassSeq && song.bassSeq !== 'walk') {
        const ch = song.bassSeq[s16];
        if (ch && ch !== '.' && ch !== '-') this.bassNote(t, degToMidi(song, deg, song.bassOct + 1), p.stepDur * 0.88, song.bass, out);
      }

      // 環境質感（黑膠微噪 / 細雨 / 鐘鑼）
      if (song.lofi && Math.random() < 0.28) this.noise({ t: t + Math.random() * p.stepDur, freq: 2600, d: 0.004, peak: 0.014 + Math.random() * 0.024, out: p.outDrum });
      if (song.rain && s16 === 0) this.noise({ t, ftype: 'bandpass', freq: 2500, q: 0.4, a: 0.6, d: p.stepDur * (S + 1), peak: 0.04, out: p.outDrum, wet: 0.25 });
      if (song.gong && stage >= 3 && s16 === 0 && bar % 4 === 0) this.drum('gong', t, 0.95, p.outDrum);

      // 史詩高潮層
      const tri = chordMidis(song, deg, 0, 3);
      const half = S / 2;
      if (song.epic === 'orch' || song.epic === 'eastern') {
        const east = song.epic === 'eastern';
        if (stage >= 3 && s16 === 0) this.strings(t, tri.map((m) => m + 12), p.stepDur * S, [0, 0, 0, 0.62, 0.88, 1.12][stage], p.outWide);
        if (stage >= 3) {
          const hit = east ? s16 === 0 || (stage >= 4 && s16 === half) || (stage >= 5 && onBeat) : (s16 === 0 && (bar % 2 === 0 || stage >= 4)) || (stage >= 5 && s16 === half);
          if (hit) this.drum(east ? 'taikoBig' : 'timpani', t, s16 === 0 ? 1 : 0.72, p.outDrum);
        }
        if (!east && stage >= 4 && (s16 === 0 || (s16 === S - 2 && bar % 2 === 1))) this.brass(t, tri.map((m) => m + 12), p.stepDur * (s16 === 0 ? 3 : 2), stage >= 5 ? 1 : 0.72, out);
      } else if (song.epic === 'choir') {
        if (stage >= 3 && s16 === 0) this.pad(t, tri.map((m) => m + 12), p.stepDur * S, 'choir', p.outWide, [0, 0, 0, 0.8, 1.02, 1.22][stage]);
        if (stage >= 5 && s16 === 0) this.pad(t, [tri[0] + 24, tri[2] + 24], p.stepDur * S, 'glass', p.outWide, 0.82);
      } else if (song.epic === 'synth') {
        if (stage >= 3 && s16 % Bt === Bt / 2) this.pad(t, tri.map((m) => m + 12), p.stepDur * 1.5, 'stab', p.outWide, 0.56 + (stage - 3) * 0.16);
        if (stage >= 4 && bar % 8 === 7 && s16 === 0) this.riser(t, t + p.stepDur * S);
      }

      // 過關前鋪陳
      if (this.build) {
        if (song.drive || song.epic === 'orch' || song.epic === 'eastern') {
          const dense = s16 >= S * 0.75 ? 1 : s16 >= S / 2 ? 2 : 4;
          if (s16 % dense === 0) this.drum(song.epic === 'eastern' ? 'tanggu' : 'snare', t, 0.32 + 0.68 * (s16 / S), p.outDrum);
        }
        if (s16 === 0) this.riser(t, t + p.stepDur * S);
      }

      // 舞曲高潮鈸組
      if (song.drive && hot && stage >= 2) {
        const hatOn = song.drums.hat && song.drums.hat[s16] !== '.';
        if (!hatOn) this.drum('hat', t, s16 % 4 === 2 ? 0.8 : 0.45, dpan('hat'));
      }
      if (song.drive && climax && s16 === 0 && bar % 2 === 0) this.drum('crash', t, 0.6, p.outDrum);

      // 主旋律：前奏/主歌一 → 主歌二 → 副歌（專屬創作旋律）→ 最終副歌（升全音 + 疊高八度）
      const phrase = Math.floor(step / (S * 2));
      const sP = step % (S * 2);
      if (!chorus && song.leadSeq && (song.fixedMel || (stage >= 1 && (stage >= 2 || phrase % 2 === 0)))) {
        const seqs = song.verseSeq && stage >= 2 ? song.verseSeq : song.leadSeq;
        const motif = seqs[phrase % seqs.length];
        const lv = stage >= 2 ? 0.86 : 0.62;
        for (let i = 0; i < motif.length; i++) {
          const [st, d, len, acc] = motif[i];
          if (st !== sP) continue;
          this.leadNote(t, degToMidi(song, d, song.leadOct) + (acc || 0), p.stepDur * len * 0.93, song.lead, out, lv * (0.92 + Math.random() * 0.12));
        }
      }

      // 呼喊應援段
      const chantNow = song.chant && chorus && Math.floor(cbar / 8) % 2 === 1;
      if (chantNow) {
        if (onBeat) this.drum('clap', t, s16 % (Bt * 2) === Bt ? 1 : 0.72, p.outDrum);
        if (s16 === 12 || s16 === 14) {
          this.drum('kickHard', t, 1.1, p.outDrum); this.drum('tom', t, 0.82, p.outDrum);
          this.brass(t, chordMidis(song, deg, 1, 3), p.stepDur * 1.6, stage >= 5 ? 1 : 0.85, out);
          this.leadNote(t, degToMidi(song, deg + 7, song.leadOct - 1), p.stepDur * 1.4, 'choirLead', p.outL, 1);
        }
        if (s16 === 0 && cbar % 4 === 0) this.drum('crash', t, 0.8, p.outDrum);
      }

      if (chorus && !chantNow) {
        let notes;
        if (song.chorusSeq) {
          const m = song.chorusSeq[Math.floor(cbar / 2) % song.chorusSeq.length], off = (cbar % 2) * S;
          notes = m.filter(([st]) => st >= off && st < off + S).map(([st, d, len, acc]) => [st - off, d, len, acc]);
        } else notes = chorusBar(song, deg, cbar, S, Bt);
        for (const [st, d, len, acc] of notes) {
          if (st !== s16) continue;
          this.leadNote(t, degToMidi(song, d, song.leadOct) + (acc || 0), p.stepDur * len * 0.94, song.lead, out, 1);
          if (song.chorusVoice) this.leadNote(t, degToMidi(song, d, song.leadOct - 1) + (acc || 0), p.stepDur * len * 0.94, song.chorusVoice, p.outL, stage >= 4 ? 1 : 0.82);
          if (stage >= 4) this.leadNote(t, degToMidi(song, d, song.leadOct + 1) + (acc || 0), p.stepDur * len * 0.94, song.lead, p.outR, stage >= 5 ? 0.58 : 0.42);
        }
      }

      // 對位旋律（第 2 階與第 4 階以上呼應）
      if (song.counter && (stage === 2 || stage >= 4)) {
        const motif = song.counter.notes[phrase % song.counter.notes.length];
        for (const [st, d, len] of motif) {
          if (st === sP) this.leadNote(t, degToMidi(song, d, song.counter.oct || 0), p.stepDur * len * 0.9, song.counter.t, p.outR, stage >= 4 ? 0.48 : 0.56);
        }
      }
    },

    chordNow() {
      const p = this.current() || this.players[this.players.length - 1];
      if (!p || !this.ctx) return { song: SONGS[0], deg: 0 };
      const now = this.ctx.currentTime;
      let deg = p.song.prog[0];
      for (const ch of p.chords) if (ch.t <= now) deg = ch.deg;
      return { song: (p.stage >= 5 && p.songUp) || p.song, deg };
    },

    beatInfo() {
      const p = this.current();
      if (!p || !this.ctx || this.ctx.state !== 'running') return { phase: 0.5, beat: 0, drums: false, playing: false };
      const now = this.ctx.currentTime - (this.ctx.outputLatency || 0);
      const el = now - p.start;
      if (el < 0) return { phase: 0.5, beat: 0, drums: false, playing: false };
      const beats = el / (p.stepDur * (p.song.beat || 4));
      return { phase: beats % 1, beat: Math.floor(beats), drums: p.stage >= 2, playing: true, stage: p.stage, bpm: p.song.bpm };
    },

    nextGrid(div) {
      const p = this.current();
      const now = this.ctx.currentTime;
      if (!p || now < p.start) return now;
      const g = p.stepDur * (div || 1);
      return p.start + Math.ceil((now - p.start + 0.005) / g) * g;
    },

    riser(t0, t1) {
      const dur = Math.max(0.3, t1 - t0);
      const c = this.ctx;
      const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.4;
      f.frequency.setValueAtTime(280, t0); f.frequency.exponentialRampToValueAtTime(6800, t0 + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.13, t0 + dur); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.08);
      src.connect(f); f.connect(g); this.connectOut(g, this.sfxOut, 0.55);
      src.start(t0); src.stop(t0 + dur + 0.1);
    },

    // ---------- 升級版互動音效（依和弦取音 + 立體聲場） ----------
    play(name, d) {
      if (!this.ctx) return;
      d = d || {};
      const now = this.ctx.currentTime;
      const { song, deg } = this.chordNow();
      const out = this.sfxOut;
      const tone = (i, oct) => extTone(song, deg, i, oct);
      const pan = d.x != null ? Math.max(-0.55, Math.min(0.55, (d.x - 4.5) / 8)) : 0;
      switch (name) {
        case 'move': {
          // 依欄位位置對應和弦音階，左右移動就像輕撥水晶豎琴
          const colNote = d.x != null ? Math.max(0, Math.min(7, Math.round(d.x * 0.72))) : (this.sfxIdx = (this.sfxIdx + 1) % 6);
          this.synth({ t: now, f: mtof(tone(colNote, 2)), waves: [['triangle', 0, 0.82], ['sine', 0, 0.42, 2]], fm: [2, 0.45, 0.035], d: 0.068, peak: 0.042, out, pan, wet: 0.24 });
          this.noise({ t: now, ftype: 'highpass', freq: 5200, d: 0.012, peak: 0.016, out, pan });
          break;
        }
        case 'rotate':
          this.sfxIdx = (this.sfxIdx + 1) % 6;
          this.synth({ t: now, f: mtof(tone(this.sfxIdx, 1)), waves: [['sine', 0, 0.78], ['sine', 0, 0.3, 2]], fm: [3, 1.0, 0.08], d: 0.26, peak: 0.072, out, pan, wet: 0.46 });
          this.synth({ t: now + 0.022, f: mtof(tone(this.sfxIdx + 2, 2)), waves: [['sine', 0, 0.65]], fm: [2, 0.6, 0.09], d: 0.22, peak: 0.034, out, pan: pan * 0.85, wet: 0.56 });
          break;
        case 'hold':
          this.synth({ t: now, f: mtof(tone(0, 1)), waves: [['triangle', 0, 0.8], ['sine', 0, 0.3, 2]], d: 0.18, peak: 0.082, out, pan: -0.35, wet: 0.48 });
          this.synth({ t: now + 0.055, f: mtof(tone(2, 1)), waves: [['sine', 0, 0.85]], fm: [2, 0.7, 0.1], d: 0.26, peak: 0.078, out, pan: -0.25, wet: 0.54 });
          break;
        case 'lock':
          this.synth({ t: now, f: mtof(tone(0, -1)), waves: [['triangle', 0, 0.9], ['sine', 0, 0.4]], d: 0.1, peak: 0.13, out, pan });
          this.synth({ t: now, f: mtof(tone(2, 2)), waves: [['sine', 0, 0.55]], d: 0.14, peak: 0.026, out, pan, wet: 0.42 });
          this.noise({ t: now, ftype: 'bandpass', freq: 3200, q: 1.5, d: 0.022, peak: 0.045, out, pan });
          break;
        case 'hardDrop':
          this.noise({ t: now, freq: 5000, a: 0.001, d: 0.014, peak: 0.14, out, pan });
          this.synth({ t: now, f: 56, pitchFrom: 2.8, glide: 0.075, waves: [['sine', 0, 1], ['sine', 0, 0.32, 2]], d: 0.28, peak: 0.42, out, pan: pan * 0.4 });
          this.synth({ t: now, f: mtof(tone(0, -1)), waves: [['triangle', 0, 0.85]], fm: [2, 0.7, 0.08], d: 0.18, peak: 0.11, out, pan, wet: 0.24 });
          // Tetris Effect 招牌硬降星光和聲尾韻
          this.synth({ t: now + 0.018, f: mtof(tone(3, 2)), waves: [['sine', 0, 0.75]], fm: [3, 0.9, 0.12], d: 0.34, peak: 0.044, out, pan, wet: 0.62 });
          this.noise({ t: now, freq: 1600, d: 0.065, peak: 0.075, out, pan });
          break;
        case 'clear': {
          const n = d.lines || 0;
          const t0 = now;
          const cur = this.current();
          const step = Math.min(cur ? cur.stepDur : 0.11, 0.09);
          const start = Math.min(6, Math.max(0, d.combo || 0));
          const count = n >= 4 ? 9 : n + 3;
          for (let i = 0; i < count; i++) {
            const tt = t0 + i * step * (n >= 4 ? 0.44 : 0.85);
            const pPan = ((i / Math.max(1, count - 1)) * 2 - 1) * 0.62;
            this.synth({ t: tt, f: mtof(tone(start + i, 1)), waves: [['sine', 0, 0.75], ['triangle', 0, 0.22, 2]], fm: [3.0, 1.4, 0.28], d: 1.15, peak: 0.085, out, pan: pPan, wet: 0.72 });
          }
          // 連擊或雙行以上疊加空靈聖詠光感 Pad
          if (n >= 2 || (d.combo || 0) >= 2) {
            const notes = chordMidis(song, deg, 1, 3).concat([extTone(song, deg, 4 + Math.min(3, d.combo || 0), 1)]);
            this.pad(t0 + 0.02, notes, step * (n >= 4 ? 10 : 6), 'warm', out, 0.85 + Math.min(0.6, (d.combo || 0) * 0.12));
          }
          if (n >= 4 || d.tspin) {
            this.pad(t0, chordMidis(song, deg, 0, 4).concat([extTone(song, deg, 4, 0)]), step * 9, 'stab', out, 2.3);
            this.drum('crash', t0, 1.28, out);
            this.synth({ t: t0, f: 52, pitchFrom: 2.35, glide: 0.22, waves: [['sine', 0, 1], ['sine', 0, 0.28, 2]], d: 0.82, peak: 0.4, out });
          }
          if (d.tspin) this.noise({ t: now, ftype: 'bandpass', freq: 420, freqEnd: 5800, sweep: 0.34, q: 3.2, d: 0.38, peak: 0.09, out, wet: 0.58 });
          if (d.pc) {
            for (let i = 0; i < 14; i++) {
              this.synth({ t: t0 + 0.35 + i * step * 0.42, f: mtof(tone(i, 1)), waves: [['sine', 0, 0.82]], fm: [3, 1.65, 0.32], d: 1.45, peak: 0.08, out, pan: Math.sin(i) * 0.65, wet: 0.88 });
            }
          }
          break;
        }
        case 'tspinNoLines':
          this.noise({ t: now, ftype: 'bandpass', freq: 520, freqEnd: 3400, sweep: 0.22, q: 3.2, d: 0.26, peak: 0.065, out, wet: 0.45 });
          this.synth({ t: now, f: mtof(tone(1, 1)), waves: [['triangle', 0, 0.65]], fm: [2, 1.2, 0.14], d: 0.24, peak: 0.055, out, wet: 0.38 });
          break;
        case 'levelUp':
          for (let i = 0; i < 6; i++) this.synth({ t: now + i * 0.055, f: mtof(tone(i, 1)), waves: [['sine', 0, 0.8], ['triangle', 0, 0.2, 2]], fm: [2, 1.0, 0.2], d: 0.7, peak: 0.075, out, pan: (i / 5 - 0.5) * 0.7, wet: 0.65 });
          break;
        case 'gameOver':
          [0, -2, -5, -9].forEach((iv, i) => this.synth({ t: now + 0.3 + i * 0.32, f: mtof(69 + iv), waves: [['triangle', 0, 0.8], ['sine', 0, 0.3, 2]], d: 1.5, peak: 0.09, out, wet: 0.85 }));
          this.pad(now + 1.4, [45, 52, 57, 60], 2.6, 'warm', out, 1.25);
          break;
        case 'warp':
          this.riser(now, now + 1.4);
          this.synth({ t: now, f: 55, pitchFrom: 0.5, glide: 1.3, waves: [['sawtooth', -6, 0.4], ['sawtooth', 6, 0.4], ['sine', 0, 1]], cut: 320, cutEnv: 0.3, cutTime: 1.3, a: 1.2, s: 1, dur: 1.3, r: 0.1, peak: 0.13, out, wet: 0.35 });
          for (let i = 0; i < 8; i++) this.synth({ t: now + i * 0.16, f: mtof(tone(i, 1)), waves: [['sine', 0, 0.72]], fm: [3, 1.4, 0.25], d: 0.55, peak: 0.045 + i * 0.006, out, pan: (i % 2 ? 0.5 : -0.5), wet: 0.75 });
          break;
        case 'arrive':
          this.drum('taikoBig', now, 1.32, out);
          this.drum('timpani', now, 1.05, out);
          this.drum('crash', now, 1.4, out);
          this.synth({ t: now, f: 50, pitchFrom: 2.1, glide: 0.4, waves: [['sine', 0, 1], ['sine', 0, 0.28, 2]], d: 1.3, peak: 0.44, out });
          [0, 2, 4, 7, 9].forEach((i, k) => this.synth({ t: now + 0.04, f: mtof(tone(i, 1)), waves: [['sine', 0, 0.65], ['triangle', 0, 0.22, 2]], fm: [2, 1.1, 0.4], d: 2.3, peak: 0.065, out, pan: (k / 4 - 0.5) * 0.8, wet: 0.85 }));
          break;
        case 'goShout':
          [76, 79, 83, 88].forEach((m, i) => this.synth({ t: now + i * 0.036, f: mtof(m), waves: [['sawtooth', -7, 0.32], ['sawtooth', 7, 0.32]], cut: 3200, d: 0.55, peak: 0.055, out, pan: (i / 3 - 0.5) * 0.6, wet: 0.55 }));
          this.drum('kickHard', now, 1.05, out);
          break;
        case 'count':
          this.synth({ t: now, f: mtof(74), waves: [['sine', 0, 0.82]], fm: [2, 0.9, 0.14], d: 0.38, peak: 0.1, out, wet: 0.55 });
          break;
        case 'go':
          [74, 78, 81, 86].forEach((m, i) => this.synth({ t: now, f: mtof(m), waves: [['sine', 0, 0.8], ['triangle', 0, 0.22, 2]], fm: [2, 1.0, 0.25], d: 0.95, peak: 0.065, out, pan: (i / 3 - 0.5) * 0.6, wet: 0.66 }));
          break;
        case 'ui':
          this.synth({ t: now, f: mtof(tone(2, 2)), waves: [['sine', 0, 0.9]], fm: [3, 0.6, 0.04], d: 0.09, peak: 0.052, out, wet: 0.26 });
          break;
        case 'attack':
          this.noise({ t: now, ftype: 'bandpass', freq: 600, freqEnd: 6200, sweep: 0.25, q: 2.2, d: 0.32, peak: 0.075, out, wet: 0.45 });
          this.synth({ t: now, f: mtof(tone(0, 1)), pitchFrom: 0.5, glide: 0.18, waves: [['sawtooth', 0, 0.42]], cut: 2600, d: 0.32, peak: 0.055, out, wet: 0.45 });
          break;
        case 'warn':
          [0, 0.16].forEach((dt) => this.synth({ t: now + dt, f: mtof(52), waves: [['square', 0, 0.5]], cut: 950, d: 0.14, peak: 0.065, out }));
          break;
        case 'garbage':
          this.synth({ t: now, f: 52, pitchFrom: 2.3, glide: 0.24, waves: [['sine', 0, 1], ['sine', 0, 0.32, 2]], d: 0.48, peak: 0.44, out });
          this.noise({ t: now, freq: 920, d: 0.18, peak: 0.12, out });
          this.drum('tom', now, 0.92, out);
          break;
        case 'zoneStart':
          this.synth({ t: now, f: 96, pitchFrom: 2.4, glide: 0.68, waves: [['sine', 0, 1], ['triangle', 0, 0.34, 2]], d: 1.4, peak: 0.36, out, wet: 0.72 });
          this.pad(now + 0.04, chordMidis(song, deg, 1, 4), 2.2, 'warm', out, 1.3);
          [0, 2, 4, 7, 9].forEach((i, k) => this.synth({ t: now + k * 0.058, f: mtof(tone(i, 2)), waves: [['sine', 0, 0.85]], fm: [3, 1.4, 0.42], a: 0.2, d: 1.7, peak: 0.058, out, pan: (k / 4 - 0.5) * 0.78, wet: 0.94 }));
          break;
        case 'zoneLine': {
          const k = Math.min(20, d.total || 1);
          this.synth({ t: now, f: mtof(tone(k, 1)), waves: [['sine', 0, 0.84], ['triangle', 0, 0.18, 2]], fm: [3, 1.25, 0.3], d: 1.4, peak: 0.095, out, wet: 0.88 });
          this.synth({ t: now + 0.042, f: mtof(tone(k + 2, 2)), waves: [['sine', 0, 0.82]], fm: [2, 0.9, 0.25], d: 1.2, peak: 0.055, out, pan: Math.sin(k) * 0.45, wet: 0.9 });
          break;
        }
        case 'zoneEnd': {
          const n = Math.min(24, d.lines || 0);
          this.drum('taikoBig', now, 1.38, out);
          this.drum('crash', now, 1.48, out);
          this.drum('timpani', now + 0.02, 1.08, out);
          this.pad(now + 0.03, chordMidis(song, deg, 0, 4).concat([extTone(song, deg, 7, 1)]), 2.4, 'stab', out, 2.2);
          for (let i = 0; i < 7 + Math.floor(n / 2); i++) {
            this.synth({ t: now + i * 0.045, f: mtof(tone(i, 1)), waves: [['sine', 0, 0.78]], fm: [2.5, 1.3, 0.32], d: 1.85, peak: 0.068, out, pan: Math.sin(i * 0.9) * 0.65, wet: 0.88 });
          }
          break;
        }
        case 'win':
          [0, 2, 4, 7].forEach((i, k) => this.synth({ t: now + k * 0.085, f: mtof(tone(i, 1)), waves: [['sine', 0, 0.75], ['triangle', 0, 0.25, 2]], fm: [2, 1.0, 0.3], d: 1.35, peak: 0.085, out, pan: (k / 3 - 0.5) * 0.7, wet: 0.76 }));
          this.drum('crash', now + 0.28, 1.15, out);
          this.drum('taikoBig', now, 1.05, out);
          break;
      }
    },
  };

  root.LumenAudio = A;
})(typeof self !== 'undefined' ? self : this);
