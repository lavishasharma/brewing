/**
 * Dishes people name, and the cuisine tags map editors give to places that serve
 * them. A small table, but it is what turns "dosa" into a South Indian kitchen.
 */
const CUISINE_DISHES: Record<string, string> = {
  "south indian": "dosa idli idly vada uttapam sambar rasam upma appam",
  mughlai: "nihari korma haleem biryani biriyani kebab kabab",
  kebab: "kebab kabab tikka seekh shawarma",
  "north indian": "thali paneer dal chole paratha",
  punjabi: "lassi chole bhature kulcha paratha",
  chaat: "golgappa gol panipuri tikki papdi",
  chinese: "noodle dumpling dimsum dim hakka manchurian wonton",
  japanese: "sushi ramen udon tempura sashimi gyoza katsu",
  korean: "kimchi bibimbap bulgogi tteokbokki gimbap kimbap bingsu",
  tibetan: "thukpa momo thenthuk tingmo laphing",
  nepalese: "momo sekuwa",
  thai: "padthai satay tomyum",
  vietnamese: "pho banhmi",
  burmese: "khowsuey khow mohinga",
  italian: "pasta pizza risotto lasagna lasagne tiramisu gnocchi",
  mexican: "taco burrito nacho quesadilla",
  lebanese: "falafel hummus shawarma mezze",
  american: "burger wing",
  barbecue: "bbq grill steak rib",
  "bubble tea": "boba tapioca",
  "coffee shop": "coffee espresso cappuccino latte cortado pourover",
  bakery: "croissant sourdough bread bagel pastry",
  "ice cream": "gelato sundae kulfi",
};

const CUISINES_OF = new Map<string, string[]>();
for (const [cuisine, dishes] of Object.entries(CUISINE_DISHES)) {
  for (const dish of dishes.split(" ")) {
    CUISINES_OF.set(dish, [...(CUISINES_OF.get(dish) ?? []), cuisine]);
  }
}

/** Does a kitchen with these cuisine tags usually serve this dish? */
export const usuallyServes = (cuisines: string[], dish: string): boolean =>
  CUISINES_OF.get(dish)?.some((cuisine) => cuisines.includes(cuisine)) ?? false;
