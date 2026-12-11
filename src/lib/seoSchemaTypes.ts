/** The structured data types with a form in Admin → SEO → Schema, and what each one needs. */
export type SchemaField = { path: string; label: string; kind: 'text' | 'long' | 'date' | 'url' | 'number' | 'choice' | 'faq'; need?: 'must' | 'good'; hint?: string; choices?: Array<[string, string]> };
export type SchemaKind = { type: string; label: string; about: string; base: Record<string, unknown>; fields: SchemaField[] };

const org = { '@type': 'Organization', name: '' };
export const SCHEMA_KINDS: SchemaKind[] = [
  {
    type: 'VideoObject', label: 'Video', about: 'A video shown on the page. Also feeds the video sitemap.',
    base: { '@type': 'VideoObject', name: '', description: '', thumbnailUrl: '', uploadDate: '', contentUrl: '', embedUrl: '', duration: '' },
    fields: [
      { path: 'name', label: 'Video title', kind: 'text', need: 'must' }, { path: 'description', label: 'What the video shows', kind: 'long', need: 'must' },
      { path: 'thumbnailUrl', label: 'Preview picture', kind: 'url', need: 'must' }, { path: 'uploadDate', label: 'Published on', kind: 'date', need: 'must' },
      { path: 'embedUrl', label: 'Player address', kind: 'url', need: 'good', hint: 'For YouTube: https://www.youtube.com/embed/…' }, { path: 'contentUrl', label: 'Video file address', kind: 'url', need: 'good' },
      { path: 'duration', label: 'Length', kind: 'text', hint: 'PT2M30S is 2 minutes 30 seconds' }
    ]
  },
  {
    type: 'FAQPage', label: 'Questions and answers', about: 'The same questions must be visible on the page. Tours, destinations and journal articles already add their own.',
    base: { '@type': 'FAQPage', mainEntity: [] }, fields: [{ path: 'mainEntity', label: 'Questions', kind: 'faq', need: 'must' }]
  },
  {
    type: 'Event', label: 'Event', about: 'A fair, webinar or group departure with a date.',
    base: { '@type': 'Event', name: '', startDate: '', endDate: '', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode', eventStatus: 'https://schema.org/EventScheduled', location: { '@type': 'Place', name: '', address: '' }, description: '', image: '%image%', url: '%url%', organizer: { ...org } },
    fields: [
      { path: 'name', label: 'Name', kind: 'text', need: 'must' }, { path: 'startDate', label: 'Starts', kind: 'date', need: 'must' }, { path: 'endDate', label: 'Ends', kind: 'date', need: 'good' },
      { path: 'location.name', label: 'Place', kind: 'text', need: 'must' }, { path: 'location.address', label: 'Address', kind: 'text', need: 'must' },
      { path: 'eventStatus', label: 'Status', kind: 'choice', choices: [['https://schema.org/EventScheduled', 'Going ahead'], ['https://schema.org/EventPostponed', 'Postponed'], ['https://schema.org/EventCancelled', 'Cancelled']] },
      { path: 'description', label: 'Description', kind: 'long', need: 'good' }, { path: 'organizer.name', label: 'Organiser', kind: 'text', need: 'good' }
    ]
  },
  {
    type: 'Service', label: 'Service', about: 'Something you do for travellers, such as airport transfers.',
    base: { '@type': 'Service', name: '%title%', description: '%description%', serviceType: '', areaServed: '', url: '%url%', image: '%image%', provider: { ...org, '@type': 'TravelAgency' } },
    fields: [{ path: 'name', label: 'Name', kind: 'text', need: 'must' }, { path: 'serviceType', label: 'Kind of service', kind: 'text', need: 'good' }, { path: 'areaServed', label: 'Where', kind: 'text', need: 'good' }, { path: 'description', label: 'Description', kind: 'long' }, { path: 'provider.name', label: 'Offered by', kind: 'text', need: 'good' }]
  },
  {
    type: 'TouristAttraction', label: 'Attraction', about: 'A single sight, such as a crater or a waterfall.',
    base: { '@type': 'TouristAttraction', name: '%title%', description: '%description%', url: '%url%', image: '%image%', address: '', touristType: '' },
    fields: [{ path: 'name', label: 'Name', kind: 'text', need: 'must' }, { path: 'description', label: 'Description', kind: 'long', need: 'good' }, { path: 'address', label: 'Where it is', kind: 'text', need: 'good' }, { path: 'touristType', label: 'Who it suits', kind: 'text' }]
  },
  {
    type: 'Person', label: 'Person', about: 'A guide or specialist the page is about.',
    base: { '@type': 'Person', name: '', jobTitle: '', description: '', image: '%image%', url: '%url%', knowsLanguage: '', worksFor: { ...org } },
    fields: [{ path: 'name', label: 'Full name', kind: 'text', need: 'must' }, { path: 'jobTitle', label: 'Job', kind: 'text', need: 'good' }, { path: 'description', label: 'About', kind: 'long' }, { path: 'knowsLanguage', label: 'Languages', kind: 'text' }, { path: 'worksFor.name', label: 'Company', kind: 'text' }]
  },
  {
    type: 'JobPosting', label: 'Job', about: 'An open position, for Google’s job search.',
    base: { '@type': 'JobPosting', title: '', description: '', datePosted: '', validThrough: '', employmentType: 'FULL_TIME', hiringOrganization: { ...org }, jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: '', addressCountry: 'TZ' } } },
    fields: [
      { path: 'title', label: 'Job title', kind: 'text', need: 'must' }, { path: 'description', label: 'Full description', kind: 'long', need: 'must' }, { path: 'datePosted', label: 'Posted on', kind: 'date', need: 'must' }, { path: 'validThrough', label: 'Closes on', kind: 'date', need: 'good' },
      { path: 'employmentType', label: 'Kind', kind: 'choice', choices: [['FULL_TIME', 'Full time'], ['PART_TIME', 'Part time'], ['CONTRACTOR', 'Contract'], ['TEMPORARY', 'Temporary'], ['INTERN', 'Internship']] },
      { path: 'hiringOrganization.name', label: 'Company', kind: 'text', need: 'must' }, { path: 'jobLocation.address.addressLocality', label: 'Town', kind: 'text', need: 'must' }
    ]
  },
  {
    type: 'PodcastEpisode', label: 'Podcast episode', about: 'An episode that can be played from the page.',
    base: { '@type': 'PodcastEpisode', name: '', description: '', datePublished: '', url: '%url%', associatedMedia: { '@type': 'MediaObject', contentUrl: '' }, partOfSeries: { '@type': 'PodcastSeries', name: '' } },
    fields: [{ path: 'name', label: 'Episode title', kind: 'text', need: 'must' }, { path: 'description', label: 'Description', kind: 'long', need: 'good' }, { path: 'datePublished', label: 'Published on', kind: 'date', need: 'must' }, { path: 'associatedMedia.contentUrl', label: 'Audio file address', kind: 'url', need: 'must' }, { path: 'partOfSeries.name', label: 'Podcast name', kind: 'text', need: 'good' }]
  },
  {
    type: 'ClaimReview', label: 'Fact check', about: 'An article that checks one claim.',
    base: { '@type': 'ClaimReview', url: '%url%', claimReviewed: '', datePublished: '', author: { ...org }, reviewRating: { '@type': 'Rating', ratingValue: 1, bestRating: 5, worstRating: 1, alternateName: '' } },
    fields: [{ path: 'claimReviewed', label: 'The claim', kind: 'text', need: 'must' }, { path: 'reviewRating.alternateName', label: 'Verdict in words', kind: 'text', need: 'must', hint: 'For example: Mostly false' }, { path: 'reviewRating.ratingValue', label: 'Verdict, 1 (false) to 5 (true)', kind: 'number', need: 'must' }, { path: 'author.name', label: 'Checked by', kind: 'text', need: 'must' }, { path: 'datePublished', label: 'Checked on', kind: 'date', need: 'good' }]
  },
  { type: 'Custom', label: 'Custom code', about: 'Any other schema.org type, written as JSON.', base: { '@type': 'Thing', name: '%title%', url: '%url%' }, fields: [] }
];

export const kindOf = (data: Record<string, unknown>): SchemaKind => {
  const type = [data['@type']].flat()[0];
  return SCHEMA_KINDS.find((kind) => kind.type === type) ?? SCHEMA_KINDS[SCHEMA_KINDS.length - 1];
};
export const readPath = (data: unknown, path: string): unknown => path.split('.').reduce<unknown>((value, key) => (value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined), data);
export const writePath = (data: Record<string, unknown>, path: string, value: unknown): Record<string, unknown> => {
  const [key, ...rest] = path.split('.');
  const child = data[key];
  return { ...data, [key]: rest.length ? writePath(child && typeof child === 'object' && !Array.isArray(child) ? (child as Record<string, unknown>) : {}, rest.join('.'), value) : value };
};

export type Question = { q: string; a: string };
export const readQuestions = (value: unknown): Question[] =>
  (Array.isArray(value) ? value : []).map((item) => ({ q: String(readPath(item, 'name') ?? ''), a: String(readPath(item, 'acceptedAnswer.text') ?? '') }));
export const writeQuestions = (items: Question[]) => items.map((item) => ({ '@type': 'Question', name: item.q, acceptedAnswer: { '@type': 'Answer', text: item.a } }));

const filled = (value: unknown) => (typeof value === 'number' ? true : Array.isArray(value) ? value.length > 0 : typeof value === 'string' ? value.trim().length > 0 : Boolean(value));
/** What is missing or wrong, in words. `must` stops Google from using it; `good` only makes it weaker. */
export const checkSchema = (data: Record<string, unknown>): { must: string[]; good: string[] } => {
  const must: string[] = [];
  const good: string[] = [];
  const type = [data['@type']].flat()[0];
  if (typeof type !== 'string' || !type.trim()) must.push('The code has no "@type".');
  for (const field of kindOf(data).fields) {
    const value = readPath(data, field.path);
    if (!filled(value)) { if (field.need === 'must') must.push(`${field.label} is empty.`); else if (field.need === 'good') good.push(`${field.label} is empty.`); continue; }
    if (field.kind === 'url' && !/^(https:\/\/|\/(?!\/)|%(url|image)%$)/.test(String(value))) must.push(`${field.label} must start with https://`);
    if (field.kind === 'date' && Number.isNaN(Date.parse(String(value)))) must.push(`${field.label} is not a date.`);
    if (field.kind === 'faq' && readQuestions(value).some((item) => !item.q.trim() || !item.a.trim())) must.push('Every question needs an answer.');
  }
  if (type === 'VideoObject' && !filled(data.contentUrl) && !filled(data.embedUrl)) must.push('Give the player address or the video file address.');
  if (type === 'Event' && filled(data.endDate) && Date.parse(String(data.endDate)) < Date.parse(String(data.startDate))) must.push('The event ends before it starts.');
  if (type !== 'ClaimReview' && /"(aggregateRating|review|reviewRating)"/.test(JSON.stringify(data))) good.push('Ratings and reviews must be real and visible on the page, or Google can penalise the site.');
  return { must, good };
};

/** Another site's structured data, made safe to start from: its identity and its ratings stay behind. */
export const cleanImport = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(cleanImport);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !['@context', '@id', 'aggregateRating', 'review', 'reviews', 'sameAs'].includes(key)).map(([key, item]) => [key, cleanImport(item)]));
};
