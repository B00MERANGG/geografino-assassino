/** Reduce a name to a comparable key: no case, accents, spaces, hyphens or Arabic letter variants. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/ı/g, 'i')
    .replace(/[đð]/g, 'd')
    .replace(/ł/g, 'l')
    .normalize('NFKD') // also splits أ إ آ ؤ ئ into base letter + mark
    .replace(/\p{M}|\u0640/gu, '') // accents, tashkeel, tatweel
    .replace(/\u0671/g, '\u0627') // ٱ -> ا
    .replace(/[\u0649\u06cc]/g, '\u064a') // ى ی -> ي
    .replace(/\u0629/g, '\u0647') // ة -> ه
    .replace(/\u06a4/g, '\u0641') // ڤ -> ف
    .replace(/\u06a9/g, '\u0643') // ک -> ك
    .replace(/[^\p{L}\p{N}]/gu, '');
}
