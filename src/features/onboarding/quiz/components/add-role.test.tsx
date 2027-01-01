import { render, screen, userEvent } from '@testing-library/react-native';
import { EMPTY_ANSWERS, type OnboardingAnswers, type Role } from '../../types';
import { AddRole } from './add-role';

const role = (id: string, title: string, family: string): Role => ({
  id,
  title,
  family,
  summary: '',
  riasec: { R: 0, I: 0, A: 0, S: 0, E: 0, C: 0 },
  workValues: [],
  minEducation: 1,
  entryExperience: 'none',
  demandIndex: 0.5,
  salaryMinInr: null,
  salaryMaxInr: null,
  skills: [],
});
const ROLES = [role('data-analyst', 'Data Analyst', 'data'), role('frontend-developer', 'Frontend Developer', 'software')];

async function open(answers: Partial<OnboardingAnswers> = {}, onAdded?: jest.Mock) {
  const props = { dispatch: jest.fn(), onDone: jest.fn(), onAdded };
  await render(<AddRole answers={{ ...EMPTY_ANSWERS, ...answers }} roles={ROLES} dispatch={props.dispatch} onDone={props.onDone} onAdded={onAdded} />);
  return props;
}
const typeRole = (user: ReturnType<typeof userEvent.setup>, text: string) => user.type(screen.getByLabelText('Role'), text);

describe('AddRole', () => {
  it('adding their own role reports it as added, not as Back', async () => {
    const user = userEvent.setup();
    const onAdded = jest.fn();
    const { dispatch, onDone } = await open({}, onAdded);
    await typeRole(user, 'Chief of Staff');
    await user.press(screen.getByRole('button', { name: 'Add role' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'addCustomRole', name: 'Chief of Staff' });
    expect(onAdded).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('picking a listed role it suggests counts as added too', async () => {
    const user = userEvent.setup();
    const onAdded = jest.fn();
    const { dispatch, onDone } = await open({}, onAdded);
    await typeRole(user, 'Frontend');
    await user.press(screen.getByRole('checkbox', { name: 'Frontend Developer' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'toggleRole', id: 'frontend-developer' });
    expect(onAdded).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('Back adds nothing and is only Back', async () => {
    const user = userEvent.setup();
    const onAdded = jest.fn();
    const { dispatch, onDone } = await open({}, onAdded);
    await typeRole(user, 'Chief of Staff');
    await user.press(screen.getByRole('button', { name: 'Back' }));
    expect(dispatch).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onAdded).not.toHaveBeenCalled();
  });

  it('without onAdded, an add ends the form like Back does', async () => {
    const user = userEvent.setup();
    const { dispatch, onDone } = await open();
    await typeRole(user, 'Chief of Staff');
    await user.press(screen.getByRole('button', { name: 'Add role' }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'addCustomRole', name: 'Chief of Staff' });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a role already added is not added twice, and the form stays open', async () => {
    const user = userEvent.setup();
    const onAdded = jest.fn();
    const { dispatch } = await open({ customRoles: ['Chief of Staff'] }, onAdded);
    await typeRole(user, 'chief of staff');
    expect(screen.getByRole('button', { name: 'Add role' })).toBeDisabled();
    expect(dispatch).not.toHaveBeenCalled();
    expect(onAdded).not.toHaveBeenCalled();
  });
});
