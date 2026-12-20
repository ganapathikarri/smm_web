export const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '';

export const apiPaths = {
  adminLogin: '/api/v1/admin/auth/login',
  adminMfaVerify: '/api/v1/admin/auth/mfa/verify',
  adminRefresh: '/api/v1/admin/auth/refresh',
  adminLogout: '/api/v1/admin/auth/logout',
  platforms: '/api/v1/admin/catalog/platforms',
  categories: '/api/v1/admin/catalog/categories',
  services: '/api/v1/admin/catalog/services',
  priceVersions: (serviceId: number) => `/api/v1/admin/catalog/services/${serviceId}/prices`,
  serviceInputs: (serviceId: number) => `/api/v1/admin/catalog/services/${serviceId}/inputs`,
  orders: '/api/v1/admin/orders',
  customers: '/api/v1/admin/customers',
  walletSummary: '/api/v1/admin/wallet/summary',
  payments: '/api/v1/admin/payments',
  policyReviews: '/api/v1/admin/policy-reviews',
  reports: '/api/v1/admin/reports',
  auditLogs: '/api/v1/admin/audit-logs',
} as const;

export const getApiUrl = (path: string) => {
  if (!path.startsWith('/api/v1/') || /[\\#]/.test(path)) throw new Error('Invalid API path');
  const url = new URL(path, apiBaseUrl || window.location.origin);
  if (url.origin !== (apiBaseUrl || window.location.origin) || !url.pathname.startsWith('/api/v1/')) throw new Error('Invalid API URL');
  return url.href;
};
