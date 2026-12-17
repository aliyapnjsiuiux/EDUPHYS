const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

export function getAllowedClientOrigins(configuredOrigin) {
  const configured = new URL(configuredOrigin);
  const port = configured.port ? `:${configured.port}` : '';
  const origins = new Set([`${configured.protocol}//${configured.host}`]);

  if (LOCAL_HOSTS.has(configured.hostname)) {
    for (const hostname of LOCAL_HOSTS) {
      origins.add(`${configured.protocol}//${hostname}${port}`);
    }
  }

  return [...origins];
}
