import { planFrom, reply, startFakeClaude } from "../fake-claude";

export const FAKE_CLAUDE_PORT = 4010;
export const ADMIN_PASSCODE = "only-for-tests";

const MENU = {
  items: [
    { name: "Steamed momos (half)", price: 90 },
    { name: "Steamed momos (full)", price: 160 },
    { name: "Butter tea", price: 40 },
    { name: "Chilli chutney", price: null },
  ],
};

export default async function setup() {
  const claude = await startFakeClaude((sent) => {
    const hasPhoto = Array.isArray(sent.body.messages[0].content);
    return reply(hasPhoto ? MENU : planFrom(sent));
  }, FAKE_CLAUDE_PORT);
  return claude.close;
}
