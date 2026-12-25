/**
 * Creates the "Join the NaukriSwitch waitlist" Google Form and sends its
 * responses to the NaukriSwitch Waitlist spreadsheet.
 *
 * Run createWaitlistForm once. Running it again makes no second form: it only
 * tidies the response tab and prints the links again.
 */

// The NaukriSwitch Waitlist spreadsheet. Its Summary and Beta customers tabs
// read from the tab named RESPONSES_TAB, so keep that name.
const SPREADSHEET_ID = '1-taV7p2wf3K0RVcpeKEoEu33oPahhuCNv-Pw0wsQYvI';
const RESPONSES_TAB = 'Waitlist';
const BRAND_BLUE = '#0A66C2';

const FORM_TITLE = 'Join the NaukriSwitch waitlist';
const FORM_DESCRIPTION = [
  'NaukriSwitch is an AI career coach for students and early-career job seekers. ' +
    'It suggests careers that suit your skills and personality, gives you an honest ' +
    'Job Fit score from 0 to 100 for any job, and helps you tailor your résumé, learn ' +
    'the skills you are missing and practise the interview before you apply.',
  'Join the waitlist and we will email you as soon as it is ready.',
  'Privacy policy: https://naukriswitch.com/privacy',
].join('\n\n');
const CONFIRMATION =
  'You are on the NaukriSwitch waitlist. We will email you when it is ready. ' +
  'If you ticked the beta box, look out for your early-access invite.';
const BETA_CHOICE = 'Yes, make me a beta customer';

function createWaitlistForm() {
  const book = SpreadsheetApp.openById(SPREADSHEET_ID);

  let form;
  if (book.getFormUrl()) {
    form = FormApp.openByUrl(book.getFormUrl());
    console.log('The waitlist form already exists, so no new form was made.');
  } else {
    form = buildForm_();
    form.setDestination(FormApp.DestinationType.SPREADSHEET, SPREADSHEET_ID);
  }

  tidyResponsesTab_(findResponsesTab_());
  writeFormulas_();
  const shareUrl = writeLinks_(form);

  console.log('Share this link: ' + shareUrl);
  console.log('Edit the form: ' + form.getEditUrl());
  console.log('Responses: ' + book.getUrl());
}

function buildForm_() {
  const form = FormApp.create(FORM_TITLE)
    .setDescription(FORM_DESCRIPTION)
    .setConfirmationMessage(CONFIRMATION)
    .setAllowResponseEdits(false)
    .setShowLinkToRespondAgain(false)
    .setProgressBar(false)
    .setAcceptingResponses(true);

  form.addTextItem().setTitle('Full name').setRequired(true);

  form
    .addTextItem()
    .setTitle('Email address')
    .setHelpText('We will only email you about NaukriSwitch.')
    .setRequired(true)
    .setValidation(
      FormApp.createTextValidation()
        .setHelpText('Enter a valid email address, like name@gmail.com.')
        .requireTextIsEmail()
        .build(),
    );

  form
    .addCheckboxItem()
    .setTitle('Beta customer')
    .setHelpText(
      'Beta customers use NaukriSwitch before everyone else and tell us what to improve. ' +
        'Tick the box to opt in.',
    )
    .setChoiceValues([BETA_CHOICE]);

  // Forms made by a script can start unpublished on newer Google accounts;
  // older accounts have no setPublished and publish them already.
  if (typeof form.setPublished === 'function') {
    form.setPublished(true);
  }
  return form;
}

// Google adds the response tab a moment after the form is linked.
function findResponsesTab_() {
  for (let attempt = 0; attempt < 20; attempt++) {
    SpreadsheetApp.flush();
    const tab = SpreadsheetApp.openById(SPREADSHEET_ID)
      .getSheets()
      .find((sheet) => sheet.getFormUrl());
    if (tab) return tab;
    Utilities.sleep(1000);
  }
  throw new Error(
    'The form is made, but its response tab has not appeared yet. Run createWaitlistForm again in a minute.',
  );
}

function tidyResponsesTab_(tab) {
  const book = tab.getParent();
  if (tab.getName() !== RESPONSES_TAB) {
    if (book.getSheetByName(RESPONSES_TAB)) {
      throw new Error(
        'The spreadsheet already has a tab named "' + RESPONSES_TAB + '". Rename or delete it, then run again.',
      );
    }
    tab.setName(RESPONSES_TAB);
  }

  tab.setFrozenRows(1);
  tab.getRange(1, 1, 1, 4).setFontWeight('bold').setBackground(BRAND_BLUE).setFontColor('#FFFFFF');
  tab.getRange('A2:A').setNumberFormat('d mmm yyyy, h:mm am/pm');
  tab.setColumnWidth(1, 190);
  tab.setColumnWidth(2, 220);
  tab.setColumnWidth(3, 280);
  tab.setColumnWidth(4, 240);

  book.setActiveSheet(tab);
  book.moveActiveSheet(1);
}

// The Summary and Beta customers tabs read from the response tab. They are
// written here, once that tab exists: Sheets does not reconnect a formula to a
// tab that is added or renamed after the formula was written.
function writeFormulas_() {
  const book = SpreadsheetApp.openById(SPREADSHEET_ID);
  const tab = RESPONSES_TAB;

  const summary = book.getSheetByName('Summary');
  if (summary) {
    summary.getRange('B4:B9').setFormulas([
      ['=COUNTA(' + tab + '!A2:A)'],
      ['=COUNTUNIQUE(' + tab + '!C2:C)'],
      ['=COUNTIF(' + tab + '!A2:A,">="&(NOW()-7))'],
      ['=COUNTA(' + tab + '!D2:D)'],
      ['=IF(B4=0,0,B7/B4)'],
      ['=IF(B4=0,"None yet",MAX(' + tab + '!A2:A))'],
    ]);
  }

  const beta = book.getSheetByName('Beta customers');
  if (beta) {
    beta
      .getRange('A2')
      .setFormula(
        '=IFNA(SORT(FILTER(' + tab + '!A2:C,' + tab + '!D2:D<>""),1,FALSE),"No beta customers yet")',
      );
  }
}

// Puts the form's links on the Summary tab, and returns the link to share.
function writeLinks_(form) {
  let shareUrl = form.getPublishedUrl();
  try {
    shareUrl = form.shortenFormUrl(shareUrl);
  } catch (e) {
    // The long link works just as well.
  }

  const summary = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName('Summary');
  if (summary) {
    summary.getRange('A11:B12').setValues([
      ['Form link to share', shareUrl],
      ['Edit the form', form.getEditUrl()],
    ]);
    summary.getRange('A11:A12').setFontWeight('bold');
  }
  return shareUrl;
}
