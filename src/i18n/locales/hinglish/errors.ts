import type en from '../en/errors';
import type { Messages } from '../../types';

/** Hinglish strings for the "errors" namespace. Must have exactly the keys of en/errors.ts (checked by tsc). */
const errors: Messages<typeof en> = {};

export default errors;
