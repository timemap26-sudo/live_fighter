// 動物大亂鬥的陣容。規則和街頭亂鬥一樣，只是過來找你打的換成動物。
// 欄位和 street.js 的 PEDS 相同；cry：叫聲，每一段是 [起始音高, 結束音高, 秒數, 音量, 波形, 延遲]
export const ANIMALS = [
  { id: 'penguin', name: '企鵝', hp: 20, pts: 200, n: 3, moves: ['jab'], cry: [[520, 430, 0.12, 0.16, 'square'], [560, 400, 0.18, 0.16, 'square', 0.15]] },
  { id: 'rabbit', name: '兔子', hp: 20, pts: 250, n: 4, moves: ['kick', 'jab'], cry: [[1100, 1500, 0.09, 0.16, 'triangle'], [1200, 1600, 0.09, 0.16, 'triangle', 0.12]] },
  { id: 'rooster', name: '公雞', hp: 22, pts: 250, n: 3, moves: ['kick', 'jab'], cry: [[600, 900, 0.12, 0.1, 'sawtooth'], [900, 1050, 0.14, 0.1, 'sawtooth', 0.13], [1100, 620, 0.42, 0.1, 'sawtooth', 0.28]] },
  { id: 'cat', name: '橘貓', hp: 23, pts: 250, n: 4, moves: ['jab', 'hook'], cry: [[620, 900, 0.14, 0.16, 'triangle'], [900, 480, 0.3, 0.16, 'triangle', 0.13]] },
  { id: 'goose', name: '大白鵝', hp: 25, pts: 300, n: 3, moves: ['jab', 'kick'], cry: [[330, 290, 0.14, 0.12, 'sawtooth'], [350, 270, 0.2, 0.12, 'sawtooth', 0.19]] },
  { id: 'dog', name: '柴犬', hp: 26, pts: 300, n: 4, moves: ['jab', 'cross'], cry: [[480, 240, 0.1, 0.24, 'triangle'], [500, 230, 0.12, 0.24, 'triangle', 0.17]] },
  { id: 'monkey', name: '獼猴', hp: 28, pts: 350, n: 3, moves: ['hook', 'jab', 'kick'], cry: [[700, 1100, 0.09, 0.14, 'triangle'], [700, 1200, 0.09, 0.14, 'triangle', 0.11], [800, 1400, 0.14, 0.14, 'triangle', 0.22]] },
  { id: 'pig', name: '山豬', hp: 34, pts: 400, n: 3, moves: ['cross', 'hook'], cry: [[160, 110, 0.13, 0.16, 'sawtooth'], [180, 100, 0.2, 0.16, 'sawtooth', 0.17]] },
  { id: 'panda', name: '貓熊', hp: 40, pts: 500, n: 2.5, max: 2, moves: ['cross', 'hook', 'jab'], cry: [[300, 200, 0.25, 0.22, 'triangle']] },
  { id: 'croc', name: '鱷魚', hp: 44, pts: 700, n: 2, max: 2, moves: ['jab', 'hook', 'cross'], say: '鱷魚來了，小心大嘴', cry: [[95, 55, 0.5, 0.22, 'sawtooth']] },
  { id: 'bull', name: '水牛', hp: 50, pts: 800, n: 2, max: 2, moves: ['cross', 'hook'], say: '水牛衝過來了', cry: [[150, 190, 0.18, 0.16, 'sawtooth'], [190, 105, 0.5, 0.16, 'sawtooth', 0.17]] },
  { id: 'kangaroo', name: '袋鼠', hp: 46, pts: 1000, n: 2.2, max: 2, tough: true, moves: ['kick', 'cross', 'hook', 'kick'], say: '袋鼠來了，拳腳都很快', cry: [[240, 320, 0.1, 0.2, 'triangle'], [260, 340, 0.1, 0.2, 'triangle', 0.13]] },
  { id: 'tiger', name: '老虎', hp: 50, pts: 1200, n: 1.6, max: 1, tough: true, moves: ['hook', 'cross', 'upper'], say: '老虎來了，很能打', cry: [[190, 70, 0.6, 0.2, 'sawtooth'], [95, 45, 0.6, 0.3, 'triangle']] },
  { id: 'bear', name: '台灣黑熊', hp: 58, pts: 1500, n: 1.6, max: 1, tough: true, moves: ['hook', 'cross', 'upper'], say: '台灣黑熊來了，很能打', cry: [[130, 60, 0.7, 0.22, 'sawtooth']] },
  { id: 'gorilla', name: '大猩猩', hp: 64, pts: 1800, n: 1.3, max: 1, tough: true, moves: ['cross', 'hook', 'upper'], say: '大猩猩來了，拳頭超重', cry: [[110, 80, 0.12, 0.4, 'triangle'], [110, 80, 0.12, 0.4, 'triangle', 0.14], [110, 80, 0.12, 0.4, 'triangle', 0.28], [170, 90, 0.4, 0.16, 'sawtooth', 0.4]] },
  { id: 'lion', name: '獅子王', hp: 60, pts: 2500, n: 1.2, max: 1, tough: true, moves: ['cross', 'hook', 'upper', 'kick'], say: '獅子王來了，很能打', cry: [[160, 210, 0.2, 0.2, 'sawtooth'], [210, 60, 0.8, 0.2, 'sawtooth', 0.18]] },
  { id: 'elephant', name: '大象', hp: 85, pts: 3000, n: 1, max: 1, tough: true, moves: ['cross', 'kick', 'hook'], say: '大象來了，超級耐打', cry: [[420, 780, 0.2, 0.13, 'sawtooth'], [780, 560, 0.5, 0.13, 'sawtooth', 0.19]] },
];
