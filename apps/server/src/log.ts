/**
 * 한 줄 로그(stdout). 운영에서는 systemd 가 journal 로 모으고 시각을 붙이므로 시각을 찍지 않는다.
 * 형식: `<level> <event> key=value ...`. 메시지(msg)마다 찍지 않고 연결·종료·오류만 남긴다. 토큰은 어떤 필드에도 넣지 않는다.
 */

export type LogFields = Record<string, string | number | boolean | undefined>;

export interface Logger {
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}

function format(level: string, event: string, fields: LogFields | undefined): string {
  let line = `${level} ${event}`;

  if (fields) {
    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined) continue;

      const text = String(value);

      line += ` ${key}=${/[\s"=]/.test(text) || text === '' ? JSON.stringify(text) : text}`;
    }
  }

  return line;
}

export const consoleLogger: Logger = {
  info: (event, fields) => console.log(format('INFO', event, fields)),
  warn: (event, fields) => console.log(format('WARN', event, fields)),
  error: (event, fields) => console.error(format('ERROR', event, fields)),
};

export const silentLogger: Logger = {
  info: () => {},
  warn: () => {},
  error: () => {},
};
