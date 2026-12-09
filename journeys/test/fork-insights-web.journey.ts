import { expect } from "@effect/vitest";
import { Effect } from "effect";
import { journey } from "../src/implementation/harness.ts";
import { tasksMembersRefused } from "../src/journeys/fork-insights-web.ts";
import { openSignedIn } from "./support/hosted.ts";

const tasksPath = (organization: string | undefined) => `/org/${organization ?? ""}/tasks`;

for (const declaration of [tasksMembersRefused.selfHost, tasksMembersRefused.cloud])
  journey(declaration, ({ web, hosted }) =>
    Effect.gen(function* () {
      const member = yield* hosted.invitee(yield* hosted.invite("member"), { join: true });
      yield* openSignedIn(web, member, tasksPath(member.organization?.slug));
      yield* web.act("see Tasks answer", (page) =>
        page.getByRole("heading", { name: "Tasks", level: 1 }).waitFor(),
      );
      const refused = yield* web.checkpoint("refused");
      expect(refused).toContain("Only organization owners and admins can view tasks");
      expect(refused).not.toContain('table "Tasks"');
    }),
  );
