// DESIGN §11 テレメトリ（events 配列は window.__mv.events として公開）
export interface TeleEvent { t: number; type: string; [k: string]: unknown }
export class Telemetry {
  events: TeleEvent[] = [];
  constructor(private now: () => number) {}
  emit(type: string, detail: Record<string, unknown> = {}) {
    this.events.push({ t: Math.round(this.now() * 100) / 100, type, ...detail });
    if (this.events.length > 200000) this.events.splice(0, 50000);
  }
}
