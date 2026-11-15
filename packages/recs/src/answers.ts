import type { AnswerEffect } from "./types.ts";

/**
 * Quiz answer ID → profile weights, copied from the v0 prototype (prototype/index.html, QUESTIONS).
 * Answer IDs are each option's `art` key, which is unique across the quiz.
 * The grade question (grade0/1/2) and the author question (willems, pilkey, …) are sent as
 * `grade` and `favoriteAuthors` instead, so they are not listed here.
 */
export const ANSWER_EFFECTS: Record<string, AnswerEffect> = {
  // Q1 Choose your character
  pip: { label: "Pip the Explorer", weights: { adventure: 1 } },
  juno: { label: "Juno the Dreamer", weights: { heart: 1, fantasy: 1 } },
  rex: { label: "Rex the Royal", weights: { royal: 2, fantasy: 1 } },
  // Q3 Pick your favorite place
  beach: { label: "Sunny beach", weights: { ocean: 3, adventure: 1 } },
  mountains: { label: "Tall mountains", weights: { mountains: 3, adventure: 2 } },
  forest: { label: "Deep forest", weights: { nature: 3, animals: 1 } },
  city: { label: "Big city", weights: { city: 3, real: 1 } },
  // Q4 Who should be in your story?
  animals: { label: "Talking animals", weights: { animals: 3 } },
  powers: { label: "Heroes with powers", weights: { hero: 3, scifi: 1 } },
  royals: { label: "Kings, queens & magic", weights: { royal: 2, fantasy: 3 } },
  kids: { label: "Kids like me", weights: { real: 3, school: 2, heart: 1 } },
  // Q5 Where does your adventure start?
  race: { label: "The race track", weights: { sports: 4 } },
  space: { label: "A city in space", weights: { scifi: 4 } },
  dragon: { label: "A dragon’s cliff", weights: { dragons: 3, fantasy: 2, adventure: 1 } },
  party: { label: "A big party", weights: { funny: 3, heart: 1 } },
  // Q6 Pick a quest snack
  strange: { label: "Something strange", weights: { mystery: 2, spooky: 1, scifi: 1 } },
  healthy: { label: "Fresh and healthy", weights: { nature: 2, real: 1 } },
  pizza: { label: "Pizza", weights: { funny: 2, food: 1, city: 1 } },
  cake: { label: "Chocolate cake", weights: { food: 2, heart: 1, fantasy: 1 } },
  // Q7 How should a book make you feel?
  laugh: { label: "Laughing out loud", weights: { funny: 4 } },
  adventure: { label: "Ready for adventure", weights: { adventure: 4 } },
  spooky: { label: "Spooky shivers", weights: { spooky: 4 } },
  puzzle: { label: "Solving a puzzle", weights: { mystery: 4 } },
};

/** Q8 author picker keys → names (prototype AUTHOR_NAMES). "none" = "I'm not sure yet". */
export const AUTHOR_KEYS: Record<string, string> = {
  willems: "Mo Willems",
  pilkey: "Dav Pilkey",
  osborne: "Mary Pope Osborne",
  kinney: "Jeff Kinney",
  telgemeier: "Raina Telgemeier",
};

export function answerEffect(id: string): AnswerEffect | undefined {
  return Object.hasOwn(ANSWER_EFFECTS, id) ? ANSWER_EFFECTS[id] : undefined;
}
