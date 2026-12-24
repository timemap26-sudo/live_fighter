// 用裝置內建的語音把嗆聲唸出來，不需要音檔。沒有中文語音時安靜，只留文字。
const synth = globalThis.speechSynthesis;

export class Voice {
  // iOS 要在點擊當下先說過一次，之後才能自己開口
  unlock() {
    if (this.ready || !synth || !globalThis.SpeechSynthesisUtterance) return;
    this.ready = true;
    const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'zh-TW';
    synth.speak(u);
  }

  // 台灣中文優先，其次其他中文；優先用裝置上的，離線也能說
  pick() {
    const code = v => v.lang.replace('_', '-').toLowerCase();
    const rank = v => (code(v).startsWith('zh-tw') || code(v).includes('hant-tw') ? 0 : /^zh-(cn|hans)/.test(code(v)) ? 2 : 4) + (v.localService ? 0 : 1);
    return synth.getVoices().filter(v => /^(zh|cmn)/.test(code(v))).sort((a, b) => rank(a) - rank(b))[0];
  }

  say(text, [pitch, rate] = [1, 1]) {
    if (!synth || !this.ready) return;
    const v = this.pick();
    if (!v && synth.getVoices().length) return;
    this.hush();
    const u = this.now = new SpeechSynthesisUtterance(text);      // 留著參照，不然有的瀏覽器會說到一半被回收
    if (v) u.voice = v;
    u.lang = v?.lang || 'zh-TW'; u.pitch = pitch; u.rate = rate; u.volume = 1;
    synth.speak(u);
  }

  hush() { if (synth?.speaking || synth?.pending) synth.cancel(); }
}
