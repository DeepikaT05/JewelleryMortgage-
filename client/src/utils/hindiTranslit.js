const WORD_DICT = {
  // Jewellery & business terms
  jewellery: 'ज्वेलरी',
  jewelry: 'ज्वेलरी',
  mortgage: 'गिरवी',
  store: 'स्टोर',
  indravijay: 'इंद्रविजय',
  bazar: 'बाजार',
  bazaar: 'बाजार',
  chowk: 'चौक',
  bori: 'बोरी',
  durg: 'दुर्ग',
  chhattisgarh: 'छत्तीसगढ़',
  payal: 'पायल',
  haar: 'हार',
  kardhan: 'करधन',
  patti: 'पट्टी',
  tops: 'टॉप्स',
  top: 'टॉप्स',
  chain: 'चेन',
  ring: 'अंगूठी',
  rings: 'अंगूठियां',
  bangle: 'कंगन',
  bangles: 'कंगन',
  kangan: 'कंगन',
  kada: 'कड़ा',
  mangalsutra: 'मंगलसूत्र',
  jhumka: 'झुमका',
  nath: 'नथ',
  bichiya: 'बिछिया',
  tika: 'टीका',
  maang: 'मांग',
  bali: 'बाली',
  laung: 'लौंग',
  locket: 'लॉकेट',
  coin: 'सिक्का',
  sikka: 'सिक्का',
  gold: 'सोना',
  silver: 'चांदी',
  prim: 'प्रिम.',
  customer: 'ग्राहक',
  account: 'खाता',
  settlement: 'निपटान',
  receipt: 'रसीद',
  payment: 'भुगतान',
  voucher: 'वाउचर',
  deal: 'डील',
  deals: 'डील',
  ram: 'राम',
  raam: 'राम',
  shyam: 'श्याम',
  krishna: 'कृष्ण',
  prashad: 'प्रसाद',
  prasad: 'प्रसाद',
  ishwar: 'ईश्वर',
  patel: 'पटेल',
  verma: 'वर्मा',
  sahu: 'साहू',
  thakur: 'ठाकुर',
  satnami: 'सतनामी',
  lodhi: 'लोधी',
  nirmalkar: 'निर्मलकर',
  meshram: 'मेश्राम',
  yadav: 'यादव',
  dewangan: 'देवांगन',
  chandrakar: 'चंद्राकर',
  sharma: 'शर्मा',
  gupta: 'गुप्ता',
  singh: 'सिंह',
  kumar: 'कुमार',
  devi: 'देवी',
  bai: 'बाई',
  lal: 'लाल',
  govind: 'गोविंद',
  jivan: 'जीवन',
  jeevan: 'जीवन',
  kamlesh: 'कमलेश',
  maheshwar: 'माहेश्वर',
  kusum: 'कुसुम',
  vaman: 'वामन',
  bhagwat: 'भागवत',
  guruji: 'गुरुजी',
  nand: 'नंद',
  arjun: 'अर्जुन',
  laxman: 'लक्ष्मण',
  rewa: 'रेवा',
  dhanraj: 'धनराज',
  jethalal: 'जेठालाल',
  raju: 'राजू',
  subhau: 'सुभाऊ',
  kamta: 'कामता',
  charan: 'चरण',
  hinsha: 'हिंशा',
  tumakala: 'तुमाकला',
  parsadapar: 'परसादापार',
  daniya: 'दनिया',
  funda: 'फुंडा',
  ghasra: 'घसरा',
  nawagaon: 'नवागांव',
  tekapar: 'टेकापार',
  arjsi: 'अर्सी',
  arasi: 'अरसी',
  arsl: 'अर्सल',
  siltara: 'सिलतरा',
  gadaghat: 'गड़ाघाट',
  shivkokdi: 'शिवकोकड़ी'
};

const CONSONANTS = [
  ['ksh', 'क्ष'], ['gya', 'ज्ञ'], ['shr', 'श्र'],
  ['kh', 'ख'], ['gh', 'घ'], ['chh', 'छ'], ['ch', 'च'], ['jh', 'झ'],
  ['th', 'थ'], ['dh', 'ध'], ['ph', 'फ'], ['bh', 'भ'], ['sh', 'श'],
  ['k', 'क'], ['g', 'ग'], ['j', 'ज'], ['t', 'त'], ['d', 'द'],
  ['n', 'न'], ['p', 'प'], ['f', 'फ'], ['b', 'ब'], ['m', 'म'],
  ['y', 'य'], ['r', 'र'], ['l', 'ल'], ['v', 'व'], ['w', 'व'],
  ['s', 'स'], ['h', 'ह'], ['c', 'क'], ['q', 'क'], ['z', 'ज़'],
  ['x', 'क्स']
];

const VOWELS_INIT = [
  ['aa', 'आ'], ['ee', 'ई'], ['oo', 'ऊ'], ['ai', 'ऐ'], ['au', 'औ'],
  ['a', 'अ'], ['i', 'इ'], ['u', 'उ'], ['e', 'ए'], ['o', 'ओ']
];

const MATRAS = [
  ['aa', 'ा'], ['ee', 'ी'], ['oo', 'ू'], ['ai', 'ै'], ['au', 'ौ'],
  ['a', 'ा'], ['i', 'ि'], ['u', 'ु'], ['e', 'े'], ['o', 'ो']
];

const transliterateWord = (word) => {
  if (!word) return '';
  // Keep pure numbers, codes (#126, #F5R6), weights (133g), currency, or existing Devanagari as-is
  if (/^[\d.,₹%#+\-/()]+$/.test(word) || /\d/.test(word)) {
    return word;
  }
  if (/[\u0900-\u097F]/.test(word)) return word;

  const lower = word.toLowerCase();
  if (WORD_DICT[lower]) return WORD_DICT[lower];

  let out = '';
  let i = 0;
  let lastWasConsonant = false;

  while (i < lower.length) {
    const rest = lower.slice(i);

    // Check vowel
    let matchedV = null;
    const vList = lastWasConsonant ? MATRAS : VOWELS_INIT;
    for (const [pat, rep] of vList) {
      if (rest.startsWith(pat)) {
        matchedV = [pat, rep];
        break;
      }
    }
    if (matchedV) {
      const [pat, rep] = matchedV;
      // Short 'a' after consonant is inherent in Devanagari unless it's 'aa'
      if (lastWasConsonant && pat === 'a') {
        // Inherent 'a' - don't add ा unless at word end? Wait: for Indian names, 'a' at end (like Patel, Rama, Kamla) -> Kamla needs ा, Sita needs ा, Ram has no 'a'
        if (i + pat.length === lower.length) {
          out += 'ा';
        }
      } else {
        out += rep;
      }
      i += pat.length;
      lastWasConsonant = false;
      continue;
    }

    // Check consonant
    let matchedC = null;
    for (const [pat, rep] of CONSONANTS) {
      if (rest.startsWith(pat)) {
        matchedC = [pat, rep];
        break;
      }
    }
    if (matchedC) {
      const [pat, rep] = matchedC;
      // Handle nasal 'n' or 'm' before another consonant -> bindu (ं)
      if ((pat === 'n' || pat === 'm') && lastWasConsonant === false && i > 0 && i + pat.length < lower.length) {
        const nextRest = lower.slice(i + pat.length);
        const nextIsConsonant = CONSONANTS.some(([cp]) => nextRest.startsWith(cp));
        if (nextIsConsonant) {
          out += 'ं';
          i += pat.length;
          lastWasConsonant = false;
          continue;
        }
      }
      if (lastWasConsonant) {
        // Check if double consonant (like tt, ll, pp) or cluster
        out += '्' + rep;
      } else {
        out += rep;
      }
      i += pat.length;
      lastWasConsonant = true;
      continue;
    }

    // Fallback: keep character
    out += word[i];
    i += 1;
    lastWasConsonant = false;
  }

  return out;
};

/**
 * Translates/transliterates English/Hinglish text (names, addresses, items, labels)
 * into Hindi Devanagari while preserving numbers, currency, IDs, and weights.
 */
export const toHindiText = (text) => {
  if (text === null || text === undefined) return '';
  const str = String(text);
  if (!str.trim()) return str;
  // Split preserving separators (spaces, commas, parentheses, colons, etc.)
  return str.replace(/#?[A-Za-z0-9]+/g, (word) => transliterateWord(word));
};
