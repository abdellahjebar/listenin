import { analyzeAudio, checkFile, computePeaks, MAX_AUDIO_BYTES } from './analyze';

const fileOf = (name: string, type: string, size = 1000) => {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
};

describe('checkFile (vérifications avant l’envoi, ADR 0012)', () => {
  it.each([
    ['morceau.mp3', 'audio/mpeg'],
    ['morceau.m4a', 'audio/x-m4a'],
    ['MORCEAU.MP3', ''],
  ])('accepte %s', (name, type) => {
    expect(checkFile(fileOf(name, type))).toBeNull();
  });

  it.each([
    ['morceau.wav', 'audio/wav'],
    ['morceau.flac', 'audio/flac'],
    ['notes.txt', 'text/plain'],
  ])('refuse le format de %s', (name, type) => {
    expect(checkFile(fileOf(name, type))).toContain('Format refusé');
  });

  it('refuse plus de 50 Mo', () => {
    expect(checkFile(fileOf('gros.mp3', 'audio/mpeg', MAX_AUDIO_BYTES + 1))).toContain('50 Mo');
  });
});

describe('computePeaks (forme d’onde au dépôt)', () => {
  it('1000 pics entre 0 et 1, le plus fort du morceau vaut 1', () => {
    const samples = Float32Array.from({ length: 8000 }, (_, i) => Math.sin(i / 50) * (i / 8000));

    const peaks = computePeaks([samples]);

    expect(peaks).toHaveLength(1000);
    expect(Math.max(...peaks)).toBe(1);
    expect(peaks.every((p) => p >= 0 && p <= 1)).toBe(true);
    // Le son monte : la fin est plus forte que le début.
    expect(peaks[990]!).toBeGreaterThan(peaks[10]!);
  });

  it('prend le plus fort de tous les canaux, arrondi au centième', () => {
    const left = Float32Array.from([0.1, 0.1, 0.1, 0.1]);
    const right = Float32Array.from([-0.8, 0.2, 0.4, -0.4]);

    expect(computePeaks([left, right], 4)).toEqual([1, 0.25, 0.5, 0.5]);
  });

  it('silence ou rien : des zéros', () => {
    expect(computePeaks([new Float32Array(100)], 3)).toEqual([0, 0, 0]);
    expect(computePeaks([], 2)).toEqual([0, 0]);
  });
});

describe('analyzeAudio', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('décode une fois à 8 kHz : durée et pics', async () => {
    const decode = vi.fn().mockResolvedValue({
      duration: 42,
      numberOfChannels: 1,
      getChannelData: () => Float32Array.from([0.2, 0.4]),
    });
    const contexts: unknown[][] = [];
    vi.stubGlobal(
      'OfflineAudioContext',
      class {
        constructor(...args: unknown[]) {
          contexts.push(args);
        }
        decodeAudioData = decode;
      },
    );

    const result = await analyzeAudio(new File(['son'], 'a.mp3'));

    expect(contexts[0]).toEqual([1, 1, 8000]);
    expect(result?.durationSeconds).toBe(42);
    expect(result?.peaks).toHaveLength(1000);
  });

  it('appareil incapable de décoder : null, le dépôt continue sans pics', async () => {
    vi.stubGlobal(
      'OfflineAudioContext',
      class {
        decodeAudioData = () => Promise.reject(new Error('EncodingError'));
      },
    );

    expect(await analyzeAudio(new File(['son'], 'a.mp3'))).toBeNull();
  });
});
