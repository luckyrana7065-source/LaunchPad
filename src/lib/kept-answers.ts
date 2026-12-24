/**
 * AI answers someone has asked for and not used yet, by what was asked. Asking the same again gives
 * the same answer, finished or still being written: a save that failed, Stop, or leaving the screen
 * and coming back then costs no second wait and no second try of the day. A failed one is not kept.
 */
export type KeptAnswers<T> = {
  /** The kept answer to `question`, else a new one from `ask`. */
  get: (question: string, ask: () => Promise<T>) => Promise<T>;
  /** The answer was shown or saved: asking again is meant to give another. */
  used: (question: string) => void;
};

const stores: Map<string, unknown>[] = [];

export function keepAnswers<T>(): KeptAnswers<T> {
  const answers = new Map<string, Promise<T>>();
  stores.push(answers);
  return {
    get(question, ask) {
      const kept = answers.get(question);
      if (kept) return kept;
      const answer = ask();
      answers.set(question, answer);
      answer.catch(() => answers.get(question) === answer && answers.delete(question));
      return answer;
    },
    used: (question) => void answers.delete(question),
  };
}

/** On sign-out: they are about the person's résumé. */
export const forgetAnswers = () => stores.forEach((answers) => answers.clear());
