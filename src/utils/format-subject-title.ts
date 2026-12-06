const MINOR_WORDS = new Set([
  'a',
  'al',
  'ante',
  'con',
  'contra',
  'de',
  'del',
  'desde',
  'e',
  'el',
  'en',
  'entre',
  'hacia',
  'hasta',
  'la',
  'las',
  'lo',
  'los',
  'o',
  'para',
  'por',
  'según',
  'segun',
  'sin',
  'sobre',
  'tras',
  'u',
  'un',
  'una',
  'unas',
  'unos',
  'y'
]);

const KNOWN_ACRONYMS = new Set([
  'ACFP',
  'AFG',
  'AFI',
  'AFU',
  'UANL',
  'EXCI',
  'ING',
  'TI',
  'TIC',
  'TICS',
  'IA',
  'BD',
  'SO',
  'POO',
  'IOT',
  'API',
  'UI',
  'UX',
  'ERP',
  'CRM',
  'CAD',
  'CAM',
  'GIS',
  'SIG',
  'ADN',
  'ARN',
  'PIB',
  'IVA',
  'ISR',
  'IMSS',
  'SAT',
  'NOM',
  'ISO',
  'IEEE',
  'ACM',
  'OSI',
  'IP',
  'LAN',
  'WAN',
  'CPU',
  'GPU',
  'RAM',
  'ROM',
  'USB',
  'IT'
]);

const ROMAN_NUMERAL = /^(?:I{1,3}|IV|VI{0,3}|IX|XI{0,2})$/;
const HAS_UPPER = /\p{Lu}/u;
const HAS_LOWER = /\p{Ll}/u;
const HAS_VOWEL = /[AEIOUÁÉÍÓÚÜ]/;

function isAllUppercase(value: string): boolean {
  return HAS_UPPER.test(value) && !HAS_LOWER.test(value);
}

function shouldKeepUppercase(core: string): boolean {
  if (!core) return false;
  if (KNOWN_ACRONYMS.has(core)) return true;
  if (ROMAN_NUMERAL.test(core)) return true;
  if (/[0-9+#]/.test(core)) return true;
  if (core.length >= 2 && /^[A-ZÑ]+$/.test(core) && !HAS_VOWEL.test(core)) return true;
  return false;
}

function formatSegment(segment: string, isStartOfTitle: boolean): string {
  const match = segment.match(
    /^([^A-Za-zÁÉÍÓÚÜÑ0-9+#]*)([A-Za-zÁÉÍÓÚÜÑ0-9+#]+)([^A-Za-zÁÉÍÓÚÜÑ0-9+#]*)$/
  );
  if (!match) return segment;

  const [, prefix, core, suffix] = match;
  if (shouldKeepUppercase(core)) {
    return `${prefix}${core}${suffix}`;
  }

  const lower = core.toLocaleLowerCase('es-MX');
  const forceCapitalize = isStartOfTitle || /[([¿¡]/.test(prefix);
  if (!forceCapitalize && MINOR_WORDS.has(lower)) {
    return `${prefix}${lower}${suffix}`;
  }

  return `${prefix}${lower.charAt(0).toLocaleUpperCase('es-MX')}${lower.slice(1)}${suffix}`;
}

/**
 * Convierte nombres de materias en MAYÚSCULAS a formato título en español,
 * conservando acentos, números romanos y siglas (ACFP, ING III, TI, IA, SQL…).
 * Si el texto ya viene en minúsculas/mixto, lo devuelve sin cambios.
 */
export function formatSubjectTitle(value: string): string {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (!normalized || !isAllUppercase(normalized)) return normalized;

  const tokens = normalized.split(' ');
  let startNext = true;

  return tokens
    .map((token, index) => {
      const isStart = index === 0 || startNext;
      const formatted = token
        .split(/([/-])/)
        .map((part, partIndex) => {
          if (part === '/' || part === '-') return part;
          return formatSegment(part, isStart && partIndex === 0);
        })
        .join('');

      startNext = /[:\-–—.?!]$/.test(token);
      return formatted;
    })
    .join(' ');
}
