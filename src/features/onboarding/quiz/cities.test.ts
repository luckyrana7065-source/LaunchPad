import { samePlace } from '@contracts/job-fit.ts';
import { CITIES, citySuggestions, MAX_CITY_SUGGESTIONS, normalizeCity } from './cities';

const names = (typed: string) => citySuggestions(typed).map((s) => (s.via ? `${s.city.name} (${s.via})` : s.city.name));

describe('normalizeCity', () => {
  it('ignores case, accents, punctuation and extra spaces', () => {
    expect(normalizeCity('  Pimpri-Chinchwad ')).toBe('pimpri chinchwad');
    expect(normalizeCity('BENGALURU')).toBe('bengaluru');
    expect(normalizeCity('Bengalūru,')).toBe('bengaluru');
  });
});

describe('citySuggestions', () => {
  it('suggests the city from its first letters, whatever the case', () => {
    expect(names('Beng')).toEqual(['Bengaluru']);
    expect(names('beng')).toEqual(['Bengaluru']);
    expect(names('hyd')).toEqual(['Hyderabad']);
  });

  it('finds a city by a name people still use, and says which', () => {
    expect(names('bom')).toEqual(['Mumbai (Bombay)']);
    expect(names('calc')).toEqual(['Kolkata (Calcutta)']);
    expect(names('trivan')).toEqual(['Thiruvananthapuram (Trivandrum)']);
  });

  it('puts the busiest cities first, today’s names and old ones alike', () => {
    // Before smaller cities that start with "Ba", Bengaluru, found by "Bangalore".
    expect(names('ba')).toEqual(['Bengaluru (Bangalore)', 'Vadodara (Baroda)', 'Varanasi (Banaras)', 'Bareilly', 'Bathinda']);
    expect(names('pu')).toEqual(['Pune', 'Puducherry']);
  });

  it('after the cities that start with it, those with a later word that does', () => {
    expect(names('mum')).toEqual(['Mumbai', 'Navi Mumbai']);
    expect(names('noi')).toEqual(['Noida', 'Greater Noida']);
  });

  it('forgives one letter wrong, missing, extra or swapped', () => {
    expect(names('hydrebad')).toEqual(['Hyderabad']);
    expect(names('puen')).toEqual(['Pune']);
    expect(names('Gurgoan')).toEqual(['Gurugram']);
    expect(names('banglore')).toEqual(['Bengaluru']);
  });

  it('offers at most five', () => {
    expect(citySuggestions('b')).toHaveLength(MAX_CITY_SUGGESTIONS);
    expect(MAX_CITY_SUGGESTIONS).toBe(5);
  });

  it('offers nothing for an empty box, a city typed in full, or a place we don’t list', () => {
    expect(names('')).toEqual([]);
    expect(names('   ')).toEqual([]);
    expect(names('Bengaluru')).toEqual([]);
    expect(names('bengaluru ')).toEqual([]);
    // Another name in use, typed in full, is their answer too: it isn't swapped for today's.
    expect(names('Bangalore')).toEqual([]);
    expect(names('Jaipur, Rajasthan')).toEqual([]);
    expect(names('xyzq')).toEqual([]);
  });
});

describe('CITIES', () => {
  it('lists each city once, and no name for two cities', () => {
    const all = CITIES.flatMap((c) => [c.name, ...(c.also ?? [])].map(normalizeCity));
    expect(all.filter((n, i) => all.indexOf(n) !== i)).toEqual([]);
  });

  it('starts with the biggest job markets', () => {
    expect(CITIES.slice(0, 6).map((c) => c.name)).toEqual(['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai']);
  });

  it('job matching counts every other name of a city as that city, so a picked name matches a job posted under an old one', () => {
    const missed = CITIES.flatMap((c) => (c.also ?? []).filter((other) => samePlace(`${other}, India`, c.name) !== true).map((other) => `${c.name} / ${other}`));
    expect(missed).toEqual([]);
  });
});
