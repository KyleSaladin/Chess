let audioContext = null;
let soundEnabled = true;

function getAudioContext() {
    if (audioContext) return audioContext;

    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
        console.warn("Web Audio is unavailable; sound effects are disabled.");
        soundEnabled = false;
        return null;
    }

    audioContext = new AudioContextConstructor();
    return audioContext;
}

function playTone(context, frequency, endFrequency, duration, startTime, type, volume) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, startTime);
    oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration);
}

export function setSoundEnabled(enabled) {
    soundEnabled = enabled;
}

export function unlockSound() {
    if (!soundEnabled) return;

    const context = getAudioContext();
    if (context && context.state === "suspended") {
        context.resume().catch(error => {
            console.error("Could not enable game audio:", error);
        });
    }
}

export function playMoveSound({ captured = false, check = false } = {}) {
    if (!soundEnabled) return;

    const context = getAudioContext();
    if (!context) return;

    const now = context.currentTime;
    if (captured) {
        playTone(context, 260, 150, 0.12, now, "triangle", 0.075);
    } else {
        playTone(context, 520, 310, 0.07, now, "triangle", 0.045);
    }

    if (check) {
        const checkStart = now + (captured ? 0.14 : 0.1);
        playTone(context, 660, 590, 0.12, checkStart, "sine", 0.055);
        playTone(context, 880, 790, 0.12, checkStart + 0.09, "sine", 0.055);
    }
}
