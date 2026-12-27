"""Takes Kural's own voice out of the microphone, so that he can talk over it with open loudspeakers.

Why not the browser's echo cancellation: it takes the echo out completely, but with it nearly everything he says at the same
time (measured, docs/2.0/voice-loud.md: the first 1 to 2.5 seconds of his sentence were gone). Kural knows exactly what it
plays, so this one only subtracts what the loudspeaker made of it, and leaves his voice as it was.

A partitioned frequency-domain Kalman filter (Enzner and Vary 2006; Kuech 2014): it learns the way from the loudspeaker to
the microphone while Kural speaks, and hardly unlearns when he talks at the same time. How late the echo comes (the system's
buffers, Bluetooth) is found by itself from the two signals.
"""
import numpy as np

RATE = 16000
B = 256                 # one block: 16 ms
PARTS = 16              # the filter's length: 256 ms
SPAN = RATE             # the echo may come up to this much later than the sound was handed over
LOOK = 32768            # what is compared to find out how late it comes: 2 s
QUIET = 1e-4            # below this level Kural says nothing
SURE = 20               # how clear the peak must be before a delay is believed
BETTER = 0.7            # of what is left in the microphone
STEP, FAR = 4096, 800    # a small step of the delay is looked for in the last 256 ms, up to 50 ms either way
A, KEEP = 0.9998, 0.8   # how fast the room may change; how fast the level of everything else is followed


class Echo:
    def __init__(self):
        self.ref = np.zeros(SPAN + LOOK + B, dtype=np.float32)     # what Kural played, newest at the end
        self.mic = np.zeros(LOOK, dtype=np.float32)
        self.late = 0           # samples the echo is late; the filter begins a little before
        self.found = self.changed = False
        self.cross = None
        self.count = 0
        self.active = 0         # blocks since Kural was last heard in the reference
        self.clear()
        self.mix = self.left = self.told = 0.0      # this block: the level of the microphone, what is left of it, what was taken out

    def clear(self):
        n = B + 1
        self.X = np.zeros((PARTS, n), dtype=np.complex64)
        self.W = np.zeros((PARTS, n), dtype=np.complex64)
        self.P = np.full((PARTS, n), 1.0, dtype=np.float32)
        self.S = np.full(n, 1e-2, dtype=np.float32)
        self.say = np.zeros(STEP, dtype=np.float32)                # the echo as the filter expects it

    def block(self, d, r):
        """d: the microphone, r: what Kural plays, B samples each -> the microphone without Kural."""
        self.ref[:-B] = self.ref[B:]
        self.ref[-B:] = r
        self.mic[:-B] = self.mic[B:]
        self.mic[-B:] = d
        self.active = 0 if float(np.sqrt(np.mean(r * r))) > QUIET else self.active + 1
        self.count += 1
        if self.count % 12 == 0 and self.active < 32:
            self._look()
        end = len(self.ref) - self.late
        return self._take(d, self.ref[end - 2 * B:end])

    def _take(self, d, x):
        self.X[1:] = self.X[:-1]
        self.X[0] = np.fft.rfft(x)
        X2 = np.abs(self.X) ** 2
        self.mix = float(np.mean(d * d))
        self.say[:-B] = self.say[B:]
        self.say[-B:] = 0
        if not self.found or X2.sum(axis=0).max() < 1e-3:        # nothing to take out, nothing to learn
            self.left, self.told = self.mix, 0.0
            return d
        y = np.fft.irfft(np.sum(self.W * self.X, axis=0))[B:].astype(np.float32)
        e = d - y
        self.say[-B:] = y
        if float(np.mean(e * e)) > 0.05 * float(np.mean(y * y)) and self._step():
            y = self.say[-B:].copy()
            e = d - y
        E = np.fft.rfft(np.concatenate([np.zeros(B, dtype=np.float32), e]))
        self.S = KEEP * self.S + (1 - KEEP) * np.abs(E) ** 2
        mu = self.P / (np.sum(self.P * X2, axis=0) + 2 * self.S + 1e-6)
        g = np.fft.irfft(mu * np.conj(self.X) * E, axis=1)
        g[:, B:] = 0
        self.W = (self.W + np.fft.rfft(g, axis=1)).astype(np.complex64)
        self.P = np.clip(A * A * (1 - 0.5 * mu * X2) * self.P + (1 - A * A) * np.abs(self.W) ** 2, 1e-10, 10).astype(np.float32)
        self.left, self.told = float(np.mean(e * e)), float(np.mean(y * y))
        return e if self.left <= self.mix * 1.5 else d            # never louder than without it

    def again(self, n, fit=0):
        """The last n blocks once more with what is known by now: what he said while the way was still being learned.
        fit: the way is first made better for exactly these blocks, in so many steps (least squares, conjugate gradients)."""
        d, m = self.mic[-n * B:], 1 << 17
        if not self.found:
            return d.copy(), np.zeros(n, dtype=np.float32)
        end = len(self.ref) - self.late
        x = self.ref[max(0, end - n * B - B * PARTS):end]
        way = np.fft.irfft(self.W, axis=1)[:, :B].reshape(-1)
        F, at, size = np.fft.rfft(x, m), slice(len(x) - n * B, len(x)), len(way)
        said = lambda h: np.fft.irfft(F * np.fft.rfft(h, m), m)[at]  # noqa: E731
        y = said(way)
        if fit:
            def back(e):
                z = np.zeros(m)
                z[at] = e
                return np.fft.irfft(np.conj(F) * np.fft.rfft(z), m)[:size]

            easy = 1e-3 * float(np.dot(x, x)) + 1e-9
            e = d - y
            g = back(e)
            p, gg = g, float(np.dot(g, g))
            for _ in range(fit):
                q = said(p)
                a = gg / (float(np.dot(q, q)) + easy * float(np.dot(p, p)) + 1e-12)
                way, e = way + a * p, e - a * q
                g = back(e) - easy * way
                new = float(np.dot(g, g))
                p, gg = g + new / (gg + 1e-12) * p, new
            y = said(way)
            self._take_way(way)                                    # and from here on
        y = y.astype(np.float32)
        return d - y, np.mean(y.reshape(n, B) ** 2, axis=1)

    def _step(self):
        """The browser and the sound system drop or add a few milliseconds now and then (after a pause, when the computer is busy).
        The way is still right then, only its delay isn't: found at once instead of learned again, or Kural would hear itself."""
        d, y = self.mic[-STEP:], self.say
        E, Y, D = d - y, float(np.dot(y, y)), float(np.dot(d, d))
        if Y < STEP * 1e-7 or np.count_nonzero(y[:B]) == 0:
            return False
        n = STEP * 2
        c = np.fft.irfft(np.fft.rfft(d, n) * np.conj(np.fft.rfft(y, n)), n)
        c = np.concatenate([c[-FAR:], c[:FAR + 1]])
        i = int(np.argmax(c))
        k = i - FAR
        if abs(k) < 2 or self.late + k < 0 or c[i] <= 0 or D - c[i] ** 2 / Y > 0.1 * min(D, float(np.dot(E, E))):
            return False
        self.late += k
        end = len(self.ref) - self.late
        for p in range(PARTS):
            self.X[p] = np.fft.rfft(self.ref[end - (p + 2) * B:end - p * B])
        x = self.ref[end - STEP - B * PARTS:end]
        way = np.fft.irfft(self.W, axis=1)[:, :B].reshape(-1)
        m = 16384
        self.say = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(way, m), m)[len(x) - STEP:len(x)].astype(np.float32)
        self.cross = None
        return True

    def _take_way(self, h):
        self.W = np.fft.rfft(np.pad(h.reshape(PARTS, B), ((0, 0), (0, B))), axis=1).astype(np.complex64)
        self.P = np.clip(np.abs(self.W) ** 2 * 0.1, 1e-6, 1).astype(np.float32)

    def _look(self):
        """The last two seconds at once: how late the echo comes, and the whole way it takes. Much quicker than learning block by
        block, so it is taken whenever it explains what was heard clearly better than what was learned."""
        n = LOOK * 2
        M, R = np.fft.rfft(self.mic, n), np.fft.rfft(self.ref[-LOOK:], n)
        C, power = M * np.conj(R), np.abs(R) ** 2
        white = C / (np.abs(C) + 1e-9)
        self.cross = white if self.cross is None else 0.6 * self.cross + 0.4 * white
        c = np.fft.irfft(self.cross)[:SPAN]
        i = int(np.argmax(np.abs(c)))
        self.sharp = float(abs(c[i]) / (np.std(c) + 1e-9))
        if self.sharp >= SURE and not (self.found and self.late <= i <= self.late + B * PARTS // 2):
            self.found, self.changed, self.late = True, True, max(0, i - 160)
            self.clear()
        if not self.found:
            return
        h = np.fft.irfft(C / (power + 0.003 * power.mean()), n)[self.late:self.late + B * PARTS]
        end, m = len(self.ref) - self.late, RATE // 2
        x, d = self.ref[max(0, end - m - B * PARTS):end], self.mic[-m:]
        F = np.fft.rfft(x, n)
        old = np.fft.irfft(self.W, axis=1)[:, :B].reshape(-1)
        left = lambda way: float(np.mean((d - np.fft.irfft(F * np.fft.rfft(way, n), n)[len(x) - m:len(x)]) ** 2))  # noqa: E731
        if left(h) < BETTER * left(old):
            self._take_way(h)
