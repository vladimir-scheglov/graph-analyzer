import { httpPost } from "./http-client";

const LOGIN_QUERY = `mutation login($input: LoginRequest!) {
  login(input: $input) {
    loginResult { accessToken refreshToken }
    secondFactor { isEnabled sessionToken }
    forceChangePasswordSession { reason sessionId }
  }
}`;

export async function apiLogin(
  loginUrl: string,
  username: string,
  password: string,
  rejectUnauthorized: boolean,
): Promise<string> {
  const res = await httpPost(
    loginUrl,
    {
      operationName: "login",
      variables: { input: { password, username } },
      query: LOGIN_QUERY,
    },
    {},
    rejectUnauthorized,
  );

  if (res.status !== 200) throw new Error("HTTP " + res.status);

  const login = res.json?.data?.login;
  if (!login) throw new Error("Нет данных в ответе");

  const token = login.loginResult?.accessToken;
  if (!token) {
    if (login.forceChangePasswordSession) {
      throw new Error(
        "Требуется смена пароля: " +
          (login.forceChangePasswordSession.reason || ""),
      );
    }
    throw new Error("accessToken отсутствует");
  }
  return token;
}
/**
 * Single-flight перелогин: параллельные запросы при истёкшем токене делят
 * один apiLogin, а не устраивают логин-шторм (каждый со своим паролем).
 */
const loginFlights = new Map<string, Promise<string>>();

export function singleFlightLogin(creds: {
  loginUrl: string;
  username: string;
  password: string;
  secure: boolean;
}): Promise<string> {
  const key = `${creds.loginUrl}|${creds.username}`;
  const existing = loginFlights.get(key);
  if (existing) return existing;
  const p = apiLogin(
    creds.loginUrl,
    creds.username,
    creds.password,
    creds.secure,
  ).finally(() => {
    loginFlights.delete(key);
  });
  loginFlights.set(key, p);
  return p;
}

/**
 * Мини-обёртка «одна попытка с текущим токеном → 401 → перелогин → повтор».
 *
 * `creds.token` модифицируется in-place: при первом вызове с пустым токеном
 * логинимся; при 401 — сбрасываем и перелогиниваемся; при успехе — кэшируем.
 * Перелогин single-flight: конкурентные вызовы ждут один общий логин.
 *
 * Не подходит для `apiCheckRobject`: та возвращает `Response` со `.status`
 * без throw, и 401 — это часть бизнес-логики (валидация). Там перелогин
 * делается вручную в `runValidation` / `handleValidateSingle`.
 */
export async function withTokenRefresh<T>(
  creds: {
    token: string | null;
    loginUrl: string;
    username: string;
    password: string;
    secure: boolean;
  },
  fn: (token: string) => Promise<T>,
): Promise<T> {
  if (!creds.token) {
    creds.token = await singleFlightLogin(creds);
  }

  try {
    return await fn(creds.token);
  } catch (e: any) {
    // 401 — HTTP-слой
    // 403 — токен валиден, но прав нет (часто после ротации)
    // 502 — прокси nginx/ingress отдал bad gateway вместо 401
    // .code === UNAUTHENTICATED — GraphQL-слой (покрытие случая из fetchExpertiseRaw)
    const shouldRetry =
      e?.status === 401 ||
      e?.status === 403 ||
      e?.status === 502 ||
      e?.code === "UNAUTHENTICATED" ||
      e?.code === "UNAUTHORIZED";

    if (shouldRetry) {
      creds.token = await singleFlightLogin(creds);
      return await fn(creds.token);
    }
    throw e;
  }
}