import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * A stand-in for the Claude API. It records what the app sends and answers with
 * whatever a test wants, so tests need no key and cost nothing.
 */
export type Sent = {
  headers: Record<string, unknown>;
  body: Record<string, unknown> & { messages: { role: string; content: unknown }[] };
};
export type Answer = { status?: number; body: unknown };

export async function startFakeClaude(answer: (sent: Sent) => Answer, port = 0) {
  const sent: Sent[] = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      const request = { headers: req.headers, body: JSON.parse(raw) } as Sent;
      sent.push(request);
      const { status = 200, body } = answer(request);
      res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    });
  });
  await new Promise<void>((done) => server.listen(port, "127.0.0.1", done));
  return {
    sent,
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => void server.close(),
  };
}

export const thinking = { type: "thinking", thinking: "", signature: "signed-by-the-api" };

/** A finished response from the API whose text is `data` as JSON. */
export const reply = (data: unknown, extra: Record<string, unknown> = {}) => ({
  body: {
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-opus-5-6",
    content: [thinking, { type: "text", text: JSON.stringify(data) }],
    stop_reason: "end_turn",
    stop_details: null,
    usage: {
      input_tokens: 2000,
      output_tokens: 500,
      cache_read_input_tokens: 0,
      cache_creation_input_tokens: 0,
    },
    ...extra,
  },
});

/**
 * Plans the way a cooperative model would, from nothing but the prompt: the first
 * place of the first kind, then always one from its list of close neighbours.
 */
export function planFrom({ body }: Sent) {
  const prompt = String(body.messages[0].content);
  const wants = /<wants>(.*)<\/wants>/.exec(prompt)![1].split(", ");
  const start = /Start: (\S+)/.exec(prompt)![1];
  const rows = prompt
    .split("<places>\n")[1]
    .split("\n")
    .map((line) => line.split(" | "))
    .filter((cells) => /^c\d\d$/.test(cells[0]))
    .map((cells) => ({
      ref: cells[0],
      kind: cells[1],
      name: cells[2],
      next: cells.at(-1)!.split(" ").map((link) => link.split(":")[0]),
    }));

  const route: typeof rows = [];
  for (const want of wants) {
    const near = route.at(-1)?.next ?? rows.map((row) => row.ref);
    const stop = near
      .map((ref) => rows.find((row) => row.ref === ref))
      .find((row) => row?.kind === want && !route.includes(row));
    if (stop) route.push(stop);
  }
  return {
    title: `Starting at ${route[0].name}`.slice(0, 50),
    summary: "A day picked by the stand-in for Claude.",
    stops: route.map(({ ref }) => ({ ref, arrive: start, stay: 30, reason: "Open, and close by." })),
  };
}
