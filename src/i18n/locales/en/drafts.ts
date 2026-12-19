/** English strings for drafts kept on the phone (rough notes and unsaved résumé edits). */
const drafts = {
  when: {
    today: '{{time}}',
    yesterday: 'yesterday, {{time}}',
    date: '{{date}}, {{time}}',
  },
  notes: {
    restored: 'Restored your notes from {{when}}',
    clear: 'Clear',
    clearA11y: 'Clear the restored notes',
    clearHint: 'Empties the notes box so you can start again',
    cleared: 'Notes cleared',
  },
  editor: {
    kept: 'We kept your unsaved changes',
    conflict: {
      title: 'This résumé changed somewhere else',
      body: 'Some changes on this phone weren’t saved yet, and the résumé was also edited on another device. Which version should we keep?',
      phoneWhen: 'This phone: {{when}}',
      savedWhen: 'Saved version: {{when}}',
      keepPhone: 'Keep this phone’s version',
      keepPhoneHint: 'Your changes on this phone replace the saved version',
      useSaved: 'Use the saved version',
      useSavedHint: 'The unsaved changes on this phone are removed',
    },
  },
  save: {
    offline: 'Saved on this phone',
    offlineA11y: 'Saved on this phone. It will sync when you’re back online. Tap to try now.',
  },
} as const;

export default drafts;
