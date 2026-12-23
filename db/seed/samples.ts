/**
 * Made-up events, stalls, people and trails that show what the app does.
 *
 * Everything here is stored with is_sample = true and labelled "Sample" on
 * screen. The cafés and restaurants are real (from OpenStreetMap), so the notes
 * only talk about the walk and never rate or describe the business.
 */
import type { Category } from "../../src/lib/categories";

export const people = [
  { handle: "sample-aanya", name: "Aanya" },
  { handle: "sample-kabir", name: "Kabir" },
  { handle: "sample-meher", name: "Meher" },
  { handle: "sample-dev", name: "Dev" },
] as const;

type SampleStall = {
  label: string;
  vendor: string;
  category: Category;
  cuisine: string[];
  veg: "only" | "yes" | "no";
};

export type SampleEvent = {
  key: string;
  name: string;
  venue: string;
  areaId: string;
  lat: number;
  lng: number;
  radiusM: number;
  /** Days relative to the day the database is seeded, so one is always live. */
  startsIn: number;
  endsIn: number;
  opensAt: string;
  closesAt: string;
  stalls: SampleStall[];
};

export const events: SampleEvent[] = [
  {
    key: "winter",
    name: "Winter Street Food Fest",
    venue: "Jawaharlal Nehru Stadium",
    areaId: "lodhi-colony",
    lat: 28.58336,
    lng: 77.23329,
    radiusM: 300,
    startsIn: -2,
    endsIn: 40,
    opensAt: "12:00",
    closesAt: "22:00",
    stalls: [
      { label: "A1", vendor: "Tawa Theory", category: "quick_bite", cuisine: ["tikki", "chaat"], veg: "only" },
      { label: "A2", vendor: "Smoke & Seekh", category: "quick_bite", cuisine: ["kebab"], veg: "no" },
      { label: "A3", vendor: "Momo Mandal", category: "quick_bite", cuisine: ["momos"], veg: "yes" },
      { label: "A4", vendor: "Litti Local", category: "quick_bite", cuisine: ["bihari"], veg: "only" },
      { label: "B1", vendor: "Dosa Departure", category: "quick_bite", cuisine: ["south indian"], veg: "only" },
      { label: "B2", vendor: "Appam Afternoon", category: "quick_bite", cuisine: ["kerala"], veg: "yes" },
      { label: "C1", vendor: "Kulhad Kahwa", category: "cafe", cuisine: ["chai", "kahwa"], veg: "only" },
      { label: "C2", vendor: "Slow Drip Van", category: "cafe", cuisine: ["coffee"], veg: "yes" },
      { label: "D1", vendor: "Rabri Republic", category: "dessert", cuisine: ["mithai"], veg: "only" },
      { label: "D2", vendor: "Winter Carrot Halwa Cart", category: "dessert", cuisine: ["halwa"], veg: "only" },
      { label: "E1", vendor: "Hopyard on Wheels", category: "bar", cuisine: ["beer"], veg: "yes" },
    ],
  },
  {
    key: "regional",
    name: "Regional Thali Week",
    venue: "Dilli Haat, INA",
    areaId: "ina-dilli-haat",
    lat: 28.57319,
    lng: 77.20725,
    radiusM: 200,
    startsIn: 9,
    endsIn: 16,
    opensAt: "11:00",
    closesAt: "21:00",
    stalls: [
      { label: "1", vendor: "Coorg Corner", category: "restaurant", cuisine: ["coorgi"], veg: "no" },
      { label: "2", vendor: "Litti Local", category: "quick_bite", cuisine: ["bihari"], veg: "only" },
      { label: "3", vendor: "Naga Smokehouse", category: "restaurant", cuisine: ["naga"], veg: "no" },
      { label: "4", vendor: "Momo Mandal", category: "quick_bite", cuisine: ["momos"], veg: "yes" },
      { label: "5", vendor: "Rabri Republic", category: "dessert", cuisine: ["mithai"], veg: "only" },
    ],
  },
  {
    key: "nursery",
    name: "Sunday Slow Market",
    venue: "Sunder Nursery",
    areaId: "lodhi-colony",
    lat: 28.59685,
    lng: 77.24743,
    radiusM: 250,
    startsIn: -37,
    endsIn: -37,
    opensAt: "10:00",
    closesAt: "17:00",
    stalls: [
      { label: "3", vendor: "Slow Drip Van", category: "cafe", cuisine: ["coffee"], veg: "yes" },
      { label: "7", vendor: "Sourdough Station", category: "dessert", cuisine: ["bakery"], veg: "only" },
      { label: "12", vendor: "Tawa Theory", category: "quick_bite", cuisine: ["tikki", "chaat"], veg: "only" },
    ],
  },
];

/** `at` is an OpenStreetMap id, or "event key:stall label" for a stall. */
type SampleStop = { at: string; time: string; items: string[]; spend: number; note: string };

export type SampleTrail = {
  by: (typeof people)[number]["handle"];
  title: string;
  summary: string;
  areaId: string;
  daysAgo: number;
  saves: number;
  stops: SampleStop[];
};

export const trails: SampleTrail[] = [
  {
    by: "sample-aanya",
    title: "Murals, filter coffee, then the food fest",
    summary:
      "Walked the Lodhi Colony murals with a coffee in hand, spent the afternoon at the festival stalls, and finished with one last stop in Defence Colony.",
    areaId: "lodhi-colony",
    daysAgo: 1,
    saves: 3,
    stops: [
      { at: "node/10981742165", time: "11:00", items: ["filter coffee"], spend: 320, note: "Started early so the murals still had morning light." },
      { at: "node/14009416554", time: "12:10", items: ["tea to take home"], spend: 250, note: "A short detour through Meherchand Market." },
      { at: "winter:A1", time: "13:30", items: ["aloo tikki"], spend: 150, note: "Second stall from the gate. We shared one and moved on." },
      { at: "winter:A3", time: "14:00", items: ["steamed momos"], spend: 180, note: "Two rows in. Worth doing a full lap before you queue." },
      { at: "winter:D2", time: "14:45", items: ["gajar halwa"], spend: 120, note: "Found a bench in the sun for this one." },
      { at: "node/12817228253", time: "18:00", items: ["one drink"], spend: 700, note: "A slow walk over once the crowd picked up." },
    ],
  },
  {
    by: "sample-kabir",
    title: "Chandni Chowk before lunch",
    summary: "Five small plates, one long walk. Go hungry, carry cash and start before eleven.",
    areaId: "chandni-chowk",
    daysAgo: 4,
    saves: 3,
    stops: [
      { at: "node/12588445775", time: "10:30", items: ["kachori"], spend: 60, note: "First stop, straight from the metro." },
      { at: "node/2106110096", time: "11:10", items: ["parantha"], spend: 150, note: "Inside the parantha lane. We split one between two." },
      { at: "node/2591114290", time: "11:50", items: ["dahi bhalla"], spend: 80, note: "Right by the metro exit, so eat it standing up." },
      { at: "node/4455506391", time: "12:15", items: ["jalebi"], spend: 100, note: "On the corner. Small portions if you ask." },
      { at: "node/2106101596", time: "13:15", items: ["lunch"], spend: 600, note: "Fifteen minutes on foot, past the mosque steps." },
    ],
  },
  {
    by: "sample-meher",
    title: "Khan Market, one floor up",
    summary: "A rainy-day route: four stops, almost no walking, and a bookshop between each.",
    areaId: "khan-market",
    daysAgo: 9,
    saves: 2,
    stops: [
      { at: "node/10982332457", time: "11:00", items: ["pour-over"], spend: 380, note: "Took the window seat and planned the day." },
      { at: "node/2421934883", time: "12:30", items: ["light lunch"], spend: 550, note: "Up the stairs, past the books." },
      { at: "node/4535103789", time: "14:15", items: ["a pastry"], spend: 300, note: "To go, for the walk around the block." },
      { at: "node/4857802525", time: "17:00", items: ["coffee"], spend: 450, note: "Ended here when the rain came back." },
    ],
  },
  {
    by: "sample-dev",
    title: "Majnu ka Tilla on a cold afternoon",
    summary: "Laphing, momos and two coffees in lanes barely wide enough for a scooter.",
    areaId: "majnu-ka-tilla",
    daysAgo: 12,
    saves: 3,
    stops: [
      { at: "node/5419789350", time: "12:00", items: ["coffee", "cake"], spend: 420, note: "Arrive before one if you want a table." },
      { at: "node/14349219711", time: "13:15", items: ["laphing"], spend: 80, note: "A counter on the main lane." },
      { at: "node/14349219776", time: "13:45", items: ["momos"], spend: 140, note: "Two minutes further in." },
      { at: "node/14349219856", time: "15:00", items: ["hot chocolate"], spend: 260, note: "Warmed up here before the metro." },
    ],
  },
  {
    by: "sample-meher",
    title: "Humayunpur, four kitchens",
    summary: "Manipur, Korea and Japan within one village. Every stop is under ten minutes from the last.",
    areaId: "humayunpur",
    daysAgo: 16,
    saves: 2,
    stops: [
      { at: "node/13814216431", time: "13:00", items: ["thali"], spend: 350, note: "Ask for a table inside, the lane gets busy." },
      { at: "node/13813730661", time: "14:20", items: ["laphing"], spend: 90, note: "Quick stop on the way across." },
      { at: "node/14019449901", time: "15:00", items: ["iced coffee"], spend: 400, note: "Sat here for an hour with a book." },
      { at: "node/14019457601", time: "16:45", items: ["hand brew"], spend: 450, note: "Small room, quiet afternoon." },
    ],
  },
  {
    by: "sample-kabir",
    title: "Hauz Khas Village, sunset to late",
    summary: "Books first, then the reservoir, then three doors along the same lane.",
    areaId: "hauz-khas-village",
    daysAgo: 20,
    saves: 3,
    stops: [
      { at: "node/5224430124", time: "16:30", items: ["coffee"], spend: 300, note: "Browse first, order second." },
      { at: "node/4460440889", time: "18:15", items: ["early dinner"], spend: 450, note: "After a lap of the ruins at sunset." },
      { at: "node/6473646422", time: "20:00", items: ["one round"], spend: 900, note: "Grab a spot facing the lake." },
      { at: "node/6449351285", time: "21:45", items: ["last round"], spend: 850, note: "Two minutes down the lane." },
    ],
  },
  {
    by: "sample-aanya",
    title: "Champa Gali after dark",
    summary: "Fairy lights, four cafés and no rush. Best on a weekday.",
    areaId: "champa-gali",
    daysAgo: 27,
    saves: 1,
    stops: [
      { at: "way/1477879936", time: "17:00", items: ["masala chai"], spend: 280, note: "Courtyard table, just as the lights came on." },
      { at: "node/10574350309", time: "18:15", items: ["cold coffee"], spend: 260, note: "Three doors down." },
      { at: "node/4869113617", time: "19:15", items: ["a snack"], spend: 240, note: "Upstairs is quieter." },
      { at: "node/5609690723", time: "20:15", items: ["a shake to go"], spend: 180, note: "For the walk back to the metro." },
    ],
  },
  {
    by: "sample-dev",
    title: "Kamla Nagar on 400 rupees",
    summary: "The university snack run: five stops and change left over.",
    areaId: "kamla-nagar",
    daysAgo: 33,
    saves: 3,
    stops: [
      { at: "node/13645264787", time: "15:30", items: ["cutting chai"], spend: 60, note: "Meet here, it is easy to find." },
      { at: "node/13644931633", time: "16:15", items: ["kachori"], spend: 50, note: "Eat it at the counter." },
      { at: "way/351621292", time: "16:50", items: ["momos"], spend: 120, note: "Expect a queue after five." },
      { at: "node/13644931696", time: "17:30", items: ["kulfi"], spend: 80, note: "Even in winter." },
    ],
  },
  {
    by: "sample-meher",
    title: "Slow market, slower brunch",
    summary: "A Sunday among the old tombs, with coffee from a van and tikki for the road.",
    areaId: "lodhi-colony",
    daysAgo: 37,
    saves: 1,
    stops: [
      { at: "nursery:3", time: "10:30", items: ["flat white"], spend: 220, note: "The van was parked under the big tree." },
      { at: "nursery:7", time: "11:00", items: ["a loaf"], spend: 280, note: "They wrap it for the trip home." },
      { at: "nursery:12", time: "12:15", items: ["tikki"], spend: 150, note: "Then a long lap of the gardens." },
      { at: "node/6785996675", time: "14:00", items: ["late lunch"], spend: 900, note: "A short auto ride away." },
    ],
  },
];
