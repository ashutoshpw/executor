import { Schema } from "effect";
import { DestinationName, destinations, type Destination } from "../contracts/release.ts";

export const destinationVariable = "EXECUTOR_RELEASE_DESTINATION";

// Fork delta (ashutoshpw/executor): the upstream destinations publish to
// UsefulSoftwareCo repositories, packages, taps, images and executor.sh. This
// fork owns none of them, so every release or publication fails closed until a
// fork-owned destination is configured. Read-only verification is unaffected.
const upstreamTarget = /usefulsoftwareco|executor\.sh/iu;

export const forkOwnedDestination = (destination: Destination): Destination => {
  const targets = [
    destination.releaseRepository,
    destination.feedRepository,
    destination.feedUrl,
    destination.tapRepository,
    destination.image,
    destination.exportRepository,
    destination.npmPublishes ? destination.npmRegistry : "",
  ];
  const upstream = targets.filter((target) => upstreamTarget.test(target));
  if (upstream.length > 0)
    throw new Error(
      `Release destination ${destination.name} targets upstream-owned surfaces (${upstream.join(", ")}). ` +
        "This fork publishes nowhere until fork-owned destinations are configured; see RELEASING.md.",
    );
  return destination;
};

export const currentDestination = (): Destination => {
  const value = process.env[destinationVariable] ?? "rehearsal";
  const name = Schema.decodeUnknownOption(DestinationName)(value);
  if (name._tag === "None")
    throw new Error(
      `${destinationVariable} must be public or rehearsal, not ${JSON.stringify(value)}`,
    );
  return forkOwnedDestination(destinations[name.value]);
};

export const feedUrl = () => currentDestination().feedUrl;
