import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { withTokenRefresh } from "./auth";
import { HttpError } from "./http-client";

/** Локальный GraphQL-стаб: считает login-запросы, отдаёт accessToken. */
async function startStub() {
    let logins = 0;
    const server = http.createServer((req, res) => {
        const chunks: Buffer[] = [];
        req.on("data", (c) => chunks.push(c));
        req.on("end", () => {
            const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            res.setHeader("content-type", "application/json");
            if (parsed.operationName === "login") {
                logins++;
                res.end(JSON.stringify({
                    data: { login: { loginResult: { accessToken: `tok-${logins}`, refreshToken: "r" } } },
                }));
            } else {
                res.end(JSON.stringify({ data: { ok: true } }));
            }
        });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as any).port;
    return {
        loginUrl: `http://127.0.0.1:${port}/graphql`,
        count: () => logins,
        close: () => new Promise<void>((r) => server.close(() => r())),
    };
}

const creds = (loginUrl: string) => ({
    token: null as string | null,
    loginUrl,
    username: "u",
    password: "p",
    secure: false,
});

test("withTokenRefresh: параллельные вызовы делят один логин (single-flight)", async () => {
    const stub = await startStub();
    try {
        const results = await Promise.all([
            withTokenRefresh(creds(stub.loginUrl), async (t) => t),
            withTokenRefresh(creds(stub.loginUrl), async (t) => t),
            withTokenRefresh(creds(stub.loginUrl), async (t) => t),
        ]);
        assert.equal(stub.count(), 1, "один логин на три параллельных вызова");
        assert.deepEqual(results, ["tok-1", "tok-1", "tok-1"]);
    } finally {
        await stub.close();
    }
});

test("withTokenRefresh: конкурентный 401 — один перелогин на всех", async () => {
    const stub = await startStub();
    try {
        const c1 = { ...creds(stub.loginUrl), token: "old" };
        const c2 = { ...creds(stub.loginUrl), token: "old" };
        const fn = async (t: string) => {
            if (t === "old") throw new HttpError(401);
            return t;
        };
        const results = await Promise.all([
            withTokenRefresh(c1, fn),
            withTokenRefresh(c2, fn),
        ]);
        assert.equal(stub.count(), 1, "один перелогин на два конкурентных 401");
        assert.deepEqual(results, ["tok-1", "tok-1"]);
    } finally {
        await stub.close();
    }
});