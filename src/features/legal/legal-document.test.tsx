import { render, screen } from '@testing-library/react-native';
import PrivacyNotice from '@/app/legal/privacy';
import TermsOfUse from '@/app/legal/terms';
import { renderScreen } from '@/lib/testing/render-screen';
import { LEGAL_ENTITY } from './entity';
import { LegalDocument } from './legal-document';
import { LEGAL_REVIEWED } from './version';

// A lawyer reviewed the privacy notice and the terms (owner, 2027-01-01), so neither shows the
// "Draft: not yet reviewed by a lawyer." note any more.
const DRAFT = /not yet reviewed by a lawyer/i;

describe('LegalDocument', () => {
  it('is marked as reviewed', () => {
    expect(LEGAL_REVIEWED).toBe(true);
  });

  it.each([
    ['privacy', 'Privacy notice'],
    ['terms', 'Terms of use'],
  ] as const)('shows the %s document with its date and no draft note', async (doc, title) => {
    await render(<LegalDocument doc={doc} />);
    expect(screen.getByRole('header', { name: title })).toBeTruthy();
    expect(screen.getByText(`Last updated ${LEGAL_ENTITY.updated}`)).toBeTruthy();
    expect(screen.queryByText(DRAFT)).toBeNull();
    expect(screen.queryByText(/^Draft/)).toBeNull();
  });
});

describe('the legal screens', () => {
  it('open the privacy notice in full, with the grievance contact, and no draft note', async () => {
    await renderScreen(<PrivacyNotice />);
    expect(screen.getByRole('header', { name: 'Privacy notice' })).toBeTruthy();
    expect(screen.getAllByRole('header').length).toBeGreaterThan(5);
    expect(screen.getByText(new RegExp(LEGAL_ENTITY.email.replace('.', '\\.')))).toBeTruthy();
    expect(screen.queryByText(DRAFT)).toBeNull();
  });

  it('open the terms in full, and no draft note', async () => {
    await renderScreen(<TermsOfUse />);
    expect(screen.getByRole('header', { name: 'Terms of use' })).toBeTruthy();
    expect(screen.getAllByRole('header').length).toBeGreaterThan(5);
    expect(screen.queryByText(DRAFT)).toBeNull();
  });
});
