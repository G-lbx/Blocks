export type ServerConfig = {
  host: string;
  port: number;
};

export type ServiceCredentials = {
  tushareToken?: string;
  giteeApiKey?: string;
};

export function loadServiceCredentials(): ServiceCredentials {
  return {
    tushareToken: process.env.TUSHARE_TOKEN?.trim() || undefined,
    giteeApiKey: process.env.GITEE_AI_API_KEY?.trim() || undefined,
  };
}

export function loadServerConfig(): ServerConfig {
  const portVariable = process.env.CD80_PORT !== undefined ? 'CD80_PORT' : 'BLOCKS_PORT';
  const rawPort = process.env.CD80_PORT ?? process.env.BLOCKS_PORT ?? '3000';
  const port = Number(rawPort);
  if (!/^\d+$/.test(rawPort) || !Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`${portVariable} must be an integer between 0 and 65535.`);
  }

  return { host: '127.0.0.1', port };
}
