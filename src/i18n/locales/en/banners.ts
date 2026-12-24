/** The banner space at the top of the tabs. The banners themselves are written in the database. */
const banners = {
  ad: 'Ad',
  offer: 'Offer',
  labelWithSponsor: '{{label}} · {{sponsor}}',
  opens: 'Opens a web page',
  close: 'Close this banner',
  copy: 'Copy',
  copied: 'Copied',
  copyA11y: 'Copy the code {{code}}',
  devPlaceholder: 'Banner space for an ad or coupon. Only shown in development, when none is running.',
} as const;

export default banners;
