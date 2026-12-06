type SiteIdentity = { site?: string; icon?: string }

export function readSiteIdentity(): SiteIdentity {
  const site = document
    .querySelector<HTMLMetaElement>('meta[property="og:site_name"], meta[name="application-name"]')
    ?.content.trim()
  const icon = document.querySelector<HTMLLinkElement>('link[rel~="icon"]')?.href
  return {
    ...(site ? { site } : {}),
    ...(icon && /^https?:/.test(icon) ? { icon } : {}),
  }
}
