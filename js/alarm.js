function makeAlarm() {
  let audio = null;
  let oscillator = null;
  let sweepTimer = null;
  let buzzTimer = null;
  let lock = null;
  let on = false;

  function unlock() {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (Audio && !audio) audio = new Audio();
      if (audio && audio.state === "suspended") audio.resume();
    } catch (error) {
      audio = null;
    }
    if (navigator.wakeLock && !lock) {
      navigator.wakeLock.request("screen").then((held) => { lock = held; }).catch(() => {});
    }
  }

  function start(words) {
    if (on) return;
    on = true;
    if (audio) {
      const gain = audio.createGain();
      gain.gain.value = 0.3;
      oscillator = audio.createOscillator();
      oscillator.type = "sawtooth";
      oscillator.connect(gain).connect(audio.destination);
      const sweep = () => {
        const now = audio.currentTime;
        oscillator.frequency.setValueAtTime(600, now);
        oscillator.frequency.linearRampToValueAtTime(1200, now + 0.3);
        oscillator.frequency.linearRampToValueAtTime(600, now + 0.6);
      };
      sweep();
      sweepTimer = setInterval(sweep, 600);
      oscillator.start();
    }
    if (navigator.vibrate) {
      navigator.vibrate([400, 200, 400]);
      buzzTimer = setInterval(() => navigator.vibrate([400, 200, 400]), 1400);
    }
    if (window.speechSynthesis && words) {
      try {
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(words));
      } catch (error) {
        return;
      }
    }
  }

  function stop() {
    if (!on) return;
    on = false;
    clearInterval(sweepTimer);
    clearInterval(buzzTimer);
    if (oscillator) {
      try {
        oscillator.stop();
      } catch (error) {
        oscillator = null;
      }
      oscillator = null;
    }
    if (navigator.vibrate) navigator.vibrate(0);
  }

  function release() {
    stop();
    if (lock) {
      lock.release().catch(() => {});
      lock = null;
    }
  }

  return { unlock, start, stop, release, sounding: () => on };
}
