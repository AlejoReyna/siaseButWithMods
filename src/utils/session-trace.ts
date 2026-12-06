import { detectSiasePage } from '@/utils/siase-url';

const shellPages = new Map([
  ['default.htm', 'portal'],
  ['maintop.htm', 'cabecera'],
  ['mainleftdin01.htm', 'menu'],
  ['maincenter.htm', 'inicio'],
  ['eselcarrera.htm', 'selector-carrera']
]);

export function describeSessionDocument(doc: Document) {
  const url = new URL(doc.URL);
  const file = url.pathname.split('/').pop()?.toLowerCase() ?? '';
  const page = shellPages.get(file) ?? detectSiasePage(url) ?? 'otra';

  const message =
    doc.querySelector('#idMensaje')?.textContent ||
    doc.querySelector('[role="dialog"]')?.textContent ||
    (/SIASE\s*-\s*Mensaje/i.test(doc.title) ? doc.body?.textContent : '') ||
    '';
  let signal = 'sin-indicador';
  if (/sesi[oó]n del formulario ha expirado/i.test(message)) signal = 'formulario-expirado';
  else if (/opci[oó]n no disponible/i.test(message)) signal = 'opcion-no-disponible';
  else if (doc.querySelector('form input[type="password"]')) signal = 'formulario-con-clave';
  else if (doc.querySelector('frameset frame[name="center"]')) signal = 'frameset';

  return { page, signal };
}
