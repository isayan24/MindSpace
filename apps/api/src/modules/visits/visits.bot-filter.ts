const BOT_UA_PATTERN =
  /\b(?:bot|crawler|spider|slurp|mediapartners|facebookexternalhit|whatsapp|telegrambot|twitterbot|linkedinbot|discordbot|bingpreview|lighthouse|gtmetrix|pagespeed|pingdom|uptimerobot|statuscake|curl|wget|python-requests|python-urllib|axios|node-fetch|undici|go-http-client|headlesschrome|phantomjs|playwright|puppeteer|selenium)\b/i;

export function isLikelyBotUserAgent(userAgent: string | undefined | null): boolean {
  if (!userAgent) return false;
  return BOT_UA_PATTERN.test(userAgent);
}
