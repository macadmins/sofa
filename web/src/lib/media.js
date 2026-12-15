// Videos and their poster images live in Cloudflare R2 (bucket sofa-media, US
// jurisdiction), served at sofa-media.macadmins.io with a one-year immutable cache.
// A changed video is uploaded under a new version (overview-v2.mp4 and .jpg) and the
// version below is bumped, so no browser or cache ever shows an old one.
// MEDIA_URL overrides the host, for example to test another bucket.
export const MEDIA = `${(process.env.MEDIA_URL || 'https://sofa-media.macadmins.io').replace(/\/$/, '')}/videos/`;

// id -> current version of <id>-<version>.mp4 and <id>-<version>.jpg in the bucket
export const VIDEOS = {
  overview: 'v1',
  details: 'v1',
  deferral: 'v1',
  devices: 'v1',
  'product-keys': 'v1',
  'cve-search': 'v1',
  feed: 'v1',
  'bypass-the-ramp': 'v1',
};

// { src, poster } for a video id, or null when there is none
export function video(id) {
  const v = VIDEOS[id];
  return v ? { src: `${MEDIA}${id}-${v}.mp4`, poster: `${MEDIA}${id}-${v}.jpg` } : null;
}
