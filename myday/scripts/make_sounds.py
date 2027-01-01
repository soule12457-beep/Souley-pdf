"""Fabrique les sons de MyDay par synthèse : aucun enregistrement, donc aucun droit à demander.

    python3 scripts/make_sounds.py        (demande numpy et ffmpeg)

Les ambiances sont construites en boucle : le bruit est façonné dans le domaine des fréquences
(il est donc périodique) et chaque petit son qui dépasse la fin reprend au début.
"""
import pathlib
import subprocess
import wave

import numpy as np

RATE = 44100
# Durées qui tombent juste sur les blocs du format AAC et sur la milliseconde : le lecteur reboucle sans trou.
SHORT, LONG = 40.96, 61.44
OUT = pathlib.Path(__file__).resolve().parent.parent / 'assets' / 'sounds'
rng = np.random.default_rng(2026)


def noise(seconds, gain):
    """Bruit stéréo périodique ; `gain(f)` donne l'amplitude voulue à chaque fréquence."""
    n = round(seconds * RATE)
    f = np.fft.rfftfreq(n, 1 / RATE)
    shape = gain(np.maximum(f, 1.0))
    phases = rng.uniform(0, 2 * np.pi, (2, f.size))
    middle = rng.uniform(0, 2 * np.pi, f.size)
    # Une part commune aux deux oreilles évite une image sonore trop écartée au casque.
    spectrum = shape * (0.75 * np.exp(1j * phases) + 0.65 * np.exp(1j * middle))
    spectrum[:, 0] = 0
    out = np.fft.irfft(spectrum, n)
    return out / np.std(out)


def band(low, high, slope=0.0, order=2):
    """Filtre passe-bande doux, avec une pente en octaves (0 = blanc, -0.5 = rose, -1 = brun)."""
    return lambda f: (f / 1000) ** slope / np.sqrt((1 + (low / f) ** (2 * order)) * (1 + (f / high) ** (2 * order)))


def slow(seconds, period, depth):
    """Variation lente et périodique autour de 1."""
    n = round(seconds * RATE)
    f = np.fft.rfftfreq(n, 1 / RATE)
    spectrum = np.exp(1j * rng.uniform(0, 2 * np.pi, f.size)) * ((f > 0) & (f < 1 / period))
    curve = np.fft.irfft(spectrum, n)
    return 1 + depth * curve / np.max(np.abs(curve))


def place(track, sound, at, pan=0.0, gain=1.0):
    """Ajoute un son mono dans une boucle ; la fin déborde sur le début. `pan` va de -1 à 1."""
    index = (int(at * RATE) + np.arange(sound.size)) % track.shape[1]
    angle = (pan + 1) * np.pi / 4
    track[0, index] += sound * gain * np.cos(angle) * 1.41
    track[1, index] += sound * gain * np.sin(angle) * 1.41


def clock(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def burst(seconds, low, high, slope=0.0):
    return noise(seconds, band(low, high, slope))[0]


def echo(track, seconds=1.1, amount=0.25, high=3500):
    """Réverbération douce, calculée en boucle elle aussi."""
    n = track.shape[1]
    t = clock(seconds)
    tail = np.zeros((2, n))
    tail[:, : t.size] = rng.normal(size=(2, t.size)) * np.exp(-6 * t / seconds)
    f = np.fft.rfftfreq(n, 1 / RATE)
    wet = np.fft.irfft(np.fft.rfft(track) * np.fft.rfft(tail) / np.sqrt(1 + (f / high) ** 4), n)
    peak = np.max(np.abs(wet)) or 1
    return track + wet / peak * amount * np.max(np.abs(track))


def rain():
    s = SHORT
    out = noise(s, band(350, 7000, -0.35)) * slow(s, 5, 0.16) + 0.55 * noise(s, band(60, 420, -0.6))
    drops = np.zeros_like(out)
    for _ in range(int(s * 55)):
        t = clock(rng.uniform(0.008, 0.035))
        f = rng.uniform(900, 5200)
        drop = np.sin(2 * np.pi * f * t * (1 + rng.uniform(0, 3) * t)) * np.exp(-t * rng.uniform(140, 420))
        place(drops, drop, rng.uniform(0, s), rng.uniform(-0.9, 0.9), rng.uniform(0.15, 1) ** 2.2)
    return out + 2.6 * echo(drops, 0.35, 0.2, 6000)


def white():
    return noise(SHORT, band(25, 15000, 0.0, 1))


def fan():
    s = SHORT
    t = clock(s)
    air = noise(s, band(70, 1500, -0.55, 1))

    def tone(f, phase=0.0):
        # Un nombre entier de tours dans la boucle, sinon elle claquerait au raccord.
        return np.sin(2 * np.pi * round(f * s) / s * t + phase)

    blades = 1 + 0.10 * tone(23) + 0.05 * tone(0.35)
    hum = sum(a * tone(f, p) for f, a, p in [(92, 0.34, 0), (184, 0.16, 1), (276, 0.07, 2), (50, 0.12, 0.5)])
    return air * blades + hum * (1 + 0.06 * tone(0.35))


def bird(kind):
    """Un chant : quelques notes sifflées dont la hauteur glisse."""
    notes = []
    base = {'mésange': 3600, 'merle': 2100, 'pinson': 4300}[kind]
    count = {'mésange': rng.integers(4, 8), 'merle': rng.integers(3, 6), 'pinson': rng.integers(6, 12)}[kind]
    for i in range(count):
        length = {'mésange': 0.11, 'merle': rng.uniform(0.12, 0.3), 'pinson': 0.055}[kind]
        t = clock(length)
        x = t / length
        if kind == 'mésange':
            f = np.full_like(t, base * (1.25 if i % 2 else 1.0))
        elif kind == 'merle':
            f = base * rng.uniform(0.8, 1.35) * (1 + rng.uniform(-0.12, 0.12) * np.sin(np.pi * x * 1.5))
        else:
            f = base * (1 - 0.03 * i) * (1.18 - 0.3 * x)
        tone = np.sin(2 * np.pi * np.cumsum(f) / RATE) + 0.12 * np.sin(4 * np.pi * np.cumsum(f) / RATE)
        notes += [tone * np.sin(np.pi * x) ** 1.3, np.zeros(int(RATE * (0.03 if kind == 'pinson' else rng.uniform(0.04, 0.12))))]
    return np.concatenate(notes)


def nature():
    s = LONG
    stream = noise(s, band(300, 3200, -0.45)) * slow(s, 1.2, 0.22)
    wind = noise(s, band(90, 700, -0.7)) * slow(s, 7, 0.75)
    water = np.zeros_like(stream)
    for _ in range(int(s * 22)):
        t = clock(rng.uniform(0.02, 0.07))
        f = rng.uniform(450, 1500)
        place(water, np.sin(2 * np.pi * f * t * (1 + 5 * t)) * np.sin(np.pi * t / t[-1]) ** 2,
              rng.uniform(0, s), rng.uniform(-0.6, 0.6), rng.uniform(0.1, 1) ** 2)
    birds = np.zeros_like(stream)
    at = 2.0
    while at < s - 2:
        kind = rng.choice(['mésange', 'merle', 'pinson'], p=[0.35, 0.4, 0.25])
        side, far = rng.uniform(-0.85, 0.85), rng.uniform(0.25, 1)
        for repeat in range(rng.integers(1, 3)):
            place(birds, bird(kind), at + repeat * 1.3, side, far)
        at += rng.uniform(3.2, 7.5)
    return 0.62 * stream + 0.42 * wind + 0.7 * water + 1.35 * echo(birds, 1.6, 0.35)


def page():
    """Une page tournée : le papier frotte, puis se pose."""
    length = rng.uniform(0.45, 0.8)
    t = clock(length)
    x = t / length
    rustle = burst(length, 1300, 8500) * (np.sin(np.pi * x ** 0.7) ** 2) * (0.55 + 0.45 * np.abs(np.sin(2 * np.pi * rng.uniform(5, 9) * x)))
    flap = burst(length, 250, 1800) * np.exp(-((x - 0.82) / 0.05) ** 2) * 1.2
    return rustle * 0.6 + flap


def writing():
    """Quelques mots au crayon."""
    parts = []
    for _ in range(rng.integers(7, 16)):
        length = rng.uniform(0.05, 0.17)
        x = clock(length) / length
        parts += [burst(length, 2200, 7000) * np.sin(np.pi * x) ** 1.5 * rng.uniform(0.4, 1), np.zeros(int(RATE * rng.uniform(0.02, 0.11)))]
    return np.concatenate(parts)


def step():
    t = clock(0.16)
    return np.sin(2 * np.pi * 78 * t * (1 - t)) * np.exp(-t * 34) + 0.10 * burst(0.16, 200, 1300) * np.exp(-t * 60)


def library():
    s = LONG
    room = noise(s, band(45, 900, -0.8)) * slow(s, 9, 0.2)
    life = np.zeros_like(room)
    for at in np.arange(3, s - 2, 6.3) + rng.uniform(-1.6, 1.6, 9):
        place(life, page(), at, rng.uniform(-0.8, 0.8), rng.uniform(0.15, 0.42))
    for at in (8.5, 21, 37.5, 52):
        place(life, writing(), at, rng.uniform(-0.6, 0.6), rng.uniform(0.09, 0.17))
    for start, pan in ((13.5, -0.8), (43.0, 0.8)):
        for i in range(9):
            place(life, step(), start + i * 0.61 + rng.uniform(-0.02, 0.02), pan * (1 - i / 4.5), 0.75 - 0.05 * abs(i - 4))
    return 0.62 * room + 1.5 * echo(life, 1.5, 0.3, 2600)


def chime(notes):
    """Notes de carillon douces : attaque adoucie et harmoniques qui s'éteignent vite."""
    out = np.zeros(int((notes[-1][1] + 1.7) * RATE))
    for f, at, gain in notes:
        t = clock(1.7)
        tone = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * d) for k, a, d in [(1, 1, 3.0), (2, 0.28, 5), (3.01, 0.10, 8), (5.4, 0.03, 14)])
        tone *= np.minimum(1, t / 0.012) * np.minimum(1, (1.7 - t) / 0.15) * gain
        start = int(at * RATE)
        out[start : start + t.size] += tone
    return np.stack([out])


def save(name, data, level=None, peak=0.89):
    """`level` règle l'intensité moyenne, pour que les ambiances se valent à volume égal."""
    if level is not None:
        data = data / np.std(data) * 10 ** (level / 20)
        # Les crêtes isolées sont arrondies plutôt que coupées net.
        data = peak * np.tanh(data / peak)
    else:
        data = data / np.max(np.abs(data)) * peak
    path = OUT / f'{name}.wav'
    with wave.open(str(path), 'wb') as file:
        file.setnchannels(data.shape[0])
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes((data.T * 32767).round().astype('<i2').tobytes())
    if level is not None:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', path, '-c:a', 'aac', '-b:a', '112k', '-map_metadata', '-1', '-movflags', '+faststart', path.with_suffix('.m4a')], check=True)
        path.unlink()


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    save('pluie', rain(), -24.5)
    save('bruit_blanc', white(), -25.5)
    save('ventilateur', fan(), -21.5)
    save('nature', nature(), -23)
    save('bibliotheque', library(), -25.5)
    # Do puis sol pour commencer ; sol, mi, do pour finir.
    save('focus_debut', chime([(523.25, 0, 0.8), (783.99, 0.16, 1)]), peak=0.5)
    save('focus_fin', chime([(783.99, 0, 0.9), (659.26, 0.2, 0.9), (1046.5, 0.42, 1)]), peak=0.55)
