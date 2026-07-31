/**
 * Helper utilities for raw audio processing in the Gemini Live API.
 */

/**
 * Converts a base64 string containing raw 16-bit PCM little-endian audio
 * into a Float32Array suitable for playback via Web Audio API.
 */
export function pcmToFloat32(base64Data: string): Float32Array {
  const binaryString = atob(base64Data);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  
  const buffer = bytes.buffer;
  const view = new DataView(buffer);
  const numSamples = len / 2;
  const float32 = new Float32Array(numSamples);
  
  for (let i = 0; i < numSamples; i++) {
    const s = view.getInt16(i * 2, true); // true = little-endian
    // Map 16-bit signed int [-32768, 32767] to float32 [-1.0, 1.0]
    float32[i] = s < 0 ? s / 0x8000 : s / 0x7fff;
  }
  
  return float32;
}

/**
 * Converts a Float32Array of audio samples back into a raw 16-bit PCM
 * little-endian ArrayBuffer for transmission to the server.
 */
export function float32ToPcm16(float32Array: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(float32Array.length * 2);
  const view = new DataView(buffer);
  
  for (let i = 0; i < float32Array.length; i++) {
    let s = float32Array[i];
    // Clamp to ensure it doesn't overflow
    s = Math.max(-1, Math.min(1, s));
    const val = s < 0 ? s * 0x8000 : s * 0x7fff;
    view.setInt16(i * 2, val, true); // true = little-endian
  }
  
  return buffer;
}

/**
 * Encodes an ArrayBuffer (or typed array buffer) to a base64-encoded string.
 */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}
