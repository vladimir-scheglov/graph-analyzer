import http from "http";
import https from "https";

export interface HTTPResponse<T = any> {
  status: number;
  json: T;
  raw: string;
}

export function httpPost<T = any>(
  url: string,
  body: unknown,
  extraHeaders: Record<string, string> = {},
  rejectUnauthorized = true,
): Promise<HTTPResponse<T>> {
  return new Promise((resolve, reject) => {
    let urlObj: URL;
    try {
      urlObj = new URL(url);
    } catch (e) {
      return reject(new Error("Invalid URL: " + url));
    }

    const isHttps = urlObj.protocol === "https:";
    const mod = isHttps ? https : http;
    const data = JSON.stringify(body);
    const headers: Record<string, string | number> = {
      Accept: "*/*",
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(data),
      "apollo-require-preflight": "true",
      ...extraHeaders,
    };

    const opts: https.RequestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port || (isHttps ? 443 : 80),
      path: urlObj.pathname + urlObj.search,
      method: "POST",
      headers,
      timeout: 30_000,
      agent: false,
    };
    if (isHttps) opts.rejectUnauthorized = rejectUnauthorized;

    const req = mod.request(opts, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        try {
          resolve({
            status: res.statusCode || 0,
            json: JSON.parse(text),
            raw: text,
          });
        } catch {
          reject(
            new Error(`Bad JSON (${res.statusCode}): ${text.slice(0, 300)}`),
          );
        }
      });
    });
    req.on("error", reject);
    // Опция timeout лишь эмитит событие — без обработчика запрос висит вечно.
    req.on("timeout", () => {
      req.destroy(new Error(`Таймаут запроса (${opts.timeout} мс): ${urlObj.hostname}`));
    });
    req.write(data);
    req.end();
  });
}

export function readJsonBody(req: http.IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let aborted = false;
    req.on("data", (c: Buffer) => {
      if (aborted) return;
      size += c.length;
      // №55: лимит тела — иначе гигантский payload копится в памяти без ограничений.
      if (size > 8_000_000) {
        aborted = true;
        const e: any = new Error("Слишком большое тело запроса (>8 МБ)");
        e.status = 413;
        reject(e);
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      if (aborted) return;
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", (e) => {
      if (!aborted) reject(e);
    });
  });
}

/**
 * Ошибка HTTP-запроса. Наследуется от Error, добавляет .status
 * (HTTP-код) — используется для перелогина при 401.
 */
export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message?: string) {
    super(message || `HTTP ${status}`);
    this.name = "HttpError";
    this.status = status;
  }
}
