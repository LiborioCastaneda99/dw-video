import { describe, expect, it } from 'vitest';
import { identifyPlatform, validateDirectUrl, validateMedia, MAX_BYTES } from '../lib/video';
describe('VideoFlow: acceso autorizado', () => {
  it('rechaza enlaces mal formados', () => { expect(() => identifyPlatform('no es una URL')).toThrow(); });
  it('detecta redes por dominio exacto o subdominio', () => { expect(identifyPlatform('https://m.youtube.com/watch?v=1')).toBe('YouTube'); expect(identifyPlatform('https://youtube.com.attacker.com/a')).toBe('Enlace directo'); });
  it('bloquea direcciones privadas y hosts no autorizados', () => { for (const url of ['https://127.0.0.1/a.mp4', 'http://169.254.169.254/a', 'https://[::1]/a', 'https://localhost/a', 'https://upload.wikimedia.org.evil.com/a', 'https://user:pass@upload.wikimedia.org/a', 'https://upload.wikimedia.org:8080/a']) expect(() => validateDirectUrl(url)).toThrow(); });
  it('admite HTTPS de las fuentes permitidas', () => { expect(validateDirectUrl('https://upload.wikimedia.org/a.mp4').hostname).toBe('upload.wikimedia.org'); });
  it('valida MIME real y tamaño', () => { expect(() => validateMedia('text/html', 100)).toThrow(); expect(() => validateMedia('video/mp4', MAX_BYTES + 1)).toThrow(); expect(() => validateMedia('video/webm', 0)).toThrow(); expect(() => validateMedia('video/mp4', MAX_BYTES)).not.toThrow(); });
});
