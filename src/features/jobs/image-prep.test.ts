import { IMAGE_MAX_EDGE_PX, MAX_IMAGE_BYTES } from '@contracts/ai-api';
import { base64Bytes, fitsLimit, JPEG_QUALITY, prepareImage, resizeFor, RETRY_JPEG_QUALITY } from './image-prep';

const mockCalls: { resize: unknown[]; save: { compress?: number }[]; released: number } = { resize: [], save: [], released: 0 };
let mockOutputs: (string | undefined)[] = [];

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png' },
  ImageManipulator: {
    manipulate: () => {
      const context = {
        resize: (size: unknown) => {
          mockCalls.resize.push(size);
          return context;
        },
        release: () => mockCalls.released++,
        renderAsync: async () => ({
          saveAsync: async (opts: { compress?: number }) => {
            mockCalls.save.push(opts);
            return { uri: 'file://out.jpg', width: 723, height: 1568, base64: mockOutputs.shift() };
          },
          release: () => mockCalls.released++,
        }),
      };
      return context;
    },
  },
}));

const b64OfBytes = (n: number) => 'A'.repeat(Math.ceil(n / 3) * 4);

beforeEach(() => {
  mockCalls.resize = [];
  mockCalls.save = [];
  mockCalls.released = 0;
  mockOutputs = [];
});

describe('resizeFor', () => {
  it('scales the long edge down to the limit', () => {
    expect(resizeFor(1179, 2556)).toEqual({ height: IMAGE_MAX_EDGE_PX });
    expect(resizeFor(2556, 1179)).toEqual({ width: IMAGE_MAX_EDGE_PX });
    expect(resizeFor(2000, 2000)).toEqual({ width: IMAGE_MAX_EDGE_PX });
  });
  it('never upscales and skips unknown sizes', () => {
    expect(resizeFor(720, 1280)).toBeNull();
    expect(resizeFor(IMAGE_MAX_EDGE_PX, 100)).toBeNull();
    expect(resizeFor(undefined, 2000)).toBeNull();
    expect(resizeFor(0, 0)).toBeNull();
  });
});

describe('size checks', () => {
  it('computes decoded size from base64', () => {
    expect(base64Bytes('QUJD')).toBe(3);
    expect(base64Bytes('QUI=')).toBe(2);
    expect(base64Bytes('QQ==')).toBe(1);
  });
  it('checks MAX_IMAGE_BYTES', () => {
    expect(fitsLimit(b64OfBytes(MAX_IMAGE_BYTES - 3))).toBe(true);
    expect(fitsLimit(b64OfBytes(MAX_IMAGE_BYTES + 3))).toBe(false);
  });
});

describe('prepareImage', () => {
  it('downscales and encodes JPEG at the default quality', async () => {
    mockOutputs = ['/9j/AAAA'];
    const out = await prepareImage({ uri: 'file://a.png', width: 1179, height: 2556 });
    expect(mockCalls.resize).toEqual([{ height: IMAGE_MAX_EDGE_PX }]);
    expect(mockCalls.save).toEqual([{ format: 'jpeg', compress: JPEG_QUALITY, base64: true }]);
    expect(out).toEqual({ mediaType: 'image/jpeg', base64: '/9j/AAAA', bytes: 6, width: 723, height: 1568 });
    expect(mockCalls.released).toBe(2);
  });
  it('does not resize small images and strips a data URI prefix', async () => {
    mockOutputs = ['data:image/jpeg;base64,/9j/AAAA'];
    const out = await prepareImage({ uri: 'file://a.jpg', width: 720, height: 1280 });
    expect(mockCalls.resize).toEqual([]);
    expect(out.base64).toBe('/9j/AAAA');
  });
  it('retries once at lower quality when too big', async () => {
    mockOutputs = [b64OfBytes(MAX_IMAGE_BYTES + 100), '/9j/AAAA'];
    const out = await prepareImage({ uri: 'file://a.jpg', width: 4000, height: 3000 });
    expect(mockCalls.save.map((s) => s.compress)).toEqual([JPEG_QUALITY, RETRY_JPEG_QUALITY]);
    expect(out.base64).toBe('/9j/AAAA');
  });
  it('gives up with image_too_large after the retry', async () => {
    mockOutputs = [b64OfBytes(MAX_IMAGE_BYTES + 100), b64OfBytes(MAX_IMAGE_BYTES + 50)];
    await expect(prepareImage({ uri: 'file://a.jpg', width: 4000, height: 3000 })).rejects.toMatchObject({ code: 'image_too_large' });
    expect(mockCalls.released).toBe(2);
  });
  it('reports unreadable when no data comes back', async () => {
    mockOutputs = [undefined];
    await expect(prepareImage({ uri: 'file://broken' })).rejects.toMatchObject({ code: 'unreadable' });
  });
});
