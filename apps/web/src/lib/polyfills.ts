/**
 * Polyfills for modern TC39 features not yet available in current Chromium / Electron versions.
 * In particular, TC39 Uint8Array to/from Hex and Base64 (introduced in Chromium 140+)
 * and Promise.withResolvers.
 */

declare global {
  interface Uint8Array {
    toHex?(): string;
    toBase64?(): string;
  }
  interface PromiseConstructor {
    withResolvers?<T>(): {
      promise: Promise<T>;
      resolve: (value: T | PromiseLike<T>) => void;
      reject: (reason?: any) => void;
    };
  }
}

if (typeof Uint8Array !== 'undefined') {
  const proto = Uint8Array.prototype as any;
  if (!proto.toHex) {
    proto.toHex = function (): string {
      let hex = '';
      for (let i = 0; i < this.length; i++) {
        hex += this[i].toString(16).padStart(2, '0');
      }
      return hex;
    };
  }

  if (!(Uint8Array as any).fromHex) {
    (Uint8Array as any).fromHex = function (hex: string): Uint8Array {
      if (hex.length % 2 !== 0) {
        throw new RangeError('Invalid hex string length: must be even');
      }
      const bytes = new Uint8Array(hex.length / 2);
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16);
      }
      return bytes;
    };
  }

  if (!proto.toBase64) {
    proto.toBase64 = function (): string {
      let binary = '';
      const len = this.byteLength;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(this[i]);
      }
      if (typeof btoa !== 'undefined') {
        return btoa(binary);
      }
      return '';
    };
  }
}

if (typeof Promise !== 'undefined' && !(Promise as any).withResolvers) {
  (Promise as any).withResolvers = function <T>() {
    let resolve!: (value: T | PromiseLike<T>) => void;
    let reject!: (reason?: any) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

export {};
