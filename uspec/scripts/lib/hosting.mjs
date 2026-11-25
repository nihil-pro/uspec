export function parseRemoteUrl(url) {
  const value = String(url).trim();
  let match = value.match(/^[a-z+]+:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/(.+?)(?:\.git)?\/?$/i);
  if (!match) match = value.match(/^(?:[^@/]+@)?([^/:]+):(?!\/)(.+?)(?:\.git)?\/?$/);
  if (!match) return null;
  return { host: match[1].toLowerCase(), path: match[2].replace(/^\/+/, '') };
}

export function detectProvider(host) {
  if (host === 'github.com' || host.endsWith('.github.com') || host.includes('github')) return 'github';
  if (host.includes('gitlab')) return 'gitlab';
  return null;
}

function expand(template, vars) {
  return template.replace(/\{(\w+)\}/g, (whole, key) => (key in vars ? vars[key] : whole));
}

export function buildPrLink({ remoteUrl, source, target, template = '' }) {
  const parsed = parseRemoteUrl(remoteUrl ?? '');
  if (!parsed) return { provider: null, url: null, reason: `Cannot parse remote URL "${remoteUrl}".` };
  const provider = detectProvider(parsed.host);
  const web = `https://${parsed.host}/${parsed.path}`;
  const vars = {
    host: parsed.host,
    path: parsed.path,
    web_url: web,
    source: encodeURIComponent(source),
    target: encodeURIComponent(target),
  };
  if (template) return { provider, url: expand(template, vars), web, ...parsed };
  if (provider === 'github') {
    return { provider, url: `${web}/compare/${vars.target}...${vars.source}?expand=1`, web, ...parsed };
  }
  if (provider === 'gitlab') {
    const query =
      `merge_request%5Bsource_branch%5D=${vars.source}&merge_request%5Btarget_branch%5D=${vars.target}`;
    return { provider, url: `${web}/-/merge_requests/new?${query}`, web, ...parsed };
  }
  return {
    provider: null,
    url: null,
    web,
    ...parsed,
    reason: `Unknown hosting "${parsed.host}". Set USPEC_PR_LINK_TEMPLATE (placeholders: {web_url} {host} {path} {source} {target}).`,
  };
}

export function resolveCommentsSource({ configured, provider }) {
  if (configured && configured !== 'auto') return configured;
  if (provider === 'github') return 'gh';
  if (provider === 'gitlab') return 'glab';
  return null;
}
