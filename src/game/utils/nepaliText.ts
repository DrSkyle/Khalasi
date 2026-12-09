export type NepaliScript = 'roman' | 'devanagari';

/**
 * Curated natural Kathmandu Roman Nepali dictionary for common game words,
 * stops, names, and microbus slang so transliteration reads like a real Nepali
 * texting on Messenger — not clunky academic Sanskrit!
 */
const WORD_OVERRIDES: Record<string, string> = {
  // Currency & plates
  'रू': 'Rs.',
  'रु': 'Rs.',
  'बा': 'Ba',
  'ख': 'Kha',

  // Stops & places
  'कलंकी': 'Kalanki',
  'कलङ्की': 'Kalanki',
  'कलङ्कीमा': 'Kalanki ma',
  'बल्खु': 'Balkhu',
  'टेकु': 'Teku',
  'रत्नपार्क': 'Ratnapark',
  'रत्नपार्कबाट': 'Ratnapark bata',
  'कोटेश्वर': 'Koteshwor',
  'पाटन': 'Patan',
  'लगनखेल': 'Lagankhel',
  'चाबहिल': 'Chabahil',
  'स्वयम्भू': 'Swayambhu',
  'गोंगबु': 'Gongabu',
  'काठमाडौं': 'Kathmandu',
  'काठमाडौँ': 'Kathmandu',
  'ठमेलमा': 'Thamel ma',
  'घण्टाघर': 'Ghantaghar',
  'कालिमाटी': 'Kalimati',
  'दोभान': 'Dovan',
  'पुल': 'pul',
  'मोडमा': 'mod ma',
  'चोक': 'chowk',
  'चोकमा': 'chowk ma',

  // Roles, titles & honorifics
  'खलासी': 'Khalasi',
  'कान्छा': 'Kancha',
  'माइला': 'Maila',
  'चालक': 'Driver',
  'मोड': 'Mode',
  'गुरुजी': 'Guruji',
  'ट्राफिक': 'Traffic',
  'दाइ': 'Dai',
  'भाइ': 'Bhai',
  'दिदी': 'Didi',
  'बहिनी': 'Bahini',
  'आमा': 'Ama',
  'बाजे': 'Baje',
  'बाबु': 'Babu',
  'काका': 'Kaka',
  'आन्टी': 'Aunty',
  'हजुर': 'hajur',
  'विद्यार्थी': 'Bidyarthi',
  'महिला': 'Mahila',
  'वृद्ध': 'Briddha',
  'ज्येष्ठ': 'Jyeshtha',
  'नागरिक': 'Nagarik',
  'अपाङ्ग': 'Apanga',
  'सञ्चालक': 'Sanchalak',
  'यातायात': 'Yatayat',
  'हिमाल': 'Himal',
  'वरीयता': 'Leaderboard',
  'रेडियो': 'Radio',
  'माइक्रोबस': 'Microbus',
  'माइक्रो': 'Micro',
  'माइक्रोले': 'Micro le',
  'गाडी': 'gadi',
  'गाडीमा': 'gadi ma',
  'बस': 'bus',
  'बसमा': 'bus ma',

  // Common microbus actions & phrases
  'ठक-ठक': 'Thak-Thak',
  'ठक': 'Thak',
  'ठप': 'Thap',
  'भाडा': 'bhada',
  'पैसा': 'paisa',
  'फिर्ता': 'firta',
  'छुट': 'chhut',
  'सिट': 'seat',
  'सिटमा': 'seat ma',
  'ढोका': 'dhoka',
  'छतमा': 'chhat ma',
  'चिया': 'Chiya',
  'चियालाई': 'chiya lai',
  'मसला': 'Masala',
  'समोसा': 'Samosa',
  'पानी': 'Pani',
  'आवाज': 'aawaj',
  'स्पीड': 'speed',
  'चिट': 'challan',
  'पकेटमार': 'Pocketmaar',
  'चेकिङ': 'Checking',
  'प्रतिस्पर्धी': 'Rival',
  'यात्रु': 'yatru',
  'यात्रुको': 'yatru ko',
  'यात्रुलाई': 'yatru lai',
  'कार्ड': 'card',
  'जाँच': 'Check',
  'नक्कली': 'nakkali',
  'सक्कली': 'sakkali',
  'छिटो': 'chhito',
  'बिस्तारै': 'bistarai',
  'अगाडि': 'agadi',
  'पछाडि': 'pachhadi',
  'भित्र': 'bhitra',
  'साइड': 'side',
  'बाटो': 'bato',
  'बाटोमा': 'bato ma',
  'रोकियो': 'rokiyo',
  'रोक्नुस्': 'roknus',
  'रोकिदिनुस्': 'rokidinus',
  'आउनुस्': 'aunus',
  'बस्नुस्': 'basnus',
  'उठ्नुस्': 'uthnus',
  'सर्नुस्': 'sarnus',
  'सर्छु': 'sarchhu',
  'दिनुस्': 'dinus',
  'लिनुस्': 'linus',
  'चढ्नुस्': 'chadhnu',
  'झर्ने': 'jharne',
  'झर्छु': 'jharchhu',
  'झर्‍यो': 'jharyo',
  'जाने': 'jane',
  'जान्छ': 'janchha',
  'जाऊँ': 'jau',
  'जानुस्': 'janus',
  'कुर्छु': 'kurchhu',
  'कुरौँ': 'kurau',
  'कुर्ने': 'kurne',
  'धन्यवाद': 'dhanyabad',
  'नमस्कार': 'namaskar',
  'माफ': 'maaf',
  'गर्नुस्': 'garnus',
  'ठिकै': 'thikai',
  'ठीक': 'thik',
  'ठिक': 'thik',
  'हुन्छ': 'hunchha',
  'होइन': 'hoina',
  'छैन': 'chhaina',
  'छौँ': 'chhau',
  'छु': 'chhu',
  'छ': 'chha',
  'हो': 'ho',
  'है': 'hai',
  'नि': 'ni',
  'त': 'ta',
  'न': 'na',
  'ल': 'la',
  'ओइ': 'Oi',
  'अरे': 'Arey',
  'लौ': 'Lau',
  'ओहो': 'Oho',
  'आहा': 'Aaha',
  'वाह': 'Wah',
  'हाहा': 'Haha',
  'स्याबास': 'Syabas',
  'बर्बाद': 'barbad',
  'भीड': 'bhid',
  'धेरै': 'dherai',
  'अलि': 'ali',
  'अलिकति': 'alikati',
  'सबै': 'sabai',
  'सबैले': 'sabaile',
  'अर्को': 'arko',
  'नयाँ': 'Naya',
  'पुरानो': 'purano',
  'तातो': 'tato',
  'चिसो': 'chiso',
  'मीठो': 'mitho',
  'राम्रो': 'ramro',
  'खराब': 'kharab',
  'ठूलो': 'thulo',
  'सानो': 'sano',
  'कम': 'kam',
  'पूरा': 'pura',
  'बाँकी': 'baki',
  'रहेछ': 'rahechha',
  'भयो': 'bhayo',
  'भएन': 'bhayena',
  'पुग्छ': 'pugchha',
  'पुग्यो': 'pugyo',
  'पुगेन': 'pugena',
  'आयो': 'aayo',
  'आएपछि': 'aayepachhi',
  'बन्द': 'banda',
  'खुल्ला': 'khulla',
  'खुसी': 'khusi',
  'ढुक्क': 'dhukka',
  'एकैछिन': 'ekkaichhin',
  'पिउनुस्': 'piunus',
  'पिउनुपर्‍यो': 'piunuparyo',
  'पिएँ': 'piye',
  'खोक्यो': 'khokyo',
  'बस्यो': 'basyo',
  'खुल्यो': 'khulyo',
  'नोट': 'note',
  'डलर': 'dollar',
  'तरकारी': 'tarkari',
  'बोराको': 'bora ko',
  'झोला': 'jhola',
  'छाता': 'chhata',
  'परीक्षा': 'pariksha',
  'समयमै': 'samayamai',
  'आत्तिनु': 'attinu',
  'पर्दैन': 'pardaina',
  'मेरो': 'mero',
  'हाम्रै': 'hamrai',
  'आफ्नो': 'aafno',
  'तपाईं': 'tapai',
  'तपाईंको': 'tapai ko',
  'म': 'ma',
  'यो': 'yo',
  'त्यो': 'tyo',
  'यहाँ': 'yaha',
  'त्यहाँ': 'tyaha',
  'कहाँसम्म': 'kaha samma',
  'कहाँ': 'kaha',
  'किन': 'kina',
  'कसरी': 'kasari',
  'आज': 'aaja',
  'दैनिक': 'Daily',
  'लक्ष्य': 'Goals',
  'उपलब्धि': 'Achievements',
  'र': 'ra',
  'पनि': 'pani',
  'मात्र': 'matra',
  'तर': 'tara',
  'कि': 'ki',
  'अनि': 'ani',
  'बोलाइयो': 'bolaiyo',
  'समातियो': 'samatiyo',
  'तयार': 'tayar',
  'मिल्यो': 'milyo',
  'क्लियर': 'clear',
  'फुल': 'full',
  'बच्यो': 'bachyo',
  'काट्यो': 'katyo',
  'भाग्यो': 'bhagyo',
  'लग्यो': 'lagyo',
  'यार': 'yaar',
  'झगडा': 'jhagada',
  'नगर': 'nagara',
  'म्याद': 'myad',
  'सकिएको': 'sakiyeko',
  'चल्दैन': 'chaldaina',
  'थाहा': 'thaha',
  'पाइहाल्नुभयो': 'paihalnubhayo',
  'निकाल्नुस्': 'nikalnus',
  'निकाल्दैछु': 'nikaldaichhu',
  'निकाल्': 'nikal',
  'छोडिदिनुस्': 'chhodidinus',
  'राखिदिन्छु': 'rakhidinchhu',
  'राखिदिएँ': 'rakhidiye',
  'भन्दिनुस्': 'bhandinus',
  'भन्नुभयो': 'bhannubhayo',
  'बोलाउँछु': 'bolauchhu',
  'गर्नुपर्‍यो': 'garnuparyo',
  'लगाउनुस्': 'lagaunus',
  'चलाउनुस्': 'chalaunus',
  'पुर्‍याइदिन्छु': 'puryaidinchhu',
  'मिलाइदिन्छु': 'milaidinchhu',
  'मिलाइस्': 'milais',
  'भरिइसक्यो': 'bhariisakyo',
  'छुट्यो': 'chhutyo',
  'छुट्न': 'chhutna',
  'लाग्यो': 'lagyo',
  'लाग्छ': 'lagchha',
  'हेर्नुस्': 'hernus',
  'हेरेर': 'herera',
  'झुक्किएछु': 'jhukkiyechhu',
  'बिर्सेछु': 'birsechhu',
  'कस्तो': 'kasto',
  'खाली': 'khali',
  'मायाले': 'mayale',
  'करियर': 'Career',
  'ग्यारेज': 'Garage',
  'सेटिङ': 'Settings',
  'बिहानीपख': 'Bihani',
  'बिहान': 'Bihan',
  'बिहानको': 'Bihan ko',
  'मध्यान्ह': 'Madhyanha',
  'दिउँसो': 'Diunso',
  'साँझ': 'Sanjha',
  'रात': 'Raat',
};

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

const INDEPENDENT_VOWELS: Record<string, string> = {
  'अ': 'a',
  'आ': 'aa',
  'इ': 'i',
  'ई': 'i',
  'उ': 'u',
  'ऊ': 'u',
  'ऋ': 'ri',
  'ए': 'e',
  'ऐ': 'ai',
  'ओ': 'o',
  'औ': 'au',
};

const CONSONANTS: Record<string, string> = {
  'क': 'k',
  'ख': 'kh',
  'ग': 'g',
  'घ': 'gh',
  'ङ': 'ng',
  'च': 'ch',
  'छ': 'chh',
  'ज': 'j',
  'झ': 'jh',
  'ञ': 'ny',
  'ट': 't',
  'ठ': 'th',
  'ड': 'd',
  'ढ': 'dh',
  'ण': 'n',
  'त': 't',
  'थ': 'th',
  'द': 'd',
  'ध': 'dh',
  'न': 'n',
  'प': 'p',
  'फ': 'ph',
  'ब': 'b',
  'भ': 'bh',
  'म': 'm',
  'य': 'y',
  'र': 'r',
  'ल': 'l',
  'व': 'w',
  'श': 'sh',
  'ष': 'sh',
  'स': 's',
  'ह': 'h',
};

const MATRAS: Record<string, string> = {
  'ा': 'a',
  'ि': 'i',
  'ी': 'i',
  'ु': 'u',
  'ू': 'u',
  'ृ': 'ri',
  'े': 'e',
  'ै': 'ai',
  'ो': 'o',
  'ौ': 'au',
};

const HALANT = '्';
const ANUSVARA = 'ं';
const CHANDRABINDU = 'ँ';
const VISARGA = 'ः';

function transliterateDevanagariWord(word: string): string {
  // Strip invisible joiners for dictionary lookup
  const cleanLookup = word.replace(/\u200d|\u200c/g, '');
  if (WORD_OVERRIDES[word]) return WORD_OVERRIDES[word];
  if (WORD_OVERRIDES[cleanLookup]) return WORD_OVERRIDES[cleanLookup];

  // Pure Nepali digits
  if (/^[०-९]+$/.test(cleanLookup)) {
    return cleanLookup.replace(/[०-९]/g, (d) => DEVANAGARI_DIGITS[d] ?? d);
  }

  let out = '';
  const chars = Array.from(cleanLookup);

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];

    if (DEVANAGARI_DIGITS[ch]) {
      out += DEVANAGARI_DIGITS[ch];
      continue;
    }

    if (INDEPENDENT_VOWELS[ch]) {
      out += INDEPENDENT_VOWELS[ch];
      continue;
    }

    // Special conjuncts: क्ष (ksh), त्र (tr), ज्ञ (gy)
    if (ch === 'क' && next === HALANT && chars[i + 2] === 'ष') {
      out += 'ksh';
      i += 2;
      const after = chars[i + 1];
      if (after && MATRAS[after]) {
        out += MATRAS[after];
        i += 1;
      } else if (after !== HALANT && i < chars.length - 1) {
        out += 'a';
      }
      continue;
    }
    if (ch === 'ज' && next === HALANT && chars[i + 2] === 'ञ') {
      out += 'gy';
      i += 2;
      const after = chars[i + 1];
      if (after && MATRAS[after]) {
        out += MATRAS[after];
        i += 1;
      } else if (after !== HALANT && i < chars.length - 1) {
        out += 'a';
      }
      continue;
    }

    if (CONSONANTS[ch]) {
      out += CONSONANTS[ch];
      if (next === HALANT) {
        // Explicit virama suppresses inherent vowel
        i += 1;
      } else if (next && MATRAS[next]) {
        out += MATRAS[next];
        i += 1;
      } else {
        // Nepali schwa deletion: drop inherent 'a' at end of multi-letter words
        const isLast = i === chars.length - 1;
        const onlyTrailingNasal =
          i === chars.length - 2 &&
          (next === ANUSVARA || next === CHANDRABINDU);
        if (!isLast && !onlyTrailingNasal) {
          out += 'a';
        } else if (chars.length === 1) {
          out += 'a';
        }
      }
      continue;
    }

    if (ch === ANUSVARA) {
      // Before p/ph/b/bh/m -> m, otherwise n
      const upcoming = chars[i + 1];
      out += upcoming && 'पफबभम'.includes(upcoming) ? 'm' : 'n';
      continue;
    }
    if (ch === CHANDRABINDU) {
      out += 'n';
      continue;
    }
    if (ch === VISARGA) {
      out += 'h';
      continue;
    }
    if (ch === '।') {
      out += '.';
      continue;
    }
    if (ch === '॥') {
      out += '.';
      continue;
    }

    out += ch;
  }

  return out;
}

/**
 * Converts a string containing Devanagari Nepali into natural Roman Nepali.
 * Non-Devanagari segments (English, punctuation, numbers, emojis) pass through intact.
 */
export function toRomanNepali(text: string): string {
  if (!text || !/[\u0900-\u097F]/.test(text)) return text;

  // Replace Devanagari danda (।) with period first
  let result = text.replace(/।/g, '.').replace(/॥/g, '.');

  // Transliterate contiguous Devanagari words (including hyphenated compounds like ठक-ठक)
  if (WORD_OVERRIDES[result.trim()]) {
    return WORD_OVERRIDES[result.trim()];
  }

  result = result.replace(/[\u0900-\u097F\u200d\u200c]+(?:-[\u0900-\u097F\u200d\u200c]+)*/g, (match) => {
    if (WORD_OVERRIDES[match]) return WORD_OVERRIDES[match];
    if (match.includes('-')) {
      return match
        .split('-')
        .map((part) => transliterateDevanagariWord(part))
        .join('-');
    }
    return transliterateDevanagariWord(match);
  });

  // Clean up spacing around Rs. and capitalize first letter of sentences cleanly
  result = result.replace(/Rs\.\s+/g, 'Rs. ');
  result = result.replace(/(^|[.!?]\s+)([a-z])/g, (_, pre: string, ch: string) => pre + ch.toUpperCase());
  return result;
}

/**
 * Formats Nepali text according to the user's selected script preference.
 * Default is `'roman'` (Roman Nepali); `'devanagari'` preserves original Devanagari script.
 */
export function formatNepali(
  text: string | null | undefined,
  script: NepaliScript = 'roman'
): string {
  if (!text) return '';
  if (script === 'devanagari') return text;
  return toRomanNepali(text);
}
