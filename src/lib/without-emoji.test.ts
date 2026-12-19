import { withoutEmoji } from './without-emoji';

it('drops decorative emoji and keeps the words', () => {
  expect(withoutEmoji('🎯 Career path finder')).toBe('Career path finder');
  expect(withoutEmoji('⚡ Daily skill sprints')).toBe('Daily skill sprints');
  expect(withoutEmoji('Hi, Asha 👋')).toBe('Hi, Asha');
  expect(withoutEmoji('👩‍💻 Coding')).toBe('Coding');
});

it('keeps digits, symbols and accented letters', () => {
  expect(withoutEmoji('📄 85+ ATS résumés')).toBe('85+ ATS résumés');
  expect(withoutEmoji('₹4.5 LPA #1')).toBe('₹4.5 LPA #1');
  expect(withoutEmoji('No emoji here')).toBe('No emoji here');
});
