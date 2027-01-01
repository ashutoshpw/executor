const fillers = new Set(
  (
    "a an and are as at be been but by do does for from had has have he her his i if in into is it " +
    "its me my not of on or our over per she should so than that the their them then there these " +
    "they this those to under until use user users uses via was we were when which who will with " +
    "would you your"
  ).split(" "),
);
const lookupWords = 10;
const minimumShared = 2;
const minimumShare = 0.6;

const stem = (word: string) =>
  word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;

const wordsOf = (content: string) =>
  new Set(
    (
      content
        .normalize("NFKC")
        .toLowerCase()
        .match(/[\p{L}\p{N}]+/gu) ?? []
    )
      .filter((word) => !fillers.has(word))
      .map(stem),
  );

export const wordsToLookUp = (content: string) =>
  [...wordsOf(content)].sort((one, other) => other.length - one.length).slice(0, lookupWords);

const shareOf = (one: ReadonlySet<string>, other: ReadonlySet<string>) => {
  const shared = [...one].filter((word) => other.has(word)).length;
  return shared < minimumShared ? 0 : shared / Math.min(one.size, other.size);
};

export const mostSimilar = <A extends { readonly content: string }>(
  content: string,
  candidates: ReadonlyArray<A>,
  limit: number,
) => {
  const words = wordsOf(content);
  return candidates
    .map((candidate) => ({ candidate, share: shareOf(words, wordsOf(candidate.content)) }))
    .filter(({ share }) => share >= minimumShare)
    .sort((one, other) => other.share - one.share)
    .slice(0, limit)
    .map(({ candidate }) => candidate);
};
