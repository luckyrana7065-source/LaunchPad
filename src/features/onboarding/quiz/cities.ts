/**
 * Cities to suggest for "Where would you like to work?", so nobody has to type a whole city name.
 * India first, busiest job markets first, then cities abroad people from India often move to for work.
 * A suggestion fills in the city's name alone: the name job matching knows (see samePlace in
 * supabase/functions/_shared/contracts/job-fit.ts, which treats old names and metro areas as one).
 * Anyone can still type a city that isn't here: the list only suggests.
 */
export type City = {
  /** What is filled in: the name in use today. */
  name: string;
  /** State, union territory or country; left out where it is the city's own name (Delhi, Singapore). */
  region?: string;
  /** Other names people still use, shown with the suggestion ("also Bangalore"). */
  also?: string[];
  /** Common misspellings and short forms: they find the city but are never shown. */
  typos?: string[];
};

const KA = 'Karnataka';
const MH = 'Maharashtra';
const TN = 'Tamil Nadu';
const TG = 'Telangana';
const AP = 'Andhra Pradesh';
const UP = 'Uttar Pradesh';
const HR = 'Haryana';
const PB = 'Punjab';
const GJ = 'Gujarat';
const RJ = 'Rajasthan';
const KL = 'Kerala';
const WB = 'West Bengal';
const MP = 'Madhya Pradesh';
const UK = 'Uttarakhand';
const BR = 'Bihar';
const JH = 'Jharkhand';
const OD = 'Odisha';
const CG = 'Chhattisgarh';
const AS = 'Assam';
const HP = 'Himachal Pradesh';
const JK = 'Jammu and Kashmir';
const UAE = 'United Arab Emirates';
const US = 'United States';

export const CITIES: readonly City[] = [
  // The biggest job markets.
  { name: 'Bengaluru', region: KA, also: ['Bangalore'], typos: ['Banglore', 'Bangaluru', 'Bengalore', 'Bengaluru', 'BLR'] },
  { name: 'Mumbai', region: MH, also: ['Bombay'] },
  { name: 'Delhi', also: ['New Delhi', 'Delhi NCR'], typos: ['NCR'] },
  { name: 'Hyderabad', region: TG, typos: ['Hydrabad', 'Hyderbad', 'Hyd'] },
  { name: 'Pune', region: MH, also: ['Poona'] },
  { name: 'Chennai', region: TN, also: ['Madras'], typos: ['Chenai'] },
  { name: 'Gurugram', region: HR, also: ['Gurgaon'], typos: ['Gurgoan', 'Gurgram'] },
  { name: 'Noida', region: UP },
  { name: 'Kolkata', region: WB, also: ['Calcutta'], typos: ['Kolkatta', 'Calcuta'] },
  { name: 'Ahmedabad', region: GJ, also: ['Amdavad'], typos: ['Ahmadabad', 'Ahemdabad'] },
  { name: 'Navi Mumbai', region: MH },
  { name: 'Thane', region: MH },
  { name: 'Kochi', region: KL, also: ['Cochin', 'Ernakulam'] },
  { name: 'Jaipur', region: RJ },
  { name: 'Chandigarh' },
  { name: 'Coimbatore', region: TN, also: ['Kovai'] },
  { name: 'Indore', region: MP },
  { name: 'Thiruvananthapuram', region: KL, also: ['Trivandrum'] },
  { name: 'Greater Noida', region: UP },
  { name: 'Ghaziabad', region: UP },
  { name: 'Faridabad', region: HR },
  { name: 'Mohali', region: PB, also: ['SAS Nagar'] },
  { name: 'Lucknow', region: UP },
  { name: 'Nagpur', region: MH },
  { name: 'Vadodara', region: GJ, also: ['Baroda'] },
  { name: 'Surat', region: GJ },
  { name: 'Bhubaneswar', region: OD, typos: ['Bhubaneshwar'] },
  { name: 'Visakhapatnam', region: AP, also: ['Vizag'], typos: ['Vishakhapatnam', 'Vishakapatnam'] },
  { name: 'Mysuru', region: KA, also: ['Mysore'] },
  { name: 'Mangaluru', region: KA, also: ['Mangalore'] },
  { name: 'Goa' },
  { name: 'Pimpri-Chinchwad', region: MH, also: ['Pimpri', 'Chinchwad'], typos: ['PCMC'] },
  { name: 'Secunderabad', region: TG },
  { name: 'Gandhinagar', region: GJ },
  { name: 'Panchkula', region: HR },
  // Other cities with many jobs.
  { name: 'Bhopal', region: MP },
  { name: 'Kanpur', region: UP },
  { name: 'Dehradun', region: UK },
  { name: 'Guwahati', region: AS },
  { name: 'Patna', region: BR },
  { name: 'Ranchi', region: JH },
  { name: 'Raipur', region: CG },
  { name: 'Nashik', region: MH, also: ['Nasik'] },
  { name: 'Madurai', region: TN },
  { name: 'Vijayawada', region: AP },
  { name: 'Tiruchirappalli', region: TN, also: ['Trichy'], typos: ['Tiruchi'] },
  { name: 'Hubballi', region: KA, also: ['Hubli'] },
  { name: 'Belagavi', region: KA, also: ['Belgaum'] },
  { name: 'Warangal', region: TG },
  { name: 'Puducherry', also: ['Pondicherry'], typos: ['Pondy'] },
  { name: 'Ludhiana', region: PB },
  { name: 'Amritsar', region: PB },
  { name: 'Jalandhar', region: PB },
  { name: 'Agra', region: UP },
  { name: 'Varanasi', region: UP, also: ['Banaras', 'Benares'] },
  { name: 'Prayagraj', region: UP, also: ['Allahabad'] },
  { name: 'Meerut', region: UP },
  { name: 'Aurangabad', region: MH, also: ['Chhatrapati Sambhajinagar'] },
  { name: 'Rajkot', region: GJ },
  { name: 'Jodhpur', region: RJ },
  { name: 'Udaipur', region: RJ },
  { name: 'Kota', region: RJ },
  { name: 'Gwalior', region: MP },
  { name: 'Jabalpur', region: MP },
  { name: 'Srinagar', region: JK },
  { name: 'Jammu', region: JK },
  { name: 'Shimla', region: HP },
  { name: 'Kozhikode', region: KL, also: ['Calicut'] },
  { name: 'Thrissur', region: KL, also: ['Trichur'] },
  { name: 'Salem', region: TN },
  { name: 'Tiruppur', region: TN },
  { name: 'Vellore', region: TN },
  { name: 'Hosur', region: TN },
  { name: 'Guntur', region: AP },
  { name: 'Tirupati', region: AP },
  { name: 'Nellore', region: AP },
  { name: 'Kolhapur', region: MH },
  { name: 'Solapur', region: MH },
  { name: 'Cuttack', region: OD },
  { name: 'Jamshedpur', region: JH },
  { name: 'Dhanbad', region: JH },
  { name: 'Siliguri', region: WB },
  { name: 'Durgapur', region: WB },
  { name: 'Howrah', region: WB },
  { name: 'Sonipat', region: HR },
  { name: 'Bareilly', region: UP },
  { name: 'Aligarh', region: UP },
  { name: 'Gorakhpur', region: UP },
  { name: 'Haridwar', region: UK },
  { name: 'Bhilai', region: CG },
  { name: 'Shillong', region: 'Meghalaya' },
  { name: 'Imphal', region: 'Manipur' },
  { name: 'Agartala', region: 'Tripura' },
  { name: 'Gangtok', region: 'Sikkim' },
  { name: 'Davanagere', region: KA },
  { name: 'Shivamogga', region: KA, also: ['Shimoga'] },
  { name: 'Kalaburagi', region: KA, also: ['Gulbarga'] },
  { name: 'Manipal', region: KA },
  { name: 'Udupi', region: KA },
  { name: 'Ajmer', region: RJ },
  { name: 'Bikaner', region: RJ },
  { name: 'Karnal', region: HR },
  { name: 'Panipat', region: HR },
  { name: 'Ambala', region: HR },
  { name: 'Rohtak', region: HR },
  { name: 'Hisar', region: HR },
  { name: 'Bathinda', region: PB },
  { name: 'Patiala', region: PB },
  { name: 'Thanjavur', region: TN },
  { name: 'Tirunelveli', region: TN },
  { name: 'Kollam', region: KL, also: ['Quilon'] },
  { name: 'Kannur', region: KL, also: ['Cannanore'] },
  { name: 'Kottayam', region: KL },
  { name: 'Palakkad', region: KL, also: ['Palghat'] },
  { name: 'Bhavnagar', region: GJ },
  { name: 'Jamnagar', region: GJ },
  { name: 'Anand', region: GJ },
  { name: 'Vapi', region: GJ },
  { name: 'Ujjain', region: MP },
  { name: 'Bilaspur', region: CG },
  { name: 'Muzaffarpur', region: BR },
  { name: 'Gaya', region: BR },
  { name: 'Bhagalpur', region: BR },
  { name: 'Rourkela', region: OD },
  { name: 'Jhansi', region: UP },
  { name: 'Mathura', region: UP },
  { name: 'Rishikesh', region: UK },
  { name: 'Dharamshala', region: HP },
  { name: 'Dibrugarh', region: AS },
  { name: 'Silchar', region: AS },
  { name: 'Aizawl', region: 'Mizoram' },
  { name: 'Kohima', region: 'Nagaland' },
  { name: 'Itanagar', region: 'Arunachal Pradesh' },
  { name: 'Amravati', region: MH },
  { name: 'Amaravati', region: AP },
  { name: 'Nanded', region: MH },
  { name: 'Sangli', region: MH },
  { name: 'Kakinada', region: AP },
  { name: 'Rajahmundry', region: AP, also: ['Rajamahendravaram'] },
  { name: 'Karimnagar', region: TG },
  { name: 'Nizamabad', region: TG },
  { name: 'Kurnool', region: AP },
  { name: 'Ballari', region: KA, also: ['Bellary'] },
  { name: 'Tumakuru', region: KA, also: ['Tumkur'] },
  // Abroad.
  { name: 'Dubai', region: UAE },
  { name: 'Abu Dhabi', region: UAE },
  { name: 'Sharjah', region: UAE },
  { name: 'Singapore' },
  { name: 'Riyadh', region: 'Saudi Arabia' },
  { name: 'Jeddah', region: 'Saudi Arabia' },
  { name: 'Doha', region: 'Qatar' },
  { name: 'Muscat', region: 'Oman' },
  { name: 'Kuwait City', region: 'Kuwait' },
  { name: 'Kuala Lumpur', region: 'Malaysia' },
  { name: 'London', region: 'United Kingdom' },
  { name: 'Manchester', region: 'United Kingdom' },
  { name: 'Dublin', region: 'Ireland' },
  { name: 'Berlin', region: 'Germany' },
  { name: 'Munich', region: 'Germany' },
  { name: 'Amsterdam', region: 'Netherlands' },
  { name: 'Toronto', region: 'Canada' },
  { name: 'Vancouver', region: 'Canada' },
  { name: 'New York', region: US, typos: ['NYC'] },
  { name: 'San Francisco', region: US },
  { name: 'Seattle', region: US },
  { name: 'Sydney', region: 'Australia' },
  { name: 'Melbourne', region: 'Australia' },
  { name: 'Auckland', region: 'New Zealand' },
  { name: 'Tokyo', region: 'Japan' },
  { name: 'Hong Kong' },
];

/** At most this many suggestions at once: enough to choose from, few enough to read at a glance. */
export const MAX_CITY_SUGGESTIONS = 5;
/** Typos are forgiven (one letter wrong, missing, extra or swapped) only from this many letters. */
const FUZZY_FROM = 4;

/** Lower case, no accents or punctuation, single spaces: "Pimpri-Chinchwad " → "pimpri chinchwad". */
export function normalizeCity(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]+/g, ' ')
    .trim();
}

export type CitySuggestion = {
  city: City;
  /** The other name they typed, when that is how it was found ("Bangalore" for Bengaluru). */
  via?: string;
};

type Key = { text: string; shown?: string };
const KEYS: { city: City; keys: Key[] }[] = CITIES.map((city) => ({
  city,
  keys: [
    { text: normalizeCity(city.name) },
    ...(city.also ?? []).map((a) => ({ text: normalizeCity(a), shown: a })),
    ...(city.typos ?? []).map((a) => ({ text: normalizeCity(a) })),
  ],
}));
/** Names in full, today's or another in use: typed whole, it's their answer and nothing more is offered. */
const WHOLE = new Set(CITIES.flatMap((c) => [c.name, ...(c.also ?? [])].map(normalizeCity)));

/** Letters to change, add, remove or swap to turn one text into the other (up to 2; more counts as 2). */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return Math.min(d[a.length][b.length], 2);
}

/** 0: a name starts with what they typed ("beng" → Bengaluru, "bom" → Bombay). 1: a later word does ("noi" → Greater Noida). */
function rank(key: Key, typed: string): number | null {
  if (key.text.startsWith(typed)) return 0;
  if (key.text.split(' ').some((word, i) => i > 0 && word.startsWith(typed))) return 1;
  return null;
}

/** Whether a name starts with what they typed, give or take one letter ("hydrebad" → Hyderabad). */
function nearly(key: Key, typed: string): boolean {
  return [typed.length - 1, typed.length, typed.length + 1].some((n) => n > 0 && distance(typed, key.text.slice(0, n)) <= 1);
}

const suggestion = (city: City, key: Key): CitySuggestion => (key.shown ? { city, via: key.shown } : { city });

/**
 * Cities for what they have typed so far, best first: those with a name that starts with it (today's,
 * an old one or a short form), then those with a later word that does, busier cities first in each;
 * with none, those a single typo away. None for nothing typed, or for a city's name typed in full.
 */
export function citySuggestions(typedText: string, limit = MAX_CITY_SUGGESTIONS): CitySuggestion[] {
  const typed = normalizeCity(typedText);
  if (!typed || WHOLE.has(typed)) return [];
  const found: { rank: number; order: number; suggestion: CitySuggestion }[] = [];
  KEYS.forEach(({ city, keys }, order) => {
    let best: { rank: number; key: Key } | null = null;
    for (const key of keys) {
      const r = rank(key, typed);
      // Today's name wins a tie: it needs no "also".
      if (r !== null && (!best || r < best.rank)) best = { rank: r, key };
    }
    if (best) found.push({ rank: best.rank, order, suggestion: suggestion(city, best.key) });
  });
  if (found.length === 0 && typed.length >= FUZZY_FROM) {
    KEYS.forEach(({ city, keys }, order) => {
      const key = keys.find((k) => nearly(k, typed));
      if (key) found.push({ rank: 2, order, suggestion: suggestion(city, key) });
    });
  }
  return found
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .slice(0, limit)
    .map((f) => f.suggestion);
}
