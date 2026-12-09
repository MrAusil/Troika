const levels = { debug: 10, info: 20, warn: 30, error: 40 } as const;
export type LogLevel = keyof typeof levels;
export class Logger {
  constructor(private readonly level: LogLevel = 'info') {}
  debug(message: string, fields: Record<string, unknown> = {}): void { this.log('debug', message, fields); }
  info(message: string, fields: Record<string, unknown> = {}): void { this.log('info', message, fields); }
  warn(message: string, fields: Record<string, unknown> = {}): void { this.log('warn', message, fields); }
  error(message: string, fields: Record<string, unknown> = {}): void { this.log('error', message, fields); }
  private log(level: LogLevel, message: string, fields: Record<string, unknown>): void {
    if (levels[level] < levels[this.level]) return;
    const safe = Object.fromEntries(Object.entries(fields).filter(([key]) => !/authorization|cookie|body|password|secret|token/i.test(key)));
    process.stdout.write(`${JSON.stringify({ time: new Date().toISOString(), level, message, ...safe })}\n`);
  }
}
