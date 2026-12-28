export function isNetworkError(err: unknown): boolean {
  if (!err) return false;
  const error = err as any;
  const code = error.code || error.cause?.code;
  const msg = String(error.message || error).toLowerCase();

  const networkCodes = [
    'ENOTFOUND',
    'EAI_AGAIN',
    'ENETUNREACH',
    'EHOSTUNREACH',
    'ECONNREFUSED',
    'ECONNRESET',
    'ETIMEDOUT',
    'ERR_INTERNET_DISCONNECTED',
  ];

  if (code && networkCodes.includes(code)) {
    return true;
  }

  if (
    msg.includes('fetch failed') ||
    msg.includes('network error') ||
    msg.includes('failed to fetch') ||
    msg.includes('enotfound') ||
    msg.includes('eai_again') ||
    msg.includes('enetunreach') ||
    msg.includes('ehostunreach') ||
    msg.includes('econnrefused') ||
    msg.includes('network is unreachable') ||
    msg.includes('internet disconnected')
  ) {
    return true;
  }

  return false;
}
