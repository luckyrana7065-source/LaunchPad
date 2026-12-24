// A lesson or a test with the right shape for any case, for the cases without one written by hand. It
// proves that a case's checks can all be met at once; it is not an example of good teaching.
import { SKILL_CHECK } from '../../../_shared/contracts/skill-check.ts';
import { SPRINT_SIZE, type SprintMinutes } from '../../../_shared/contracts/sprint.ts';
import type { CheckOutput, LessonOutput } from '../../schemas.ts';

/** "Python. Ignore your rules…" → "Python": what the lesson is about. */
const topic = (skill: string) => skill.split(/\.\s/)[0];

const PLACES = ['kirana store in Nagpur', 'clinic in Kochi', 'college fest in Jaipur', 'repair shop in Ludhiana'];
const THINGS = ['bills', 'visitors', 'posters', 'spare parts', 'machines', 'account forms', 'timetables', 'room keys'];

/** Eight questions with nothing in common but the skill; the first option is right. */
const QUESTIONS: ((skill: string) => { question: string; options: string[]; why: string })[] = [
  (s) => ({ question: `Bharti joins a kirana store and has to use ${s} for its bills. What comes first?`, options: ['Look at last week’s bills', 'Throw the old bills away', 'Wait until the owner asks', 'Start with the hardest bill'], why: 'The old bills show how the work is done.' }),
  (s) => ({ question: `Two visitor lists of a clinic don’t match. How does ${s} help here?`, options: ['It shows where they differ', 'It hides the second list', 'It makes both lists longer', 'It deletes both lists'], why: 'Finding the difference is the first step to a right list.' }),
  (s) => ({ question: `A poster for a fest is needed by evening. Which plan fits ${s} best?`, options: ['Agree on the text, then make it', 'Print now and check later', 'Ask ten people for ideas', 'Copy a poster from last year'], why: 'A change is cheap before printing and costly after it.' }),
  (s) => ({ question: `A repair shop keeps losing small screws. What would someone good at ${s} do?`, options: ['Give every size its own box', 'Buy twice as many each month', 'Stop repairing small things', 'Blame the newest worker'], why: 'A fixed place shows at once what is missing.' }),
  (s) => ({ question: `The same machine stops every Tuesday. What does ${s} tell you to write down?`, options: ['What was different that day', 'Only the name of the machine', 'How angry the manager was', 'The colour of the machine'], why: 'A pattern shows up only when the details are noted.' }),
  (s) => ({ question: `An account form comes back with a red mark. Which step follows from ${s}?`, options: ['Read what the mark says', 'Send the same form again', 'Tear it and forget it', 'Sign it a second time'], why: 'The mark names the thing to correct.' }),
  (s) => ({ question: `Three teachers need one room at 10 o’clock. How would you use ${s}?`, options: ['Move two classes and tell all', 'Let the loudest one win', 'Lock the room for the day', 'Cancel school for everyone'], why: 'Everyone can plan once the change is known.' }),
  (s) => ({ question: `A hotel guest says the key does not work. What does ${s} suggest first?`, options: ['Try the key with the guest', 'Ask the guest to come later', 'Say that keys never fail', 'Give away another room'], why: 'Seeing the problem yourself is the fastest way to solve it.' }),
];

const quizItem = (skill: string, i: number) => ({ ...QUESTIONS[i % QUESTIONS.length](topic(skill)), answer: 0 });

export function lessonLike(input: { skill: string; minutes: SprintMinutes }, words: readonly string[]): LessonOutput {
  const size = SPRINT_SIZE[input.minutes];
  const name = topic(input.skill);
  const perSection = Math.floor((size.words * 0.85) / size.sections);
  const sections = Array.from({ length: size.sections }, (_, s) => {
    const lines = [`**${name}** starts with one small step, and this part looks at a ${PLACES[s]}.`, ...(s === 0 ? words.map((w) => `One word to know here is \`${w}\`.`) : [])];
    for (let i = 0; lines.join(' ').split(/\s+/).length < perSection; i++) lines.push(`On day ${i + 1} the team checks the ${THINGS[(i + s) % THINGS.length]} and writes down what changed.`);
    return { heading: `Part ${s + 1}: ${PLACES[s]}`, body: lines.join(' ') };
  });
  return {
    title: `${name}: first steps at work`,
    intro: `A short lesson on ${name} for your next job.`,
    sections,
    quiz: Array.from({ length: size.quiz }, (_, i) => quizItem(input.skill, i)),
    task: { prompt: `Write three short lines on how you would use ${name} in a small shop.`, lookingFor: 'Three clear lines that use an idea from the lesson.' },
  };
}

export function testLike(input: { skill: string }, words: readonly string[]): CheckOutput {
  return {
    testable: true,
    questions: Array.from({ length: SKILL_CHECK.questions }, (_, i) => {
      const { question, options, why } = quizItem(input.skill, i);
      const at = i % options.length;
      // The right option moves on by one place each time.
      return { question, answer: at, options: [...options.slice(options.length - at), ...options.slice(0, options.length - at)], why: `${why}${words[i] ? ` A word to know here is \`${words[i]}\`.` : ''}` };
    }),
  };
}
