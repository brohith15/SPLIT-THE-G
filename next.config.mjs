const headers = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  // OpenStreetMap needs to see which site is asking; invite codes in the path are never sent.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(self), microphone=()' },
  { key: 'X-Robots-Tag', value: 'noindex' }
];

export default {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ['@electric-sql/pglite'],
  headers: async () => [{ source: '/:path*', headers }]
};
