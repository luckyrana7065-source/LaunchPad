import type { StepId } from './steps';

type Copy = { title: string; subtitle?: string };

/** Question wording. `first` is the user's first name, or '' when unknown. */
export function stepCopy(step: StepId, first: string): Copy {
  switch (step) {
    case 'name':
      return { title: 'What should we call you?', subtitle: 'Your coach will use this name. You can change it later.' };
    case 'status':
      return { title: first ? `Nice to meet you, ${first}! Which describes you right now?` : 'Which describes you right now?' };
    case 'education':
      return { title: 'What’s your highest education?', subtitle: 'Pick the level you’ve finished or are studying for now.' };
    case 'graduation':
      return { title: 'When did you finish, or when will you finish, studying?', subtitle: 'This helps us time internships and job openings.' };
    case 'experience':
      return { title: 'How much work experience do you have?', subtitle: 'Internships, part-time and freelance work all count.' };
    case 'skills':
      return { title: 'Which skills do you already have?', subtitle: 'Pick as many as you like. Even beginner level counts.' };
    case 'interests':
      return { title: 'Which activities sound fun?', subtitle: 'Go with your gut. There are no wrong answers.' };
    case 'values':
      return { title: 'What matters most to you in a job?', subtitle: 'Tap up to 3, most important first. Tap again to remove.' };
    case 'roles':
      return { title: 'Any roles already on your mind?', subtitle: 'Optional. Pick up to 10, or skip and we’ll suggest some.' };
    case 'location':
      return { title: 'Where would you like to work?' };
    case 'salary':
      return { title: 'What starting salary are you hoping for?', subtitle: 'Yearly, before tax. A rough range is fine.' };
    case 'confidence':
      return { title: 'How confident do you feel in interviews?', subtitle: 'Be honest. We’ll pitch practice at the right level.' };
    case 'time':
      return { title: 'How much time can you give each day?', subtitle: 'Small daily steps beat big weekend sprints. You can change this anytime.' };
    case 'resume':
      return { title: 'Do you have a résumé?', subtitle: 'Just tell us how you’d like to start. No upload needed on this screen.' };
  }
}
