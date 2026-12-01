/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'web-cannot-import-backend',
      severity: 'error',
      from: { path: '^web/' },
      to: { path: '^backend/' },
    },
    {
      name: 'backend-cannot-import-web',
      severity: 'error',
      from: { path: '^backend/' },
      to: { path: '^web/' },
    },
    {
      name: 'shared-types-stays-pure',
      severity: 'error',
      from: { path: '^shared-types/' },
      to: { path: '^(web|backend)/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
  },
};
