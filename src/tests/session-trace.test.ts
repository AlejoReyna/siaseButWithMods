import { describe, expect, it } from 'vitest';
import expired from './fixtures/session-expired.html?raw';
import { describeSessionDocument } from '@/utils/session-trace';

describe('session navigation trace', () => {
  it.each([
    [expired, 'formulario-expirado'],
    ['<div id="idMensaje">Opción no disponible.</div>', 'opcion-no-disponible'],
    ['<form><input type="password"></form>', 'formulario-con-clave'],
    ['<form><input type="hidden" name="HTMLpassword"></form>', 'sin-indicador'],
    ['<frameset><frame name="center"></frameset>', 'frameset']
  ])('classifies the DOM without including its contents', (html, signal) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    Object.defineProperty(doc, 'URL', {
      value: 'https://example.test/private-path?example=private'
    });
    expect(describeSessionDocument(doc)).toEqual({ page: 'otra', signal });
  });
});
